// Pariksha page logic. The page's own buttons and the assistant's site actions call
// the same methods on App.page, so both follow one set of rules. Operations refuse
// bad input by returning {ok: false, reason, field} before changing anything, and
// throw only on unexpected failures.
import {
  SITE, TRACKS, RUBRIC_PACKS, SESSION_LENGTH, LIMITS,
  trackById, rubricOutlineById, pickQuestions, questionById,
  scoreAnswer, buildScorecard,
} from "./data.js";

const STORE_KEY = "pariksha_state_v1";

class ParikshaPage {
  constructor() {
    const saved = this.load();
    this.sessionCount = saved.sessionCount || 0;
    this.session = saved.session || null; // active or finished session
    this.remoteRubrics = saved.remoteRubrics || []; // outlines fetched from desks
    this.rubricCache = {}; // id -> full pack JSON (built-in fetched on demand)
    this.pendingDuration = null; // seconds, set by the mic flow
    this.version = saved.version || 0;
    this.recognition = null;
  }

  static storage() {
    try {
      return typeof localStorage !== "undefined" ? localStorage : null;
    } catch {
      return null;
    }
  }

  load() {
    const store = ParikshaPage.storage();
    if (!store) return {};
    try {
      return JSON.parse(store.getItem(STORE_KEY)) || {};
    } catch {
      return {};
    }
  }

  save() {
    const store = ParikshaPage.storage();
    if (!store) return;
    store.setItem(STORE_KEY, JSON.stringify({
      sessionCount: this.sessionCount,
      session: this.session,
      remoteRubrics: this.remoteRubrics,
      version: this.version,
    }));
  }

  today() {
    const d = new Date();
    const iso = d.toISOString().slice(0, 10);
    const weekday = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    return { iso, weekday };
  }

