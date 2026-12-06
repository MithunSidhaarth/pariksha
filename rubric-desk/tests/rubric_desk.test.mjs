import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { buildToolTable, runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { StubDocument } from "./stub_document.mjs";
import { ScriptedModel } from "./scripted_model.mjs";
import { matchPack, PACKS } from "../data.js";

const NETWORK_NAME = "rubric_desk";
const BASE = "http://localhost:8081";
const CALL_BUDGET = 16000;

globalThis.document = StubDocument.fromHtml(
  await readFile(new URL("../index.html", import.meta.url), "utf8"),
  `${BASE}/`,
);
const { registerActions } = await import("../site-actions.js");
const { AssistantMount } = await import("../site.js");

class DeskSiteTest {
  static async load() {
    const config = JSON.parse(await readFile(new URL(`../${NETWORK_NAME}.network.json`, import.meta.url), "utf8"));
    const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
    return { config, manifest, network: new AgentNetwork(config, NETWORK_NAME) };
  }

  static scope() {
    return { base: BASE, network: NETWORK_NAME };
  }

  static async registry() {
    const registry = new ActionRegistry();
    await registerActions({ register: registry.register.bind(registry, DeskSiteTest.scope()) });
    return registry;
  }

  static context(loaded, registry, model) {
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
      confirmWebsiteActions: async () => true,
    };
  }

  static async testNetworkIsValid() {
    const loaded = await DeskSiteTest.load();
    assert.deepEqual(validateNetwork(loaded.network).errors, []);
    assert.equal(loaded.network.findFrontMan(), loaded.manifest.networks[0].front_man);
    assert.deepEqual(loaded.manifest.networks[0].sample_queries, loaded.config.metadata.sample_queries);
    assert.equal(loaded.manifest.peer_policy.mode, "closed");
    const text = JSON.stringify(loaded.config);
    assert.ok(!text.includes("demo_mode"));
    assert.ok(text.includes("Never invent rubric contents"));
  }

  static async testActionsRegistered() {
    const loaded = await DeskSiteTest.load();
    const registry = await DeskSiteTest.registry();
    const names = new Set();
    for (const entry of registry.catalog(DeskSiteTest.scope())) {
      names.add(entry.name);
      const words = JSON.stringify([entry.description, entry.inputSchema]);
      assert.ok(!words.includes("TODO"), `${entry.name} still has a TODO.`);
      assert.equal(entry.effect, "read", `${entry.name} must be a read: the desk changes nothing.`);
      assert.equal(entry.availability, "local-only");
    }
    for (const name of loaded.manifest.actions.agentTools) {
      assert.ok(names.has(name), `${name} is not registered.`);
    }
  }

  static async testReadRunsAsTool(t) {
    const loaded = await DeskSiteTest.load();
    const registry = await DeskSiteTest.registry();
    const model = new ScriptedModel([
      { tool: "website_get_desk_state", arguments: {} },
      { text: "Here are the packs." },
    ]);
    const ctx = DeskSiteTest.context(loaded, registry, model);
    const result = await runAgent(ctx, ctx.frontMan, "What packs do you have?", null, []);
    assert.ok(model.toolNames(0).includes("website_get_desk_state"));
    assert.equal(model.toolResults(1)[0].status, "succeeded");
    assert.match(result.text, /packs/);
    const sent = model.calls[0];
    const total = sent.messages[0].content.length + JSON.stringify(sent.tools).length;
    t.diagnostic(`Each model call sends ${total} characters.`);
    assert.ok(total <= CALL_BUDGET, `${total} characters over the ${CALL_BUDGET} budget.`);
  }

  static testMatchIsDeterministic() {
    const a = matchPack("backend internship at a payments company");
    assert.equal(a.pack.id, "fintech-sde");
    assert.ok(a.score > 0);
    const b = matchPack("machine learning on medical scans");
    assert.equal(b.pack.id, "healthtech-ml");
    const none = matchPack("kindergarten teaching assistant");
    assert.equal(none.score, 0);
    assert.deepEqual(matchPack("backend internship at a payments company"), a);
  }

  static async testBridgeSharesReadsOnly() {
    const { registerActions: registerBridge } = await import("../bridge/bridge-actions.js");
    const defs = [];
    await registerBridge({ register: defs.push.bind(defs) });
    assert.equal(defs.length, 3);
    for (const d of defs) {
      assert.equal(d.effect, "read");
      assert.equal(d.availability, "bridge");
      assert.deepEqual(d.callerOrigins, ["*"]);
    }
    const state = defs.find((d) => d.name === "get_desk_state").execute();
    assert.equal(state.packs.length, PACKS.length);
    assert.ok(state.packs[0].url.endsWith("rubrics/fintech-sde.json"));
    const match = defs.find((d) => d.name === "match_rubric").execute({ roleText: "sql analyst for ecommerce" });
    assert.equal(match.match.id, "ecommerce-data");
  }

  static async testTemplateFilledIn() {
    assert.ok(!AssistantMount.GREETING.includes("TODO"));
    assert.deepEqual(AssistantMount.DIALOGS, {});
    const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
    assert.ok(!html.includes("TODO"));
  }
}

test("network is valid and matches the manifest", DeskSiteTest.testNetworkIsValid);
test("all actions are registered reads", DeskSiteTest.testActionsRegistered);
test("the front agent reads desk state through a website tool", DeskSiteTest.testReadRunsAsTool);
test("role matching is deterministic", DeskSiteTest.testMatchIsDeterministic);
test("the bridge shares the three reads with every site", DeskSiteTest.testBridgeSharesReadsOnly);
test("no template text is left", DeskSiteTest.testTemplateFilledIn);
