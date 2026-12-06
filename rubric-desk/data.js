// Rubric Desk - shared site data, used by the page and by the bridge frame. No DOM.
export const SITE = {
  name: "Rubric Desk",
  tagline: "Company-style interview rubrics for the open agentic web",
  parikshaUrl: "https://mithunsidhaarth.github.io/pariksha/",
  schemaUrl: "https://github.com/MithunSidhaarth/pariksha/blob/main/rubric-pack.schema.json",
};

// The packs this desk publishes. Each file lives at rubrics/<id>.json.
export const PACKS = [
  {
    id: "fintech-sde",
    title: "Fintech SDE Intern Rubric",
    url: "rubrics/fintech-sde.json",
    summary: "Backend-leaning software internship at a payments or banking company. Weighs correctness, data safety and how carefully a candidate talks about money.",
    fits: ["backend", "fintech", "payments", "banking", "java", "api"],
  },
  {
    id: "healthtech-ml",
    title: "Health-tech ML Intern Rubric",
    url: "rubrics/healthtech-ml.json",
    summary: "Applied machine learning internship on health data. Weighs honest metrics, leakage awareness and how a candidate talks about sensitive data.",
    fits: ["machine learning", "ml", "health", "medical", "model", "data science"],
  },
  {
    id: "ecommerce-data",
    title: "E-commerce Data Analyst Rubric",
    url: "rubrics/ecommerce-data.json",
    summary: "Analyst internship on marketplace data. Weighs SQL, funnel thinking and how clearly a candidate ties numbers to decisions.",
    fits: ["data", "analyst", "sql", "ecommerce", "dashboard", "funnel"],
  },
];

// Match a free-text role description to a pack. Deterministic substring scoring, so the
// assistant relays the desk's answer instead of inventing one.
export function matchPack(roleText) {
  const text = String(roleText || "").toLowerCase();
  let best = null;
  let bestScore = 0;
  for (const pack of PACKS) {
    const score = pack.fits.reduce((s, k) => s + (text.includes(k) ? 1 : 0), 0);
    if (score > bestScore) {
      best = pack;
      bestScore = score;
    }
  }
  return { pack: best, score: bestScore };
}

export function packById(id) {
  return PACKS.find((p) => p.id === id) || null;
}

export function packOutline(pack, baseUrl) {
  return {
    id: pack.id,
    title: pack.title,
    summary: pack.summary,
    url: new URL(pack.url, baseUrl).href,
  };
}
