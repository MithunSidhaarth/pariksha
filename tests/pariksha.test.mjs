import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { buildToolTable, dispatchToolCall, runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { StubDocument } from "./stub_document.mjs";
import { ScriptedModel } from "./scripted_model.mjs";
import { scoreAnswer, buildScorecard, questionById, pickQuestions, SESSION_LENGTH } from "../data.js";

const NETWORK_NAME = "pariksha";
const READ_ACTION = "get_tracks";
const WRITE_ACTION = "start_session";
const BASE = "http://localhost:8080";
const CALL_BUDGET = 16000;

// Page scripts touch the DOM when they load, so give them a stand-in first.
globalThis.document = StubDocument.fromHtml(
  await readFile(new URL("../index.html", import.meta.url), "utf8"),
  `${BASE}/`,
);
const { registerActions } = await import("../site-actions.js");
const { AssistantMount } = await import("../site.js");
const { App } = await import("../script.js");

// All tests share this one page and run in order, as in one browser tab.
class ParikshaSiteTest {
  static async load() {
    const config = JSON.parse(await readFile(new URL(`../${NETWORK_NAME}.network.json`, import.meta.url), "utf8"));
    const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
    return {
      config,
      manifest,
      network: new AgentNetwork(config, NETWORK_NAME),
    };
  }

  static scope() {
    return { base: BASE, network: NETWORK_NAME };
  }

  static async registry() {
    const registry = new ActionRegistry();
    await registerActions({
      register: registry.register.bind(registry, ParikshaSiteTest.scope()),
    });
    return registry;
  }

  static context(loaded, registry, model, confirm) {
    return {
      network: loaded.network,
      manifest: loaded.manifest,
      actions: registry,
      baseOrigin: BASE,
      displayOrigin: new URL(BASE).host,
      trace: new TraceBus(),
      isTop: true,
      frontMan: loaded.network.findFrontMan(),
      history: [],
      llm: model,
      confirmWebsiteActions: confirm,
    };
  }

  static async tool(loaded, ctx, name) {
    const spec = loaded.network.getAgentSpec(loaded.network.findFrontMan());
    const table = await buildToolTable(ctx, spec, [], null);
    return table.toolByName.get(`website_${name}`);
  }

  static async readState(registry) {
    const plan = registry.prepare({
      kind: "action",
      action: ParikshaSiteTest.ref(registry, READ_ACTION),
      arguments: {},
    });
    const receipts = await registry.execute(plan, ParikshaSiteTest.approve, "test-read");
    return receipts[0].result;
  }

  static async call(registry, name, args) {
    const plan = registry.prepare({
      kind: "action",
      action: ParikshaSiteTest.ref(registry, name),
      arguments: args,
    });
    const receipts = await registry.execute(plan, ParikshaSiteTest.approve, `test-${name}`);
    return receipts[0];
  }

  static ref(registry, name) {
    for (const entry of registry.catalog(ParikshaSiteTest.scope())) {
      if (entry.name === name) return entry.ref;
    }
    throw new Error(`Action ${name} is not registered.`);
  }

  static async approve() {
    return true;
  }

  static async bridgeActions() {
    const { registerActions: registerBridge } = await import("../bridge/bridge-actions.js");
    const definitions = [];
    await registerBridge({ register: definitions.push.bind(definitions) });
    const byName = new Map();
    for (const definition of definitions) byName.set(definition.name, definition);
    return byName;
  }

  // The published network is valid, grounded, and its sample queries match the manifest.
  static async testNetworkIsValid() {
    const loaded = await ParikshaSiteTest.load();
    assert.deepEqual(validateNetwork(loaded.network).errors, []);
    const text = JSON.stringify(loaded.config);
    assert.ok(!text.includes("demo_mode"), "The network still has demo_mode.");
    assert.ok(text.includes("Facts come only from website_* tool results"), "The grounding rules are missing.");
    assert.ok(text.includes("Rubric Desk"), "The partner label is missing.");
    const agents = loaded.config.tools.map((a) => a.name);
    assert.deepEqual(agents, ["pariksha", "coach"]);
    const front = loaded.config.tools[0];
    assert.ok(front.tools.includes("https://pariksha-rubric-desk.vercel.app/rubric_desk"), "The front agent does not list the Rubric Desk partner URL.");
    assert.deepEqual(
      loaded.manifest.networks[0].sample_queries,
      loaded.config.metadata.sample_queries,
      "The manifest's sample queries differ from the network's.",
    );
    for (const agent of loaded.config.tools) {
      assert.ok(agent.instructions.length < 5200, `${agent.name}'s instructions are ${agent.instructions.length} characters.`);
    }
  }

  // Every agentTools name is a registered local-only action, none still a TODO, and each
  // write says to call it only when the visitor asks (writes run with no dialog).
  static async testActionsMatchManifest() {
    const loaded = await ParikshaSiteTest.load();
    const registry = await ParikshaSiteTest.registry();
    const registered = new Map();
    for (const entry of registry.catalog(ParikshaSiteTest.scope())) {
      registered.set(entry.name, entry);
      const words = JSON.stringify([entry.description, entry.inputSchema]);
      assert.ok(!words.includes("TODO"), `The ${entry.name} action still has a TODO in its description or schema.`);
    }
    const shared = await ParikshaSiteTest.bridgeActions();
    for (const name of loaded.manifest.actions.agentTools) {
      if (!registered.has(name)) {
        assert.ok(shared.has(name) && shared.get(name).availability === "bridge", `agentTools lists ${name}, but neither the page nor the bridge registers it.`);
        continue;
      }
      assert.equal(registered.get(name).availability, "local-only");
      if (registered.get(name).effect === "write") {
        assert.ok(registered.get(name).description.includes("only when the visitor asks"), `The description of ${name} does not say to call it only when the visitor asks.`);
      }
    }
  }

  // The bridge shares reads only, and a shared read with "*" returns only public facts.
  static async testBridgeSharesPublicReadsOnly() {
    const shared = await ParikshaSiteTest.bridgeActions();
    for (const [name, definition] of shared) {
      const effect = definition.effect || "write";
      const availability = definition.availability || "local-only";
      if (effect === "read" || availability === "local-only") continue;
      const callers = definition.callerOrigins || [];
      assert.ok(!callers.includes("*"), `${name} is a shared write with "*" callers.`);
    }
    const getTracks = shared.get("get_tracks");
    assert.ok(getTracks, "The bridge does not share get_tracks.");
    assert.equal(getTracks.effect, "read");
    const data = await getTracks.execute();
    const json = JSON.stringify(data);
    assert.ok(json.includes("sde-intern") && json.includes("ml-intern"), "The shared read lost the tracks.");
    assert.ok(!json.includes("currentQuestion") && !json.includes("sessionId"), "The shared read leaks a visitor's session.");
  }

  // The front agent can call the read tool and gets a succeeded receipt back, within
  // the per-call character budget.
  static async testReadActionRunsAsTool(t) {
    const loaded = await ParikshaSiteTest.load();
    const registry = await ParikshaSiteTest.registry();
    const model = new ScriptedModel([
      { tool: `website_${READ_ACTION}`, arguments: {} },
      { text: "Here is what I found." },
    ]);
    const ctx = ParikshaSiteTest.context(loaded, registry, model, ParikshaSiteTest.approve);
    const result = await runAgent(ctx, ctx.frontMan, "What tracks can I practice?", null, []);
    assert.ok(model.toolNames(0).includes(`website_${READ_ACTION}`));
    assert.equal(model.toolResults(1)[0].status, "succeeded");
    assert.match(result.text, /found/);
    const sent = model.calls[0];
    const prompt = sent.messages[0].content.length;
    const tools = JSON.stringify(sent.tools).length;
    t.diagnostic(`Each model call sends ${prompt} characters of system prompt and ${tools} of tool definitions.`);
    assert.ok(prompt + tools <= CALL_BUDGET, `Each model call sends ${prompt + tools} characters, over the ${CALL_BUDGET} budget.`);
  }

  // start_session changes the state at once, bumps the version, and the schema refuses
  // an unknown track without changing anything.
  static async testStartSessionChangesState() {
    const loaded = await ParikshaSiteTest.load();
    const registry = await ParikshaSiteTest.registry();
    const ctx = ParikshaSiteTest.context(loaded, registry, new ScriptedModel([]), ParikshaSiteTest.approve);
    const entry = await ParikshaSiteTest.tool(loaded, ctx, WRITE_ACTION);
    const before = await ParikshaSiteTest.readState(registry);
    const receipt = await dispatchToolCall(ctx, entry, { trackId: "sde-intern" }, null, []);
    assert.equal(receipt.status, "succeeded");
    assert.notEqual(receipt.result.ok, false, receipt.result.reason);
    const after = await ParikshaSiteTest.readState(registry);
    assert.equal(after.session.status, "active");
    assert.equal(after.session.trackId, "sde-intern");
    assert.equal(after.session.total, SESSION_LENGTH);
    assert.ok(after.session.currentQuestion.text.length > 10);
    assert.equal(after.version, before.version + 1);
    assert.ok(document.getElementById("current-question").textContent.length > 10, "The page does not show the question.");
    // Starting again while one runs is the site's own refusal, not an error.
    const again = await dispatchToolCall(ctx, entry, { trackId: "ml-intern" }, null, []);
    assert.equal(again.status, "succeeded");
    assert.equal(again.result.ok, false);
    assert.match(again.result.reason, /already running/);
    // An unknown track never reaches the site: the schema refuses it first.
    await assert.rejects(dispatchToolCall(ctx, entry, { trackId: "no-such-track" }, null, []), /Invalid arguments/);
    const state = await ParikshaSiteTest.readState(registry);
    assert.equal(state.session.trackId, "sde-intern");
  }

  // submit_answer refuses a bad call, scores deterministically, advances the interview
  // and finishes it with a scorecard after the last question.
  static async testSubmitAnswerFlow() {
    const registry = await ParikshaSiteTest.registry();
    // The interview from the previous test is still running, question 1 of 5.
    await assert.rejects(async () => {
      registry.prepare({ kind: "action", action: ParikshaSiteTest.ref(registry, "submit_answer"), arguments: { answer: "" } });
    }, /Invalid arguments/);
    const state = await ParikshaSiteTest.readState(registry);
    const trackId = state.session.trackId;
    let receipt = null;
    const answers = [
      "At my college I built a small API with a database. I designed it, wrote tests, and shipped it, which led to a 30% faster workflow for the club.",
      "Processes isolate memory; threads share it. I hit this when a concurrent write corrupted shared state in a demo, so I added a lock and a test.",
      "During a hackathon my model scored high but failed live. I checked the split first and found leakage; after fixing it the metric dropped to an honest number.",
      "I had to learn a new framework in two days for a deadline. I read the docs, built a tiny project, and shipped the feature on time.",
      "When a teammate and I disagreed on a design, I listened, gathered data with a small test, and we picked the faster option together.",
    ];
    for (let i = 0; i < SESSION_LENGTH; i += 1) {
      const before = await ParikshaSiteTest.readState(registry);
      const qid = before.session.currentQuestion.id;
      receipt = await ParikshaSiteTest.call(registry, "submit_answer", { answer: answers[i], durationSeconds: 45 });
      assert.equal(receipt.status, "succeeded");
      assert.equal(receipt.result.ok, true, receipt.result.reason);
      assert.equal(receipt.result.questionId, qid);
      const q = questionById(trackId, qid);
      const expected = scoreAnswer(q, answers[i], 45);
      assert.deepEqual(receipt.result.metrics, expected, "The metrics differ from the deterministic scorer.");
    }
    assert.equal(receipt.result.done, true);
    assert.ok(receipt.result.scorecard, "The last answer returns no scorecard.");
    const sc = receipt.result.scorecard;
    assert.equal(sc.answered, SESSION_LENGTH);
    assert.ok(sc.overall >= 0 && sc.overall <= 100);
    assert.ok(sc.verdict.length > 3);
    // The scorecard panel shows the verdict on the page.
    assert.equal(document.getElementById("sc-verdict").textContent, sc.verdict);
    const readBack = await ParikshaSiteTest.call(registry, "get_scorecard", {});
    assert.equal(readBack.result.ok, true);
    assert.equal(readBack.result.scorecard.sessionId, sc.sessionId);
    assert.equal(readBack.result.answers.length, SESSION_LENGTH);
    // After the interview, submitting again is a site refusal.
    const late = await ParikshaSiteTest.call(registry, "submit_answer", { answer: "too late" });
    assert.equal(late.result.ok, false);
    assert.match(late.result.reason, /No interview is running/);
  }

  // end_session discards an interview with no answers and scores one with answers.
  static async testEndSession() {
    const registry = await ParikshaSiteTest.registry();
    await ParikshaSiteTest.call(registry, "start_session", { trackId: "ml-intern" });
    const discarded = await ParikshaSiteTest.call(registry, "end_session", {});
    assert.equal(discarded.result.ok, true);
    assert.equal(discarded.result.scorecard, null);
    const state = await ParikshaSiteTest.readState(registry);
    assert.equal(state.session, null);
    await ParikshaSiteTest.call(registry, "start_session", { trackId: "data-intern" });
    await ParikshaSiteTest.call(registry, "submit_answer", { answer: "I use a left join to keep every row of the main table and match what exists, checking for nulls after." });
    const ended = await ParikshaSiteTest.call(registry, "end_session", {});
    assert.equal(ended.result.ok, true);
    assert.ok(ended.result.scorecard);
    assert.equal(ended.result.scorecard.answered, 1);
  }

  // fetch_rubric_pack refuses a non-URL and an unreachable URL without touching state.
  static async testFetchRubricPackRefusals() {
    const registry = await ParikshaSiteTest.registry();
    const before = await ParikshaSiteTest.readState(registry);
    const bad = await ParikshaSiteTest.call(registry, "fetch_rubric_pack", { url: "definitely-not-a-url" });
    assert.equal(bad.result.ok, false);
    assert.match(bad.result.reason, /full https URL/);
    const down = await ParikshaSiteTest.call(registry, "fetch_rubric_pack", { url: "http://127.0.0.1:9/none.json" });
    assert.equal(down.result.ok, false);
    assert.match(down.result.reason, /Could not read/);
    const after = await ParikshaSiteTest.readState(registry);
    assert.equal(after.version, before.version);
  }

  // get_scorecard refuses before any finished interview. Runs against a fresh page
  // object, since the shared page already finished interviews above.
  static testScorecardRefusalFresh() {
    const fresh = new App.page.constructor();
    const res = fresh.getScorecard();
    assert.equal(res.ok, false);
    assert.match(res.reason, /No finished interview/);
  }

  // The deterministic scorer: fillers, STAR markers, keywords, length and pace bands.
  static testScoringDeterminism() {
    const q = questionById("sde-intern", "sde-q5");
    const story = "When a teammate and I disagreed during a project, my role was clear. I listened, gathered data, and I ran a small test. The result was a 20% faster page, so the team backed my decision.";
    const m = scoreAnswer(q, story, 20);
    assert.equal(m.starHits, 4);
    assert.ok(m.keywordHits.length >= 3, JSON.stringify(m.keywordHits));
    assert.ok(m.technicalScore >= 50);
    assert.equal(m.paceScore, 100);
    const messy = scoreAnswer(q, "um like basically you know um", 10);
    assert.equal(messy.fillerCount, 5);
    assert.ok(messy.fillerScore < 60);
    assert.ok(messy.structureScore < 50);
    assert.deepEqual(scoreAnswer(q, story, 20), m, "The same input scores differently.");
    // Question picking is stable for a session number and differs across sessions.
    assert.deepEqual(pickQuestions("ml-intern", 7), pickQuestions("ml-intern", 7));
    assert.notDeepEqual(pickQuestions("ml-intern", 7), pickQuestions("ml-intern", 8));
    // Verdict bands are fixed.
    const base = { id: "S1", trackId: "sde-intern", rubricId: "sde-campus", questionIds: pickQuestions("sde-intern", 1) };
    const metrics = (s) => ({ technicalScore: s, structureScore: s, communicationScore: s });
    assert.equal(buildScorecard(base, [{ metrics: metrics(85) }]).verdict, "Interview ready");
    assert.equal(buildScorecard(base, [{ metrics: metrics(65) }]).verdict, "Close - fix the weak spots");
    assert.equal(buildScorecard(base, [{ metrics: metrics(50) }]).verdict, "Getting there - keep drilling");
    assert.equal(buildScorecard(base, [{ metrics: metrics(20) }]).verdict, "Early days - fundamentals first");
  }

  // The greeting, the assistant section and the page have no template text left.
  static async testTemplateFilledIn() {
    assert.ok(!AssistantMount.GREETING.includes("TODO"), "GREETING in site.js is not filled in.");
    assert.deepEqual(AssistantMount.DIALOGS, {}, "Pariksha has no irreversible actions; DIALOGS stays empty.");
    const section = await readFile(new URL("../index.html", import.meta.url), "utf8");
    assert.ok(!section.includes("TODO"), "index.html still has a TODO.");
    assert.ok(!section.includes("<Site name>"), "index.html still names the template site.");
  }
}

test("network is valid, grounded and matches the manifest", ParikshaSiteTest.testNetworkIsValid);
test("agentTools are registered local-only actions with no TODO left", ParikshaSiteTest.testActionsMatchManifest);
test("the bridge shares public reads only", ParikshaSiteTest.testBridgeSharesPublicReadsOnly);
test("the front agent reads page state through a website tool", ParikshaSiteTest.testReadActionRunsAsTool);
test("start_session changes the state and refuses an unknown track", ParikshaSiteTest.testStartSessionChangesState);
test("submit_answer scores deterministically and finishes the interview", ParikshaSiteTest.testSubmitAnswerFlow);
test("end_session discards or scores the interview", ParikshaSiteTest.testEndSession);
test("fetch_rubric_pack refuses bad and unreachable URLs", ParikshaSiteTest.testFetchRubricPackRefusals);
test("get_scorecard refuses before any finished interview", ParikshaSiteTest.testScorecardRefusalFresh);
test("the scorer is deterministic with fixed verdict bands", ParikshaSiteTest.testScoringDeterminism);
test("no template text is left", ParikshaSiteTest.testTemplateFilledIn);