  micSupported() {
    return typeof window !== "undefined"
      && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  allRubricOutlines() {
    const builtins = RUBRIC_PACKS.map((r) => ({ ...r }));
    return builtins.concat(this.remoteRubrics);
  }

  // ---- state reader -------------------------------------------------------

  getState() {
    const s = this.session;
    return {
      site: { name: SITE.name, tagline: SITE.tagline },
      today: this.today(),
      version: this.version,
      tracks: TRACKS.map((t) => ({ ...t })),
      sessionLength: SESSION_LENGTH,
      rubricPacks: this.allRubricOutlines(),
      desk: { networkUrl: SITE.deskNetworkUrl, pageUrl: SITE.deskPageUrl },
      micSupported: this.micSupported(),
      session: s
        ? {
            id: s.id,
            status: s.status,
            trackId: s.trackId,
            rubricId: s.rubricId,
            currentIndex: s.currentIndex,
            total: s.questionIds.length,
            currentQuestion: s.status === "active" ? this.currentQuestion() : null,
            answered: s.answers.length,
            scorecard: s.scorecard || null,
          }
        : null,
    };
  }

  trackIds() {
    return TRACKS.map((t) => t.id);
  }

  rubricIds() {
    return this.allRubricOutlines().map((r) => r.id);
  }

  currentQuestion() {
    const s = this.session;
    if (!s || s.status !== "active") return null;
    const qid = s.questionIds[s.currentIndex];
    const q = questionById(s.trackId, qid);
    return q ? { id: q.id, text: q.text, index: s.currentIndex, total: s.questionIds.length } : null;
  }

  // ---- rubric packs ---------------------------------------------------------

  async loadRubricPack(id) {
    if (this.rubricCache[id]) return this.rubricCache[id];
    const outline = this.allRubricOutlines().find((r) => r.id === id);
    if (!outline) return null;
    const res = await fetch(outline.url, { credentials: "omit" });
    if (!res.ok) throw new Error(`Rubric pack ${outline.url} answered ${res.status}`);
    const pack = await res.json();
    const check = ParikshaPage.validatePack(pack);
    if (!check.ok) throw new Error(`Rubric pack refused: ${check.reason}`);
    this.rubricCache[id] = pack;
    return pack;
  }

  static validatePack(pack) {
    if (!pack || typeof pack !== "object") return { ok: false, reason: "not a JSON object" };
    if (pack.schemaVersion !== 1) return { ok: false, reason: "schemaVersion must be 1" };
    if (typeof pack.id !== "string" || !pack.id) return { ok: false, reason: "missing id" };
    if (typeof pack.title !== "string" || !pack.title) return { ok: false, reason: "missing title" };
    if (!Array.isArray(pack.dimensions) || pack.dimensions.length === 0) return { ok: false, reason: "missing dimensions" };
    for (const d of pack.dimensions) {
      if (typeof d.id !== "string" || typeof d.label !== "string" || typeof d.weight !== "number") {
        return { ok: false, reason: "a dimension is missing id, label or weight" };
      }
    }
    return { ok: true };
  }

  // Fetch a rubric pack from any URL (same-origin or a CORS-enabled desk) and add
  // its outline to the selectable packs. Read-only for the interview: it changes no
  // session state, but it does add the pack to the page's list.
  async fetchRubricPack(url) {
    if (typeof url !== "string" || !/^https?:\/\//i.test(url)) {
      return { ok: false, reason: "Give a full https URL to a rubric pack JSON file.", field: "url" };
    }
    let pack;
    try {
      const res = await fetch(url, { credentials: "omit" });
      if (!res.ok) return { ok: false, reason: `That URL answered ${res.status}. Check the address.`, field: "url" };
      pack = await res.json();
    } catch {
      return {
        ok: false,
        reason: "Could not read that URL from the browser. The site may be down or may not allow cross-origin reads (CORS).",
        field: "url",
      };
    }
    const check = ParikshaPage.validatePack(pack);
    if (!check.ok) return { ok: false, reason: `That file is not a valid rubric pack: ${check.reason}.`, field: "url" };
    const id = pack.id;
    this.rubricCache[id] = pack;
    if (!this.allRubricOutlines().some((r) => r.id === id)) {
      this.remoteRubrics.push({
        id,
        title: pack.title,
        source: pack.source || url,
        url,
        origin: "remote",
      });
      this.version += 1;
      this.save();
      this.render();
    }
    return {
      ok: true,
      pack: {
        id: pack.id,
        title: pack.title,
        source: pack.source || url,
        passingScore: pack.passingScore ?? null,
        dimensions: pack.dimensions.map((d) => ({ id: d.id, label: d.label, weight: d.weight, guidance: d.guidance || "" })),
        notes: pack.notes || "",
      },
    };
  }

  // ---- session operations ---------------------------------------------------

  startSession(trackId, rubricId) {
    if (this.session && this.session.status === "active") {
      return { ok: false, reason: "An interview is already running. Finish it or end it before starting a new one.", field: "trackId" };
    }
    const track = trackById(trackId);
    if (!track) {
      return { ok: false, reason: `Unknown track "${trackId}". Tracks: ${this.trackIds().join(", ")}.`, field: "trackId" };
    }
    const rubricOutline = rubricId ? this.allRubricOutlines().find((r) => r.id === rubricId) : rubricOutlineById(track.rubricId);
    if (!rubricOutline) {
      return { ok: false, reason: `Unknown rubric pack "${rubricId}". Available: ${this.rubricIds().join(", ")}.`, field: "rubricId" };
    }
    this.sessionCount += 1;
    this.session = {
      id: `S${this.sessionCount}`,
      status: "active",
      trackId,
      rubricId: rubricOutline.id,
      questionIds: pickQuestions(trackId, this.sessionCount),
      currentIndex: 0,
      answers: [],
      startedAt: new Date().toISOString(),
      scorecard: null,
    };
    this.version += 1;
    this.save();
    this.render();
    const state = this.getState();
    return { ok: true, ...state.session, version: this.version };
  }

  endSession() {
    const s = this.session;
    if (!s || s.status !== "active") {
      return { ok: false, reason: "No interview is running." };
    }
    if (s.answers.length === 0) {
      // Nothing answered: abandoning keeps no record.
      this.session = null;
      this.version += 1;
      this.save();
      this.render();
      return { ok: true, ended: true, scorecard: null, note: "Interview ended with no answers; nothing was recorded." };
    }
    s.status = "done";
    s.scorecard = buildScorecard(s, s.answers);
    this.version += 1;
    this.save();
    this.render();
    return { ok: true, ended: true, scorecard: s.scorecard };
  }

  submitAnswer({ answer, durationSeconds }) {
    const s = this.session;
    if (!s || s.status !== "active") {
      return { ok: false, reason: "No interview is running. Start one first.", field: "answer" };
    }
    if (typeof answer !== "string" || answer.trim().length < LIMITS.answerMinChars) {
      return { ok: false, reason: "The answer is empty. Say or type something first.", field: "answer" };
    }
    if (answer.length > LIMITS.answerMaxChars) {
      return { ok: false, reason: `Keep the answer under ${LIMITS.answerMaxChars} characters.`, field: "answer" };
    }
    let dur = null;
    if (durationSeconds != null) {
      const n = Number(durationSeconds);
      if (!Number.isFinite(n) || n <= 0 || n > LIMITS.durationMaxSeconds) {
        return { ok: false, reason: "durationSeconds must be between 0 and 3600.", field: "durationSeconds" };
      }
      dur = Math.round(n);
    }
    const qid = s.questionIds[s.currentIndex];
    const q = questionById(s.trackId, qid);
    if (!q) throw new Error(`Question ${qid} missing from bank`);
    const metrics = scoreAnswer(q, answer, dur);
    s.answers.push({ questionId: qid, questionText: q.text, answer, durationSeconds: dur, metrics });
    s.currentIndex += 1;
    const done = s.currentIndex >= s.questionIds.length;
    let scorecard = null;
    if (done) {
      s.status = "done";
      s.scorecard = buildScorecard(s, s.answers);
      scorecard = s.scorecard;
    }
    this.version += 1;
    this.save();
    this.render();
    return {
      ok: true,
      questionId: qid,
      metrics,
      answeredCount: s.answers.length,
      total: s.questionIds.length,
      done,
      nextQuestion: done ? null : this.currentQuestion(),
      scorecard,
      version: this.version,
    };
  }

  getScorecard() {
    const s = this.session;
    if (!s || !s.scorecard) {
      return { ok: false, reason: "No finished interview yet. Finish one and the scorecard appears here." };
    }
    return {
      ok: true,
      scorecard: s.scorecard,
      answers: s.answers.map((a) => ({
        questionId: a.questionId,
        questionText: a.questionText,
        wordCount: a.metrics.wordCount,
        fillerCount: a.metrics.fillerCount,
        starHits: a.metrics.starHits,
        keywordHits: a.metrics.keywordHits,
        technicalScore: a.metrics.technicalScore,
        structureScore: a.metrics.structureScore,
        communicationScore: a.metrics.communicationScore,
        paceWpm: a.metrics.paceWpm,
      })),
    };
  }

  // ---- page wiring ------------------------------------------------------------

  setPendingDuration(seconds) {
    this.pendingDuration = seconds;
  }

  // Render every panel from state. Called after each operation; handlers also call
  // it for pure UI events. Operations never move focus or reset forms.
  render() {
    const state = this.getState();
    renderSetup(state, this);
    renderSession(state);
    renderScorecard(state);
  }
}

// ---- DOM rendering -----------------------------------------------------------

function el(id) {
  return document.getElementById(id);
}

function renderSetup(state, page) {
  const trackSel = el("track-select");
  const rubricSel = el("rubric-select");
  const trackOptions = trackSel && trackSel.options ? trackSel.options : [];
  if (trackSel && trackOptions.length === 0) {
    for (const t of state.tracks) {
      const o = document.createElement("option");
      o.value = t.id;
      o.textContent = t.title;
      trackSel.appendChild(o);
    }
  }
  if (rubricSel) {
    const rubricOptions = rubricSel.options ? Array.from(rubricSel.options) : [];
    const known = new Set(rubricOptions.map((o) => o.value));
    for (const r of state.rubricPacks) {
      if (!known.has(r.id)) {
        const o = document.createElement("option");
        o.value = r.id;
        o.textContent = `${r.title} (${r.origin === "builtin" ? "campus" : "desk"})`;
        rubricSel.appendChild(o);
      }
    }
  }
  const startBtn = el("start-btn");
  const active = state.session && state.session.status === "active";
  if (startBtn) startBtn.disabled = Boolean(active);
  const note = el("setup-note");
  if (note) {
    note.textContent = active
      ? `Interview ${state.session.id} is running (${state.session.answered}/${state.session.total} answered).`
      : state.micSupported
        ? "Pick a track, start, and answer by typing or with the mic."
        : "This browser has no speech recognition; answers are typed.";
  }
}

function renderSession(state) {
  const box = el("session-panel");
  if (!box) return;
  const s = state.session;
  const qEl = el("current-question");
  const prog = el("session-progress");
  const endBtn = el("end-btn");
  const submitBtn = el("submit-answer-btn");
  const micBtn = el("mic-btn");
  if (!s || s.status !== "active") {
    box.dataset.state = "idle";
    if (qEl) qEl.textContent = s && s.status === "done" ? "Interview finished. See the scorecard below." : "No interview running.";
    if (prog) prog.textContent = "";
    if (endBtn) endBtn.disabled = true;
    if (submitBtn) submitBtn.disabled = true;
    if (micBtn) micBtn.disabled = true;
    return;
  }
  box.dataset.state = "active";
  if (qEl) qEl.textContent = s.currentQuestion ? s.currentQuestion.text : "";
  if (prog) prog.textContent = `Question ${s.currentIndex + 1} of ${s.total} · interview ${s.id} · track ${s.trackId}`;
  if (endBtn) endBtn.disabled = false;
  if (submitBtn) submitBtn.disabled = false;
  if (micBtn) micBtn.disabled = !state.micSupported;
}

function renderScorecard(state) {
  const wrap = el("scorecard-panel");
  if (!wrap) return;
  const sc = state.session && state.session.scorecard;
  const empty = el("scorecard-empty");
  const body = el("scorecard-body");
  if (!sc) {
    if (empty) empty.hidden = false;
    if (body) body.hidden = true;
    return;
  }
  if (empty) empty.hidden = true;
  if (body) body.hidden = false;
  el("sc-verdict").textContent = sc.verdict;
  el("sc-overall").textContent = sc.overall == null ? "-" : `${sc.overall}/100`;
  el("sc-meta").textContent = `${sc.answered} of ${sc.total} answered · track ${sc.trackId} · rubric ${sc.rubricId}`;
  for (const dim of ["technical", "structure", "communication"]) {
    const v = sc[dim];
    const bar = el(`sc-bar-${dim}`);
    const num = el(`sc-num-${dim}`);
    if (bar) bar.style.width = v == null ? "0%" : `${v}%`;
    if (num) num.textContent = v == null ? "-" : String(v);
  }
}

// ---- page event handlers (manual UI; the assistant uses the same methods) ------

function wirePage(page) {
  const startBtn = el("start-btn");
  if (startBtn) {
    startBtn.addEventListener("click", () => {
      const trackId = el("track-select").value;
      const rubricId = el("rubric-select").value || null;
      const res = page.startSession(trackId, rubricId);
      if (!res.ok) showFormError("setup-error", res.reason);
      else clearFormError("setup-error");
    });
  }

  const endBtn = el("end-btn");
  if (endBtn) {
    endBtn.addEventListener("click", () => {
      page.endSession();
    });
  }

  const submitBtn = el("submit-answer-btn");
  if (submitBtn) {
    submitBtn.addEventListener("click", () => {
      const area = el("answer-input");
      const res = page.submitAnswer({
        answer: area.value,
        durationSeconds: page.pendingDuration,
      });
      if (!res.ok) {
        showFormError("answer-error", res.reason);
        return;
      }
      clearFormError("answer-error");
      area.value = "";
      page.setPendingDuration(null);
      const metricsLine = el("answer-metrics");
      if (metricsLine) {
        const m = res.metrics;
        metricsLine.textContent =
          `${m.wordCount} words · ${m.fillerCount} fillers` +
          (m.paceWpm ? ` · about ${m.paceWpm} words a minute` : "") +
          (res.done ? " · interview complete" : "");
      }
    });
  }

  const fetchBtn = el("fetch-pack-btn");
  if (fetchBtn) {
    fetchBtn.addEventListener("click", async () => {
      const url = el("pack-url-input").value.trim();
      const res = await page.fetchRubricPack(url);
      if (!res.ok) showFormError("pack-error", res.reason);
      else {
        clearFormError("pack-error");
        el("pack-url-input").value = "";
      }
    });
  }

  wireMic(page);
}

function showFormError(id, msg) {
  const e = el(id);
  if (e) {
    e.textContent = msg;
    e.hidden = false;
  }
}

function clearFormError(id) {
  const e = el(id);
  if (e) {
    e.textContent = "";
    e.hidden = true;
  }
}

// Voice answers: the browser's own speech recognition fills the answer box and the
// elapsed speaking time becomes durationSeconds. No audio leaves the page.
function wireMic(page) {
  const micBtn = el("mic-btn");
  if (!micBtn || !page.micSupported()) {
    if (micBtn) micBtn.disabled = true;
    return;
  }
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new Ctor();
  rec.lang = "en-IN";
  rec.interimResults = true;
  rec.continuous = true;
  let startedAt = null;
  let finalText = "";
  rec.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const r = event.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interim += r[0].transcript;
    }
    const area = el("answer-input");
    if (area) area.value = (finalText + " " + interim).trim();
  };
  rec.onend = () => {
    micBtn.textContent = "🎙 Speak";
    micBtn.dataset.recording = "false";
    if (startedAt) {
      page.setPendingDuration(Math.round((Date.now() - startedAt) / 1000));
      startedAt = null;
    }
  };
  rec.onerror = () => {
    micBtn.textContent = "🎙 Speak";
    micBtn.dataset.recording = "false";
    startedAt = null;
  };
  micBtn.addEventListener("click", () => {
    if (micBtn.dataset.recording === "true") {
      rec.stop();
      return;
    }
    finalText = el("answer-input") ? el("answer-input").value : "";
    startedAt = Date.now();
    micBtn.dataset.recording = "true";
    micBtn.textContent = "■ Stop";
    try {
      rec.start();
    } catch {
      micBtn.dataset.recording = "false";
      micBtn.textContent = "🎙 Speak";
    }
  });
}

export class App {
  static page = null;

  static init() {
    App.page = new ParikshaPage();
    wirePage(App.page);
    App.page.render();
  }
}

if (typeof document !== "undefined" && document.getElementById) {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.init());
  } else {
    App.init();
  }
}
