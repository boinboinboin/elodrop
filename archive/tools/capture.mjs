// Captures the site's components for a carousel's slides (<carousel>/img/*.png), from a running dev server, in the Totebag
// theme (the slides' palette) at phone width, with players and clubs anonymized: player names become "Spiller A",
// "Spiller B", … in order of appearance (or the letter capture.json gives a player id), club names "Klubb A", …,
// tournament names "Turnering (SEN B)" (a league match's "Lagkamp (2. HS)"), and logos are hidden (unless a shot has "anonymize": false). A shot with
// "noClubs" drops the clubs instead; one with "roles" (match lists) shows the opponents by rating only ("mot 986 /
// 1133") and the partner as "makker", with no letters at all.
//
// What to capture is in the carousel's capture.json (not committed: it has player ids); see captureTypes below.
// Club names come from the local pipeline run (pipeline/export/matches), so run the pipeline's export first.
// Usage: node tools/capture.mjs <carousel folder> [upset.png …]   (from archive/, with the dev server running: cd web &&
// npm run dev; only the images named, or all). Each shot may also "hide" selectors within it (or "hideText": the
// elements whose text starts with it), smudge texts ("smudge") or the charts' value axis ("maskAxis"), keep only some table
// rows ("keepRows", by index), and skip anonymizing ("anonymize": false). The carousel may keep some real: "keepClubs"
// (club names, or true: all; a shot with "anonymizeClubs" anonymizes them all anyway), "keepPlayers" (player ids) and "keepTournaments" (true: the tournaments' names). img/sizes.json gets each image's width
// and smallest text, for render-slides.mjs's check.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openPage } from "./browser.mjs";

const DIR = resolve(process.argv[2] ?? ".");
const EXPORT = `${dirname(fileURLToPath(import.meta.url))}/../../pipeline/export`;
const config = JSON.parse(readFileSync(`${DIR}/capture.json`, "utf8"));
const SITE = config.site ?? "https://localhost:3000";
mkdirSync(`${DIR}/img`, { recursive: true });

// Every club name in the match logs (clubs at the time of each match, so old clubs too)
function clubNames() {
  const names = new Set();
  for (const f of readdirSync(`${EXPORT}/matches`)) {
    const log = JSON.parse(readFileSync(`${EXPORT}/matches/${f}`, "utf8"));
    for (const rows of Object.values(log.pools))
      for (const r of rows) for (const p of [r.partner, ...r.opponents]) if (p?.club) names.add(p.club);
  }
  return [...names].filter((n) => n.length > 2).sort((a, b) => b.length - a.length);
}
const ALL_CLUBS = clubNames();
const KEEP_CLUBS = new Set(config.keepClubs === true ? ALL_CLUBS : config.keepClubs ?? []);
const CLUBS = ALL_CLUBS.filter((c) => !KEEP_CLUBS.has(c));

