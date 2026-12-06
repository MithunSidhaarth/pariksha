# Rubric Desk — company-style interview rubrics for the open agentic web

A small open agentic website that publishes interview rubric packs as public JSON files,
answers which rubric fits a role, and shares all three reads with any other agentic site
through its action bridge. Companion of [Pariksha](https://mithunsidhaarth.github.io/pariksha/),
the mock-interview gym.

Live: **https://pariksha-rubric-desk.vercel.app/**
Network URL for callers: `https://pariksha-rubric-desk.vercel.app/rubric_desk`

## What it publishes

- `rubrics/fintech-sde.json`, `rubrics/healthtech-ml.json`, `rubrics/ecommerce-data.json` —
  rubric packs following the [schema](https://github.com/MithunSidhaarth/pariksha/blob/main/rubric-pack.schema.json).
- `agent-manifest.json`, `rubric_desk.network.json`, `links.json`, discovery files — the
  public agent files (MVP spec, agentic-web).
- Actions (all reads): `get_desk_state`, `get_rubric_pack`, `match_rubric`. The page's
  assistant and every calling site get them; the bridge shares them with `*` because the
  packs are public by design. The desk calls no other site (`peer_policy` closed, no peers).

## Keys and privacy

The assistant runs on the visitor's own LLM key (BYOK, Groq free tier by default), stored
only in this site's browser storage. Your messages and the desk's pack data go to the
provider you choose. To try a key: ⚙ AI model settings, paste, Save and start. Afterwards
select **Delete setup**, then close the tab.

## Run and test

```shell
node /path/to/agentic-web/skills/agentify-website/scripts/serve_site.mjs /path/to/rubric-desk --port 8081
node /path/to/agentic-web/skills/agentify-website/scripts/build_network.mjs rubric_desk.hocon --manifest agent-manifest.json
node --test tests/rubric_desk.test.mjs
```

## License

Apache 2.0. `runtime/` is from the agentify-website skill (Apache 2.0, see `runtime/LICENSE.txt`).
