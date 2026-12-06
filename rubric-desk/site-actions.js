// Registers the Rubric Desk's operations with the agent runtime. All reads.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getDeskStateAction());
    actions.register(SiteActions.getRubricPackAction());
    actions.register(SiteActions.matchRubricAction());
  }

  static getDeskStateAction() {
    return {
      name: "get_desk_state",
      description:
        "Read the rubric packs this desk publishes (titles, summaries and full URLs), the Pariksha gym's page, the pack schema link and how to publish a desk. Call it before answering about the desk's packs or links, and again in each turn that needs them.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static getRubricPackAction() {
    return {
      name: "get_rubric_pack",
      description:
        "Read one full rubric pack by id, with its dimensions, weights and notes. Call it when the visitor or a calling site asks what a pack contains or for its contents; the ids come from website_get_desk_state.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["packId"],
        properties: {
          packId: {
            type: "string",
            enum: App.page.packIds(),
            description: "Pack id from website_get_desk_state.",
          },
        },
      },
      execute: (args) => App.page.getPack(args.packId),
    };
  }

  static matchRubricAction() {
    return {
      name: "match_rubric",
      description:
        "Match a described role to the best published rubric pack, scored by the desk's code. Call it when asked which rubric fits a role or company; pass the role in plain words. Returns the pack's outline and URL, or every pack when none fits.",
      effect: "read",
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
      execute: (args) => App.page.matchRole(args.roleText),
    };
  }
}

export const registerActions = SiteActions.registerActions;
