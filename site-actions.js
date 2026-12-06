// Registers Pariksha's operations with the agent runtime. Only the names in
// agent-manifest.json -> actions.agentTools become model tools, called website_<name>.
// Each action wraps a method on App.page, the same methods the page's buttons use.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getTracksAction());
    actions.register(SiteActions.startSessionAction());
    actions.register(SiteActions.submitAnswerAction());
    actions.register(SiteActions.endSessionAction());
    actions.register(SiteActions.fetchRubricPackAction());
    actions.register(SiteActions.getScorecardAction());
  }

  static getTracksAction() {
    return {
      name: "get_tracks",
      description:
        "Read the interview tracks, the rubric packs known to this page (with the Rubric Desk's page and network URL), today's date, mic support, and the current interview state with its version. Call it before answering about tracks, rubrics, the desk or the running interview, and again in each turn that needs them: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static startSessionAction() {
    return {
      name: "start_session",
      description:
        "Start a new mock interview for one track. Call it only when the visitor asks to start. Pick the rubric the visitor named, or the track's default campus rubric when they did not name one; the ids come from website_get_tracks in this turn. Refuses while an interview is already running. Returns the first question with the new version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["trackId"],
        properties: {
          trackId: {
            type: "string",
            enum: App.page.trackIds(),
            description: "Track id from website_get_tracks.",
          },
          rubricId: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "Optional rubric pack id from website_get_tracks. Leave out for the track's default campus rubric.",
          },
        },
      },
      execute: (args) => App.page.startSession(args.trackId, args.rubricId || null),
    };
  }

  static submitAnswerAction() {
    return {
      name: "submit_answer",
      description:
        "Submit the visitor's own answer to the current interview question and advance. Call it only when the visitor asks, and only with the answer the visitor just gave in this chat, never with text you wrote or improved for them. Pass durationSeconds only when the visitor used the mic and the page reports the time. Returns the deterministic metrics for that answer, then the next question or, after the last one, the finished scorecard. Refuses when no interview is running.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["answer"],
        properties: {
          answer: {
            type: "string",
            minLength: 1,
            maxLength: 4000,
            description: "The visitor's answer, as they said or typed it.",
          },
          durationSeconds: {
            type: "integer",
            minimum: 1,
            maximum: 3600,
            description: "Speaking time in seconds, only from the page's mic timer.",
          },
        },
      },
      execute: (args) => App.page.submitAnswer(args),
    };
  }

  static endSessionAction() {
    return {
      name: "end_session",
      description:
        "End the running interview early. Call it only when the visitor asks to stop or abandon the interview. With no answers yet, nothing is recorded; otherwise the scorecard is built from the answers given. Returns the result.",
      effect: "write",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.endSession(),
    };
  }

  static fetchRubricPackAction() {
    return {
      name: "fetch_rubric_pack",
      description:
        "Fetch a rubric pack JSON from a full URL and add it to the selectable packs. Call it when the visitor gives a pack URL, or with a pack URL the Rubric Desk named. The URL must allow browser cross-origin reads; a refusal says exactly why it failed. Returns the pack's outline: title, source, passing score and dimensions.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["url"],
        properties: {
          url: {
            type: "string",
            minLength: 10,
            maxLength: 400,
            description: "Full https URL of the rubric pack JSON file.",
          },
        },
      },
      execute: (args) => App.page.fetchRubricPack(args.url),
    };
  }

  static getScorecardAction() {
    return {
      name: "get_scorecard",
      description:
        "Read the latest finished interview's scorecard with the per-answer breakdown. Call it before talking about the visitor's scores, and again after an interview ends in this turn. Refuses when no interview has finished.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getScorecard(),
    };
  }
}

export const registerActions = SiteActions.registerActions;
