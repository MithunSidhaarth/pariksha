// Pariksha - shared site data. Imported by script.js (the page) and by
// bridge/bridge-actions.js (what other agent sites may read). No DOM access here,
// so the bridge frame can use it without a page.

export const SITE = {
  name: "Pariksha",
  tagline: "The interview gym for the open agentic web",
  // Where the companion Rubric Desk lives. Overwritten at deploy time by the page's
  // own origin config; the bridge read returns this so peers can find the desk.
  deskNetworkUrl: "https://pariksha-rubric-desk.vercel.app/rubric_desk",
  deskPageUrl: "https://pariksha-rubric-desk.vercel.app/",
};

// Interview tracks. Each track names its built-in rubric pack (same-origin JSON).
export const TRACKS = [
  {
    id: "sde-intern",
    title: "Software Engineering Intern",
    blurb: "Data structures, projects, debugging stories and teamwork for a first software role.",
    rubricId: "sde-campus",
  },
  {
    id: "ml-intern",
    title: "Machine Learning Intern",
    blurb: "Models, data, metrics and honest ML project talk for an applied ML role.",
    rubricId: "ml-campus",
  },
  {
    id: "data-intern",
    title: "Data Analyst Intern",
    blurb: "SQL, dashboards, metrics and business questions for an analyst role.",
    rubricId: "data-campus",
  },
];

// Question bank. Eight questions per track; a session plays five, chosen by code
// from the session number (never by the model). expectedKeywords feed the
// deterministic technical-coverage score; the coach agent never sees them.
export const QUESTIONS = {
  "sde-intern": [
    { id: "sde-q1", text: "Tell me about yourself and why software engineering.", keywords: ["project", "code", "build", "learn"], star: false },
    { id: "sde-q2", text: "Walk me through a project you built end to end. What was your exact part in it?", keywords: ["built", "designed", "api", "database", "test", "deploy"], star: true },
    { id: "sde-q3", text: "Describe a bug that took you a long time to find. How did you track it down?", keywords: ["debug", "log", "reproduce", "test", "fix", "root cause"], star: true },
    { id: "sde-q4", text: "What is the difference between a process and a thread, and when does it matter in practice?", keywords: ["memory", "concurrent", "shared", "isolate", "context"], star: false },
    { id: "sde-q5", text: "Tell me about a time you disagreed with a teammate on a technical decision. What did you do?", keywords: ["listen", "data", "compromise", "test", "decision", "team"], star: true },
    { id: "sde-q6", text: "How would you design a URL shortener? Talk me through the pieces.", keywords: ["hash", "database", "redirect", "scale", "cache", "key"], star: false },
    { id: "sde-q7", text: "What does your code review habit look like, or what would you want it to be?", keywords: ["read", "test", "style", "feedback", "review", "readable"], star: false },
    { id: "sde-q8", text: "Tell me about a time you had to learn a new tool or language fast for a deadline.", keywords: ["learn", "docs", "deadline", "practice", "shipped", "read"], star: true },
  ],
  "ml-intern": [
    { id: "ml-q1", text: "Tell me about yourself and why machine learning.", keywords: ["model", "data", "project", "learn"], star: false },
    { id: "ml-q2", text: "Walk me through an ML project you built. Where did the data come from and how did you know the model worked?", keywords: ["dataset", "train", "test", "metric", "baseline", "split"], star: true },
    { id: "ml-q3", text: "Your model scores 95 percent on the test set but fails in the demo. What do you check first?", keywords: ["leakage", "distribution", "split", "overfit", "data", "baseline"], star: false },
    { id: "ml-q4", text: "Explain overfitting to a junior student, and name two ways you would fight it.", keywords: ["regularization", "data", "validation", "simpler", "dropout", "generalize"], star: false },
    { id: "ml-q5", text: "Tell me about a time a model or experiment failed. What did you change after?", keywords: ["failed", "metric", "change", "iterate", "learned", "honest"], star: true },
    { id: "ml-q6", text: "How do you choose between a simple baseline and a bigger model for a college project?", keywords: ["baseline", "cost", "data", "metric", "simple", "compare"], star: false },
    { id: "ml-q7", text: "What is the difference between precision and recall, and when would you optimise recall?", keywords: ["false positive", "false negative", "recall", "precision", "trade"], star: false },
    { id: "ml-q8", text: "Tell me about a time you had to explain a technical ML result to someone non-technical.", keywords: ["explain", "simple", "example", "audience", "chart", "story"], star: true },
  ],
  "data-intern": [
    { id: "da-q1", text: "Tell me about yourself and why data analysis.", keywords: ["data", "question", "insight", "curious"], star: false },
    { id: "da-q2", text: "Walk me through an analysis you did. What was the question and what changed because of it?", keywords: ["question", "data", "found", "decision", "chart", "result"], star: true },
    { id: "da-q3", text: "A dashboard shows sales dropping 20 percent last week. Walk me through how you investigate.", keywords: ["segment", "compare", "data quality", "season", "hypothesis", "drill"], star: false },
    { id: "da-q4", text: "What is the difference between a LEFT JOIN and an INNER JOIN, and when does the choice matter?", keywords: ["null", "match", "rows", "keep", "table"], star: false },
    { id: "da-q5", text: "Tell me about a time you found a data quality problem. How did you prove it and what did you do?", keywords: ["missing", "duplicate", "check", "validate", "source", "fix"], star: true },
    { id: "da-q6", text: "How do you decide which chart to use for a finding?", keywords: ["trend", "compare", "distribution", "audience", "simple"], star: false },
    { id: "da-q7", text: "What is correlation versus causation, and what is a real example where people confuse them?", keywords: ["cause", "confound", "experiment", "example"], star: false },
    { id: "da-q8", text: "Tell me about a time you presented a finding someone did not want to hear.", keywords: ["honest", "evidence", "pushback", "present", "decision"], star: true },
  ],
};

