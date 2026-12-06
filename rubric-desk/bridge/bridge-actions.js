// What the Rubric Desk shares with other agent sites. Everything here is a public
// read - the packs are public files - so every site may call them. The bridge frame
// has no page, so the data comes from ../data.js and the pack files directly.
import { SITE, PACKS, matchPack, packById, packOutline } from "../data.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  // The folder this file is served from is bridge/, so the site root is one up.
  static base() {
    return new URL("../", import.meta.url).href;
  }

  static registerActions(actions) {
    actions.register(BridgeActions.getDeskStateAction());
    actions.register(BridgeActions.getRubricPackAction());
    actions.register(BridgeActions.matchRubricAction());
  }

  static getDeskStateAction() {
    return {
      name: "get_desk_state",
      description:
        "Read the rubric packs this desk publishes (titles, summaries and full URLs), the Pariksha gym's page, the pack schema link and how to publish a desk. Public facts only. Call it before answering about the desk's packs or links.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: BridgeActions.getDeskState,
    };
  }

  static getDeskState() {
    return {
      site: { name: SITE.name, tagline: SITE.tagline },
      packs: PACKS.map((p) => packOutline(p, BridgeActions.base())),
      pariksha: SITE.parikshaUrl,
      schema: SITE.schemaUrl,
      howToPublish: "Publish rubrics/<id>.json files that follow the schema, list them in your own data.js, and host the folder on any static host with CORS enabled on the public files.",
    };
  }

  static getRubricPackAction() {
    return {
      name: "get_rubric_pack",
      description:
        "Read one full rubric pack by id, with its dimensions, weights and notes. The ids come from website_get_desk_state.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["packId"],
        properties: {
          packId: {
            type: "string",
            enum: PACKS.map((p) => p.id),
            description: "Pack id from website_get_desk_state.",
          },
        },
      },
      execute: BridgeActions.getRubricPack,
    };
  }

  static async getRubricPack(args) {
    const pack = packById(args.packId);
    if (!pack) {
      return { ok: false, reason: `Unknown pack "${args.packId}". This desk publishes: ${PACKS.map((p) => p.id).join(", ")}.` };
    }
    const url = new URL(pack.url, BridgeActions.base()).href;
    const res = await fetch(url, { credentials: "omit" });
    if (!res.ok) throw new Error(`The pack file answered ${res.status}.`);
    return { ok: true, pack: await res.json(), url };
  }

  static matchRubricAction() {
    return {
      name: "match_rubric",
      description:
        "Match a described role to the best published rubric pack, scored by the desk's code. Pass the role in plain words. Returns the pack's outline and URL, or every pack when none fits.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["roleText"],
        properties: {
          roleText: {
            type: "string",
            minLength: 3,
            maxLength: 300,
            description: "The role in plain words, such as 'backend internship at a payments company'.",
          },
        },
      },
      execute: BridgeActions.matchRubric,
    };
  }

  static matchRubric(args) {
    const { pack, score } = matchPack(args.roleText);
    if (!pack || score === 0) {
      return {
        ok: true,
        match: null,
        note: "No published pack fits that description well. The packs this desk has are listed with their summaries.",
        packs: PACKS.map((p) => packOutline(p, BridgeActions.base())),
      };
    }
    return { ok: true, match: packOutline(pack, BridgeActions.base()), score };
  }
}

export const registerActions = BridgeActions.registerActions;
