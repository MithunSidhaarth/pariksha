// The actions Pariksha shares with other agent sites through its action bridge.
// The bridge frame has no page, so everything here comes from ../data.js, the same
// module the page uses. Only names in the manifest's actions.agentTools reach a
// partner's agents.
import { SITE, TRACKS, RUBRIC_PACKS, SESSION_LENGTH } from "../data.js";

class BridgeActions {
  // get_tracks returns only what the public page shows (the track list, the built-in
  // rubric outlines, the desk link), so every site on the web may read it. The owner
  // confirmed this at the design checkpoint: it is the product's public face.
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.getTracksAction());
  }

  static getTracksAction() {
    return {
      name: "get_tracks",
      description:
        "Read the interview tracks Pariksha offers, the built-in campus rubric pack outlines, the session length and the Rubric Desk's page and network URL. Public facts only; changes nothing. Call it before answering about what Pariksha offers.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: BridgeActions.getTracks,
    };
  }

  static getTracks() {
    return {
      site: { name: SITE.name, tagline: SITE.tagline },
      tracks: TRACKS.map((t) => ({ ...t })),
      rubricPacks: RUBRIC_PACKS.map((r) => ({ ...r })),
      sessionLength: SESSION_LENGTH,
      desk: { networkUrl: SITE.deskNetworkUrl, pageUrl: SITE.deskPageUrl },
      note: "Interview sessions and scorecards belong to each visitor and are not shared. Practice happens on the Pariksha page itself.",
    };
  }
}

export const registerActions = BridgeActions.registerActions;
