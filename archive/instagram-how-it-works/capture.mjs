// Captures the site's components for this carousel's slides (img/*.png), from a running dev server, in the Totebag
// theme (the slides' palette) at phone width, with players and clubs anonymized: player names become "Spiller A",
// "Spiller B", … in order of appearance (or the letter capture.json gives a player id), club names "Klubb A", …,
// tournament names "Turnering (SEN B)", and logos are hidden (unless a shot has "anonymize": false). A shot with
// "noClubs" drops the clubs instead; one with "roles" (match lists) shows the opponents by rating only ("mot 986 /
// 1133") and the partner as "makker", with no letters at all.
//
// What to capture is in capture.json next to this (not committed: it has player ids); see captureTypes below.
// Club names come from the local pipeline run (pipeline/export/matches), so run the pipeline's export first.
// Usage: node instagram-how-it-works/capture.mjs [upset.png …]   (from archive/, with the dev server running: cd web &&
// npm run dev; only the images named, or all). Each shot may also "hide" selectors within it, keep only some table
// rows ("keepRows", by index), and skip anonymizing ("anonymize": false). img/sizes.json gets each image's width
// and smallest text, for render-slides.mjs's check.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openPage } from "../tools/browser.mjs";

const DIR = dirname(fileURLToPath(import.meta.url));
const EXPORT = `${DIR}/../../pipeline/export`;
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
const CLUBS = clubNames();

/** In the page: anonymize everything within `root` (see the top) */
function anonymize(root, { clubs, letters, noClubs, roles }) {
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
    const id = a.getAttribute("href").match(/players\/(\d+)/)?.[1];
    if (!id) continue;
    if (!players.has(id)) players.set(id, next());
    a.textContent = `Spiller ${players.get(id)}`;
  }
  // Tournaments: the class only
  for (const e of root.querySelectorAll('a[href*="/tournaments/"], .match-event')) {
    const cls = e.textContent.match(/\(([^()]+)\)\s*$/)?.[1];
    e.textContent = cls ? `Turnering (${cls})` : "Turnering";
  }
  // Clubs: by name, in any text (the SVG charts' too)
  const club = new Map();
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?<![\\p{L}\\d])(${clubs.map(escape).join("|")})(?![\\p{L}\\d])`, "gu");
  for (let w = walker(), n; (n = w.nextNode()); ) {
    if (n.parentElement.closest('a[href*="/players/"]') || !shown(n.parentElement)) continue;
    n.nodeValue = n.nodeValue.replace(re, (name) => {
      if (!club.has(name)) club.set(name, [...ABC][club.size]);
      return `Klubb ${club.get(name)}`;
    });
  }
  // Logos
  for (const img of root.querySelectorAll("img")) img.style.visibility = "hidden";
}

/** The element to capture, marked data-capture, by type */
const captureTypes = {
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
const only = process.argv.slice(2);
for (const shot of config.shots.filter((s) => !only.length || only.includes(s.out))) {
  const { browser, page } = await openPage({ width: shot.width ?? 430, height: 1400, scale: shot.scale ?? 2.5, theme: "totebag" });
  // the dev server's button, and sticky headers over the rows
  page.on("load", () => page.addStyleTag({ content: "nextjs-portal{display:none!important} .sticky,thead,th{position:static!important}" }).catch(() => {}));
  await captureTypes[shot.type](page, shot);
  await page.evaluate(({ hide, keepRows }) => {
    const el = document.querySelector("[data-capture]");
    for (let e = el; e && e !== document.body; e = e.parentElement) { e.style.maxHeight = "none"; e.style.overflow = "visible"; }
    // the match key (shown from 640 px up, not on phones)
    for (const k of el.querySelectorAll(".match-key")) k.style.display = "none";
    // what the slide leaves out: by selector, and a table's rows but those kept (by index)
    for (const sel of hide) for (const e of el.querySelectorAll(sel)) e.style.display = "none";
    if (keepRows) el.querySelectorAll("tbody tr").forEach((r, i) => { if (!keepRows.includes(i)) r.remove(); });
  }, { hide: shot.hide ?? [], keepRows: shot.keepRows ?? null });
  const options = JSON.stringify({ clubs: CLUBS, letters: shot.letters ?? {}, noClubs: !!shot.noClubs, roles: !!shot.roles });
  if (shot.anonymize !== false) await page.evaluate(`(${anonymize})(document.querySelector("[data-capture]"), ${options})`);
  await page.waitForTimeout(400);
  // with a margin, and the page as wide as the element needs
  const box = await page.locator("[data-capture]").boundingBox();
  await page.setViewportSize({ width: Math.max(shot.width ?? 430, Math.ceil(box.width + 60)), height: Math.ceil(Math.max(1400, box.height + 200)) });
  await page.locator("[data-capture]").evaluate((e) => e.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(300);
  const b = await page.locator("[data-capture]").boundingBox();
  const m = shot.margin ?? 0;
  await page.screenshot({ path: `${DIR}/img/${shot.out}`, clip: { x: b.x - m, y: b.y - m / 2, width: b.width + 2 * m, height: b.height + m } });
  // its width and smallest text, in CSS pixels: tools/render-slides.mjs checks the text is big enough on the slide
  const minFont = await page.locator("[data-capture]").evaluate((el) => {
    let min = Infinity;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode()); ) if (n.nodeValue.trim() && n.parentElement.getBoundingClientRect().width > 2) min = Math.min(min, parseFloat(getComputedStyle(n.parentElement).fontSize));
    return min;
  });
  sizes[shot.out] = { width: Math.round(b.width + 2 * m), minFont };
  console.log(`${shot.out}: ${Math.round(b.width + 2 * m)} px wide, smallest text ${minFont} px`);
  await browser.close();
}
writeFileSync(SIZES, JSON.stringify(sizes, null, 2));