// Built-in rubric packs, same-origin JSON files under rubrics/. The outlines here are
// what the assistant and the bridge share; the full packs are fetched by URL.
export const RUBRIC_PACKS = [
  {
    id: "sde-campus",
    title: "Campus SDE Intern Rubric",
    source: "Built into Pariksha (campus pack)",
    url: "rubrics/sde-campus.json",
    origin: "builtin",
  },
  {
    id: "ml-campus",
    title: "Campus ML Intern Rubric",
    source: "Built into Pariksha (campus pack)",
    url: "rubrics/ml-campus.json",
    origin: "builtin",
  },
  {
    id: "data-campus",
    title: "Campus Data Analyst Rubric",
    source: "Built into Pariksha (campus pack)",
    url: "rubrics/data-campus.json",
    origin: "builtin",
  },
];

// The filler list the scoring code counts. Kept here so the page, the tests and the
// README all describe the same rule.
export const FILLERS = ["um", "uh", "er", "ah", "like", "you know", "basically", "actually", "literally", "i mean"];

export const SESSION_LENGTH = 5;

export const LIMITS = {
  answerMinChars: 1,
  answerMaxChars: 4000,
  answerGoodMinWords: 40,
  answerGoodMaxWords: 260,
  durationMaxSeconds: 3600,
};

export function trackById(id) {
  return TRACKS.find((t) => t.id === id) || null;
}

export function rubricOutlineById(id) {
  return RUBRIC_PACKS.find((r) => r.id === id) || null;
}

// Deterministic five-question pick for a session. seedFn keeps the shuffle stable
// for a given session number so the page and the tests agree.
export function pickQuestions(trackId, sessionNumber) {
  const bank = QUESTIONS[trackId] || [];
  let seed = (sessionNumber * 2654435761) % 4294967296;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const order = bank.map((q, i) => ({ q, k: (i + 1) * rand() }));
  order.sort((a, b) => a.k - b.k);
  return order.slice(0, Math.min(SESSION_LENGTH, order.length)).map((e) => e.q.id);
}

export function questionById(trackId, qid) {
  return (QUESTIONS[trackId] || []).find((q) => q.id === qid) || null;
}