/** In the page: anonymize everything within `root` (see the top) */
function anonymize(root, { clubs, letters, noClubs, roles, keepPlayers, keepTournaments, keepClubs }) {
  const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const taken = new Set(Object.values(letters));
  const next = () => [...ABC].find((l) => !taken.has(l) && taken.add(l));
  // Soft hyphens (long words are hyphenated) would split the names
  const walker = () => document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let w = walker(), n; (n = w.nextNode()); ) n.nodeValue = n.nodeValue.replaceAll("­", "");
  const shown = (e) => e.getClientRects().length > 0;
  if (noClubs) {
    for (const a of root.querySelectorAll('a[href*="/clubs/"]')) (a.parentElement.children.length === 1 ? a.parentElement : a).remove();
    for (const e of root.querySelectorAll(".match-note")) if (e.textContent.trim().startsWith("·")) e.remove();
  }
  // Match lists by role: "mot 986 / 1133", "med makker 1240"
  if (roles)
    for (const td of root.querySelectorAll("tbody td")) {
      let first = true;
      for (const a of td.querySelectorAll('a[href*="/players/"]')) {
        if (/^\s*med\b/.test(a.parentElement.textContent)) { a.textContent = "makker"; a.removeAttribute("href"); continue; }
        if (a.nextSibling?.nodeType === 3) a.nextSibling.remove();
        if (first) { a.replaceWith("mot "); first = false; } else a.remove();
      }
    }
  // Players: by link, the same player the same letter (only what shows: hidden rows get no letters)
  const players = new Map(Object.entries(letters));
  for (const a of root.querySelectorAll('a[href*="/players/"]')) {
    if (!shown(a)) continue;
    const id = a.getAttribute("href").match(/\/players\/(\d+)(?:[?#]|$)/)?.[1];
    if (!id || keepPlayers.includes(id)) continue;
    if (!players.has(id)) players.set(id, next());
    a.textContent = `Spiller ${players.get(id)}`;
  }
  // Tournaments: the class only
  if (!keepTournaments) for (const e of root.querySelectorAll('a[href*="/tournaments/"], .match-event')) {
    const cls = e.textContent.match(/\(([^()]+)\)\s*$/)?.[1];
    // a league match links to its team match
    const what = e.getAttribute("href")?.includes("/team-matches/") ? "Lagkamp" : "Turnering";
    e.textContent = cls ? `${what} (${cls})` : what;
  }
  // Clubs: by name, in any text (the SVG charts' too)
  const club = new Map();
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?<![\\p{L}\\d])(${clubs.map(escape).join("|")})(?![\\p{L}\\d])`, "gu");
  // (none to anonymize: an empty pattern would match everywhere)
  if (clubs.length) for (let w = walker(), n; (n = w.nextNode()); ) {
    if (n.parentElement.closest('a[href*="/players/"]') || !shown(n.parentElement)) continue;
    n.nodeValue = n.nodeValue.replace(re, (name) => {
      if (!club.has(name)) club.set(name, [...ABC][club.size]);
      return `Klubb ${club.get(name)}`;
    });
  }
  // Club logos (in a club's link, or beside it), not the badges' art
  for (const img of root.querySelectorAll("img")) {
    const link = !img.closest("button, li") && (img.closest('a[href*="/clubs/"]') || img.parentElement.querySelector('a[href*="/clubs/"]'));
    if (link && !keepClubs.includes(link.textContent.trim())) img.style.display = "none";
  }
}

/** The element to capture, marked data-capture, by type */
const captureTypes = {
  /**
   * Any part of a page (`url`, or a player's page, in a `discipline` if given): the element `container` (a selector,
   * default a card: div.bg-white) around the heading `heading` (its text; after the discipline's own heading if
   * there is one), or "parent" for the heading's parent; with only its children matching `keep` if given. Buttons
   * named in `clicks` (their text, or "css:" and a selector) are clicked first, in order; `open` opens the
   * Disclosures (details) within. Or `selector`: the element itself, without a heading.
   */
  async section(page, { url, player, discipline, heading, selector, container, keep, clicks = [], open }) {
    if (player && discipline) await openDiscipline(page, player, discipline);
    else await page.goto(`${SITE}${url ?? `/players/${player}`}`, { waitUntil: "networkidle", timeout: 120000 });
    for (const c of clicks) {
      if (c.startsWith("css:")) { await page.locator(c.slice(4)).first().click(); await page.waitForTimeout(1000); continue; }
      await page.locator("button:visible", { hasText: new RegExp(`^\\s*${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`) }).first().click();
      await page.waitForTimeout(1000);
    }
    await page.evaluate(({ heading, selector, container, keep, discipline, open }) => {
      if (selector) {
        const el = document.querySelector(selector);
        if (open) for (const d of el.querySelectorAll("details")) d.open = true;
        return el.setAttribute("data-capture", "");
      }
      const hs = [...document.querySelectorAll("h1, h2, h3")].filter((x) => x.getClientRects().length);
      const after = discipline ? hs.find((x) => x.textContent.trim() === discipline) : null;
      const h = hs.find((x) => x.textContent.trim() === heading && (!after || x === after || after.compareDocumentPosition(x) & 4));
      if (!h) throw new Error(`no heading "${heading}"`);
      const el = container === "parent" ? h.parentElement : h.closest(container ?? "div.bg-white");
      if (keep) for (const c of el.children) if (!keep.some((sel) => c.matches(sel))) c.style.display = "none";
      if (open) for (const d of el.querySelectorAll("details")) d.open = true;
      el.setAttribute("data-capture", "");
    }, { heading, selector, container, keep, discipline, open });
    await page.waitForTimeout(800);
  },
  /** A part of How it works: "winchance" (the sliders set to `ratings`), "start" (the start table) or "tested" */
  async howItWorks(page, { part, ratings = [1800, 2100] }) {
    await page.goto(`${SITE}/how-it-works`, { waitUntil: "networkidle", timeout: 120000 });
    if (part === "start") { await page.locator("button[role=switch]").first().click(); await page.waitForTimeout(600); }
    await page.evaluate(({ part, ratings }) => {
      let el;
      if (part === "winchance") {
        const inputs = document.querySelectorAll('input[type="range"]');
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        inputs.forEach((input, i) => { set.call(input, String(ratings[i])); input.dispatchEvent(new Event("input", { bubbles: true })); });
        el = inputs[0].closest("div.bg-white");
        // its note is about 21-point sets
        [...el.querySelectorAll(":scope > p")].at(-1).style.display = "none";
      } else if (part === "start") el = [...document.querySelectorAll("table")].find((t) => /Startrating/.test(t.textContent));
      else if (part === "tested") el = [...document.querySelectorAll("dl")].find((d) => /Høyest rating vant/.test(d.textContent));
      el.setAttribute("data-capture", "");
    }, { part, ratings });
  },
  /** The smallest card (an article, or a box with a background) on `url` holding `text` */
  async card(page, { url, text }) {
    await page.goto(`${SITE}${url}`, { waitUntil: "networkidle", timeout: 120000 });
    await page.evaluate((text) => {
      const cards = [...document.querySelectorAll("article, li, div")].filter((e) => e.textContent.includes(text) && e.getBoundingClientRect().width > 0 && (e.tagName === "ARTICLE" || getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)"));
      const el = cards.sort((a, b) => a.textContent.length - b.textContent.length)[0];
      el.style.height = "auto";
      el.setAttribute("data-capture", "");
    }, text);
  },
  /** The top `rows` of a ranking list (`url`), with its class header */
  async rankings(page, { url = "/rankings", rows = 5 }) {
    await page.goto(`${SITE}${url}`, { waitUntil: "networkidle", timeout: 120000 });
    await page.addStyleTag({ content: "[data-capture] tbody tr:not([data-keep]){display:none!important}" });
    await page.evaluate((rows) => {
      const t = [...document.querySelectorAll("table")].find((t) => /Klasse E/.test(t.textContent));
      [...t.tBodies].flatMap((b) => [...b.rows]).forEach((r, i) => { if (i <= rows) r.setAttribute("data-keep", ""); });
      t.setAttribute("data-capture", "");
    }, rows);
  },
  /** A player's rating chart in one discipline ("Herresingle") */
  async chart(page, { player, discipline }) {
    await openDiscipline(page, player, discipline);
    await page.evaluate((discipline) => {
      const h = [...document.querySelectorAll("h2")].find((x) => x.textContent.trim() === discipline);
      const h3 = [...document.querySelectorAll("h3")].find((x) => x.textContent.trim() === "Ratinghistorikk" && h.compareDocumentPosition(x) & 4);
      h3.closest("div.bg-white").setAttribute("data-capture", "");
    }, discipline);
  },
  /** A player's matches in one discipline, only those of the event holding `event` */
  async matches(page, { player, discipline, event }) {
    await openDiscipline(page, player, discipline);
    const mark = () => page.evaluate((discipline) => {
      const hs = [...document.querySelectorAll("h2")];
      const h = hs.find((x) => x.textContent.trim() === discipline);
      const next = hs[hs.indexOf(h) + 1];
      const within = (e) => h.compareDocumentPosition(e) & 4 && (!next || next.compareDocumentPosition(e) & 2);
      const t = [...document.querySelectorAll("table")].find((t) => within(t) && /Motstander/.test(t.textContent));
      const all = [...document.querySelectorAll("button")].find((b) => within(b) && /Vis alle/.test(b.textContent));
      t?.setAttribute("data-capture", "");
      all?.setAttribute("data-all", "");
      return !!all;
    }, discipline);
    if (await mark()) { await page.locator("[data-all]").click(); await page.waitForTimeout(2000); await mark(); }
    const rows = await page.evaluate((event) => {
      const t = document.querySelector("[data-capture]");
      let n = 0;
      for (const r of t.querySelectorAll("tbody tr")) if (r.textContent.replaceAll("\u00AD", "").includes(event)) n++; else r.remove();
      return n;
    }, event);
    if (!rows) throw new Error(`no matches of "${event}"`);
  },
};

async function openDiscipline(page, player, discipline) {
  await page.goto(`${SITE}/players/${player}`, { waitUntil: "networkidle", timeout: 120000 });
  const tab = page.locator("button", { hasText: new RegExp(`^[A-Z]{2}${discipline}$`) });
  if (await tab.count()) { await tab.first().click(); await page.waitForTimeout(800); }
  await page.evaluate((d) => [...document.querySelectorAll("h2")].find((x) => x.textContent.trim() === d)?.scrollIntoView(), discipline);
  await page.waitForTimeout(2500);
}

const SIZES = `${DIR}/img/sizes.json`;
const sizes = existsSync(SIZES) ? JSON.parse(readFileSync(SIZES, "utf8")) : {};
const only = process.argv.slice(3);
for (const shot of config.shots.filter((s) => !only.length || only.includes(s.out))) {
  const { browser, page } = await openPage({ width: shot.width ?? 430, height: 1400, scale: shot.scale ?? 2.5, theme: "totebag" });
  // the dev server's button, and sticky headers over the rows
  page.on("load", () => page.addStyleTag({ content: "nextjs-portal{display:none!important} .sticky,thead,th{position:static!important} html,body{scroll-behavior:auto!important}" }).catch(() => {}));
  await captureTypes[shot.type](page, shot);
  // the page as wide as the element needs, and the window as tall as the page, so nothing scrolls (the page
  // scrolled itself back and forth, and the shot caught what was beside the element); first: a chart redraws when
  // the window's size changes, undoing what's below
  const box = await page.locator("[data-capture]").boundingBox();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: Math.max(shot.width ?? 430, Math.ceil(box.width + 60)), height: Math.max(1400, height) });
  await page.waitForTimeout(1000);
  await page.evaluate(({ hide, hideText, keepRows }) => {
    const el = document.querySelector("[data-capture]");
    for (let e = el; e && e !== document.body; e = e.parentElement) { e.style.maxHeight = "none"; e.style.overflow = "visible"; }
    // the match key (shown from 640 px up, not on phones)
    for (const k of el.querySelectorAll(".match-key")) k.style.display = "none";
    // what the slide leaves out: by selector, and a table's rows but those kept (by index)
    for (const sel of hide) for (const e of el.querySelectorAll(sel)) e.style.display = "none";
    // and by text: the innermost element whose text starts with it
    for (const text of hideText) {
      const found = [...el.querySelectorAll("*")].filter((e) => e.textContent.trim().startsWith(text));
      found.filter((e) => !found.some((o) => o !== e && e.contains(o))).forEach((e) => (e.style.display = "none"));
    }
    if (keepRows) el.querySelectorAll("tbody tr").forEach((r, i) => { if (!keepRows.includes(i)) r.remove(); });
  }, { hide: shot.hide ?? [], hideText: shot.hideText ?? [], keepRows: shot.keepRows ?? null });
  // the carousel's own replacements (capture.json "replace": text → text), e.g. the page's player's name
  const replace = Object.entries({ ...config.replace, ...shot.replace });
  if (replace.length) await page.evaluate((replace) => {
    const el = document.querySelector("[data-capture]");
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode()); ) for (const [a, b] of replace) n.nodeValue = n.nodeValue.replaceAll(a, b);
  }, replace);
  // Smudges: what's hidden shows as a soft skeleton block, as wide as the text it hides. "smudge": texts to hide
  // (each occurrence; in a chart the whole label holding it), and "maskAxis": the charts' value axis (the numbers
  // at the left, above the bottom), so the shape shows without the values
  if (shot.smudge || shot.maskAxis) await page.evaluate(({ texts, axis }) => {
    // glossy: a horizontal sheen in the upper half over a slightly darker base, and a highlight on top
    const stops = [["0%", "#e4ddc8"], ["28%", "#f6f2e6"], ["48%", "#e6dfca"], ["100%", "#d0c7ac"]];
    const gloss = `linear-gradient(180deg, ${stops.map(([at, c]) => `${c} ${at}`).join(", ")})`;
    const root = document.querySelector("[data-capture]");
    const NS = "http://www.w3.org/2000/svg";
    const svgSmudge = (t) => {
      const svg = t.ownerSVGElement;
      if (!svg.querySelector("#smudge-gloss")) {
        const g = document.createElementNS(NS, "linearGradient");
        for (const [k, v] of Object.entries({ id: "smudge-gloss", x1: 0, y1: 0, x2: 0, y2: 1 })) g.setAttribute(k, v);
        for (const [at, c] of stops) { const st = document.createElementNS(NS, "stop"); st.setAttribute("offset", at); st.setAttribute("stop-color", c); g.append(st); }
        const defs = document.createElementNS(NS, "defs");
        defs.append(g);
        svg.prepend(defs);
      }
      const b = t.getBBox();
      const box = { x: b.x - 1, y: b.y + b.height * 0.12, width: b.width + 2, height: b.height * 0.8 };
      const r = document.createElementNS(NS, "rect");
      for (const [k, v] of Object.entries({ ...box, rx: box.height / 2, fill: "url(#smudge-gloss)" })) r.setAttribute(k, v);
      // the highlight: a thin light line along the top
      const hl = document.createElementNS(NS, "rect");
      for (const [k, v] of Object.entries({ x: box.x + box.height * 0.3, y: box.y + box.height * 0.12, width: Math.max(0, box.width - box.height * 0.6), height: box.height * 0.16, rx: box.height * 0.08, fill: "#ffffff", opacity: 0.55 })) hl.setAttribute(k, v);
      r.style.filter = hl.style.filter = "blur(0.4px)";
      t.before(r, hl);
      t.style.visibility = "hidden";
    };
    for (const svg of root.querySelectorAll("svg")) {
      const box = svg.getBoundingClientRect();
      for (const t of svg.querySelectorAll("text")) {
        const r = t.getBoundingClientRect();
        const isAxis = axis && /^#?[\d\s\u00a0\u202f]+$/.test(t.textContent.trim()) && r.right < box.left + box.width * 0.2 && r.top < box.top + box.height * 0.9;
        if (isAxis || texts.some((x) => t.textContent.includes(x))) svgSmudge(t);
      }
    }
    if (!texts.length) return;
    const re = new RegExp(texts.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    for (let n; (n = w.nextNode()); ) if (!n.parentElement.closest("svg") && re.test(n.nodeValue)) nodes.push(n);
    for (const n of nodes) {
      const parts = n.nodeValue.split(new RegExp(`(${re.source})`));
      n.replaceWith(...parts.map((part, i) => {
        if (i % 2 === 0) return part;
        const s = document.createElement("span");
        s.textContent = part;
        Object.assign(s.style, { display: "inline-block", color: "transparent", background: gloss, borderRadius: "0.3em", lineHeight: "0.9", boxShadow: "inset 0 0.08em 0 rgba(255,255,255,0.75), inset 0 -0.06em 0 rgba(90,80,50,0.12)", filter: "blur(0.3px)" });
        return s;
      }));
    }
  }, { texts: shot.smudge ?? [], axis: !!shot.maskAxis });
  const options = JSON.stringify({ clubs: shot.anonymizeClubs ? ALL_CLUBS : CLUBS, letters: { ...config.letters, ...shot.letters }, noClubs: !!shot.noClubs, roles: !!shot.roles, keepPlayers: (config.keepPlayers ?? []).map(String), keepTournaments: !!config.keepTournaments, keepClubs: shot.anonymizeClubs ? [] : [...KEEP_CLUBS] });
  if (shot.anonymize !== false) await page.evaluate(`(${anonymize})(document.querySelector("[data-capture]"), ${options})`);
  await page.waitForTimeout(400);
  // no hover on what's under the mouse
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  // the margin as padding, and the element measured and shot in one step (a box measured first can be stale by the
  // time of the shot, when something above it still moves; fullPage resizes the window and the charts redraw)
  const m = shot.margin ?? 0;
  if (m) await page.locator("[data-capture]").evaluate((e, m) => { e.style.padding = `${m / 2}px ${m}px`; }, m);
  await page.locator("[data-capture]").screenshot({ path: `${DIR}/img/${shot.out}` });
  // its width and smallest text, in CSS pixels: tools/render-slides.mjs checks the text is big enough on the slide
  const minFont = await page.locator("[data-capture]").evaluate((el) => {
    let min = Infinity;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode()); ) if (n.nodeValue.trim() && n.parentElement.getBoundingClientRect().width > 2) min = Math.min(min, parseFloat(getComputedStyle(n.parentElement).fontSize));
    return min;
  });
  sizes[shot.out] = { width: Math.round((await page.locator("[data-capture]").boundingBox()).width), minFont };
  console.log(`${shot.out}: ${sizes[shot.out].width} px wide, smallest text ${minFont} px`);
  await browser.close();
}
writeFileSync(SIZES, JSON.stringify(sizes, null, 2));
