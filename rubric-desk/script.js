// Rubric Desk page logic. The page's buttons and the site actions call the same
// methods. All operations are reads: the desk publishes, it changes nothing.
import { SITE, PACKS, matchPack, packById, packOutline } from "./data.js";

class DeskPage {
  constructor() {
    this.base = new URL("./", document.baseURI).href;
  }

  getState() {
    return {
      site: { name: SITE.name, tagline: SITE.tagline },
      packs: PACKS.map((p) => packOutline(p, this.base)),
      pariksha: SITE.parikshaUrl,
      schema: SITE.schemaUrl,
      howToPublish: "Publish rubrics/<id>.json files that follow the schema, list them in your own data.js, and host the folder on any static host with CORS enabled on the public files.",
    };
  }

  packIds() {
    return PACKS.map((p) => p.id);
  }

  async getPack(id) {
    const pack = packById(id);
    if (!pack) {
      return { ok: false, reason: `Unknown pack "${id}". This desk publishes: ${this.packIds().join(", ")}.`, field: "packId" };
    }
    const url = new URL(pack.url, this.base).href;
    const res = await fetch(url, { credentials: "omit" });
    if (!res.ok) throw new Error(`The pack file answered ${res.status}.`);
    const full = await res.json();
    return { ok: true, pack: full, url };
  }

  matchRole(roleText) {
    if (typeof roleText !== "string" || roleText.trim().length < 3) {
      return { ok: false, reason: "Describe the role in a few words, such as 'backend internship at a payments company'.", field: "roleText" };
    }
    const { pack, score } = matchPack(roleText);
    if (!pack || score === 0) {
      return {
        ok: true,
        match: null,
        note: "No published pack fits that description well. The packs this desk has are listed with their summaries.",
        packs: PACKS.map((p) => packOutline(p, this.base)),
      };
    }
    return { ok: true, match: packOutline(pack, this.base), score };
  }
}

function el(id) {
  return document.getElementById(id);
}

function renderPacks(page) {
  const list = el("pack-list");
  if (!list || list.children.length > 0) return;
  for (const p of page.getState().packs) {
    const card = document.createElement("div");
    card.className = "pack-card";
    const title = document.createElement("h3");
    title.textContent = p.title;
    const summary = document.createElement("p");
    summary.textContent = p.summary;
    const link = document.createElement("a");
    link.href = p.url;
    link.textContent = p.url;
    link.className = "pack-url";
    card.append(title, summary, link);
    list.appendChild(card);
  }
}

export class App {
  static page = null;

  static init() {
    App.page = new DeskPage();
    renderPacks(App.page);
  }
}

if (typeof document !== "undefined" && document.getElementById) {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.init());
  } else {
    App.init();
  }
}