// The deterministic per-answer metrics. This is the "code decides" half of the
// gym: the model relays these numbers, it never invents them.
export function scoreAnswer(question, answer, durationSeconds) {
  const text = String(answer || "");
  const words = text.trim().split(/\s+/).filter(Boolean);
  const wordCount = text.trim() === "" ? 0 : words.length;
  const lower = ` ${text.toLowerCase().replace(/[^a-z0-9%\s]/g, " ")} `;
  let fillerCount = 0;
  for (const f of FILLERS) {
    const needle = ` ${f} `;
    let idx = lower.indexOf(needle);
    while (idx !== -1) {
      fillerCount += 1;
      idx = lower.indexOf(needle, idx + needle.length);
    }
  }
  const fillersPer100 = wordCount > 0 ? (fillerCount / wordCount) * 100 : 0;

  // STAR markers for story questions.
  const has = (arr) => arr.some((m) => lower.includes(m));
  const star = question && question.star
    ? {
        situation: has(["when ", "during ", "at my ", "in my ", "last year", "while "]),
        task: has(["had to", "my role", "responsible", "goal was", "needed to"]),
        action: has(["i built", "i did", "i led", "i fixed", "i wrote", "i made", "i ran", "i asked", "i checked", "i designed", "i explained", "i presented"]),
        result: has(["so that", "which led", "result", "improved", "%", "saved", "finished", "shipped", "because of that"]),
      }
    : null;
  const starHits = star ? Object.values(star).filter(Boolean).length : null;

  const keywords = (question && question.keywords) || [];
  const keywordHits = keywords.filter((k) => lower.includes(k.toLowerCase()));

  let lengthScore = 0;
  if (wordCount >= LIMITS.answerGoodMinWords && wordCount <= LIMITS.answerGoodMaxWords) lengthScore = 100;
  else if (wordCount >= 15 && wordCount < LIMITS.answerGoodMinWords) lengthScore = 55;
  else if (wordCount > LIMITS.answerGoodMaxWords) lengthScore = 55;
  else lengthScore = 25;

  const fillerScore = Math.max(0, Math.round(100 - fillersPer100 * 25));

  let paceWpm = null;
  let paceScore = null;
  if (typeof durationSeconds === "number" && durationSeconds > 0 && wordCount > 0) {
    paceWpm = Math.round((wordCount / durationSeconds) * 60);
    paceScore = paceWpm >= 90 && paceWpm <= 170 ? 100 : paceWpm >= 60 && paceWpm <= 200 ? 60 : 30;
  }

  const technicalScore = keywords.length > 0 ? Math.round((keywordHits.length / keywords.length) * 100) : null;
  const structureScore = star ? Math.round((starHits / 4) * 100) : lengthScore;
  const communicationScore = paceScore == null
    ? Math.round((fillerScore + lengthScore) / 2)
    : Math.round((fillerScore + lengthScore + paceScore) / 3);

  return {
    wordCount,
    fillerCount,
    fillersPer100: Math.round(fillersPer100 * 10) / 10,
    star,
    starHits,
    keywordHits,
    keywordsExpected: keywords.length,
    technicalScore,
    structureScore,
    communicationScore,
    lengthScore,
    fillerScore,
    paceWpm,
    paceScore,
  };
}

// Overall scorecard from answered questions. Verdict bands are fixed so the coach's
// words can never move a score.
export function buildScorecard(session, answers) {
  const withTech = answers.filter((a) => a.metrics.technicalScore != null);
  const avg = (xs) => (xs.length === 0 ? null : Math.round(xs.reduce((s, x) => s + x, 0) / xs.length));
  const technical = avg(withTech.map((a) => a.metrics.technicalScore));
  const structure = avg(answers.map((a) => a.metrics.structureScore));
  const communication = avg(answers.map((a) => a.metrics.communicationScore));
  const parts = [technical, structure, communication].filter((x) => x != null);
  const overall = parts.length === 0 ? null : Math.round(parts.reduce((s, x) => s + x, 0) / parts.length);
  let verdict = "No answers yet";
  if (overall != null) {
    if (overall >= 80) verdict = "Interview ready";
    else if (overall >= 65) verdict = "Close - fix the weak spots";
    else if (overall >= 45) verdict = "Getting there - keep drilling";
    else verdict = "Early days - fundamentals first";
  }
  return {
    sessionId: session.id,
    trackId: session.trackId,
    rubricId: session.rubricId,
    answered: answers.length,
    total: session.questionIds.length,
    technical,
    structure,
    communication,
    overall,
    verdict,
    finishedAt: new Date().toISOString(),
  };
}
