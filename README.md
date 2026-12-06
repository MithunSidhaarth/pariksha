# Pariksha — the interview gym for the open agentic web

Pariksha is a mock-interview gym built as an **open agentic website** (Cognizant Open
Agentic Web Challenge, [MVP spec](https://github.com/cognizant-ai-labs/agentic-web)).
The interview runs in your browser. Code picks the questions and computes your score;
the model only relays what the code decided. Rubric packs can come from another website
on another origin, after you agree on a consent card.

Live: **https://mithunsidhaarth.github.io/pariksha/**
Companion desk: **https://pariksha-rubric-desk.vercel.app/** (network `https://pariksha-rubric-desk.vercel.app/rubric_desk`)

## What it does

- Three practice tracks (SDE, ML, data analyst internships), five questions a session.
- Answer by typing or by voice: the browser's own speech recognition transcribes, and
  your speaking pace goes into the score. No audio leaves the page.
- Deterministic scoring (`data.js` -> `scoreAnswer`): filler words, length, pace,
  STAR structure for story questions and coverage of the concepts each question targets.
- A coach agent reads the finished scorecard and names the two things to fix first.
  Verdict bands are fixed in code (`buildScorecard`), so its words can never move a score.
- Rubric packs are public JSON files. Built-in campus packs live in `rubrics/`; the
  **Rubric Desk** on a second origin publishes company-style packs. Pariksha's agents ask
  the desk's network (after the consent card), then fetch the pack over CORS.

## The agentic web parts

- `agent-manifest.json`, `pariksha.network.json` (resolved from `pariksha.hocon`),
  `links.json`, `agent-mcp.json`, `.well-known/` — the public agent files.
- `runtime/` — the agentify-website browser runtime, copied unchanged. The network runs
  in the visitor's browser on the visitor's own LLM key (BYOK). The site pays for nothing.
- `site-actions.js` — the page's operations as `website_*` tools: `get_tracks`,
  `start_session`, `submit_answer`, `end_session`, `fetch_rubric_pack`, `get_scorecard`.
- `bridge/` — the action bridge (`action-bridge.html`, `agent-manifest.json` written by
  the build, `bridge-actions.js` by hand). Other agentic sites can call this network;
  they get only the bridge's `get_tracks` read, shared with every site, and none of the
  page's session tools. Sessions and scorecards belong to each visitor and are never shared.
- Network URL for callers: `https://mithunsidhaarth.github.io/pariksha/pariksha`.

## Privacy and keys

The assistant sends your chat messages and the page data it reads to the LLM provider
**you** choose in ⚙ AI model settings (Groq's free tier works well; the default model is
`llama-3.3-70b-versatile`). Your key is stored only in this site's browser storage.
To try your own key: expand ⚙ AI model settings, paste the key, Save and start.
Afterwards, select **Delete setup** under Advanced settings, then close the tab.
Interview answers stay in `localStorage` on your machine.

## Run it locally

From the agentic-web repository root (for the server), with this folder checked out anywhere:

```shell
node skills/agentify-website/scripts/serve_site.mjs /path/to/pariksha --port 8080
```

Then open http://127.0.0.1:8080/. The gym works without any AI key; the assistant needs
one (see above).

## Rebuild and test

```shell
node /path/to/agentic-web/skills/agentify-website/scripts/build_network.mjs pariksha.hocon --manifest agent-manifest.json
node --test tests/pariksha.test.mjs
node validate_rubric_pack.mjs rubrics/*.json
```

## Publish your own rubric desk

`rubric-pack.schema.json` is the pack format and `validate_rubric_pack.mjs` the validator.
Write packs, list them in a `data.js`, host the folder on any static host with CORS on the
public files (GitHub Pages works as is), and any gym can fetch them. The Rubric Desk site
is the reference: <https://github.com/MithunSidhaarth/pariksha> (folder `rubric-desk/` in
the same repo's deployment notes).

## Files

```text
index.html, styles.css        the page
script.js                     the page object (App.page): sessions, scoring, voice
data.js                       tracks, question bank, scorer, scorecard (shared with the bridge)
site.js                       boots the assistant
site-actions.js               registers the website_* actions
pariksha.hocon                network source of truth
pariksha.network.json         built; do not edit by hand
agent-manifest.json, links.json
agent-mcp.json, .well-known/  built discovery files
bridge/                       the action bridge other agent sites load
rubrics/                      built-in campus rubric packs
rubric-pack.schema.json, validate_rubric_pack.mjs
runtime/                      the browser runtime, copied unchanged from the skill
tests/                        Node tests with DOM stand-ins
assistant-section.html        template kept for reference (index.html has the filled one)
```

## License

Apache 2.0. `runtime/` is from the agentify-website skill (Apache 2.0, see `runtime/LICENSE.txt`).

## Companion site: Rubric Desk (`rubric-desk/`)

The second-origin partner lives in `rubric-desk/` and deploys separately to Vercel
(live: https://pariksha-rubric-desk.vercel.app/). Pariksha's `coach` agent fetches its
rubric packs cross-origin after the visitor's consent; its action bridge shares all
three reads with any caller. See `rubric-desk/README.md`.
