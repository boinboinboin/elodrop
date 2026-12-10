// A headless browser for the archive's Instagram carousels (render-slides.mjs, and each carousel's capture.mjs):
// playwright-core (archive/package.json: npm install in archive/) on the headless shell Playwright keeps in
// ~/.cache/ms-playwright (npx playwright install chromium-headless-shell, once).
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { chromium } from "playwright-core";

function headlessShell() {
  const cache = `${homedir()}/.cache/ms-playwright`;
  const dir = existsSync(cache) ? readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell")).sort().at(-1) : null;
  const path = dir && `${cache}/${dir}/chrome-headless-shell-linux64/chrome-headless-shell`;
  return path && existsSync(path) ? path : undefined;
}

/** A browser and a page `width` wide at `scale` device pixels per CSS pixel; `theme` is kept in localStorage, as the site does */
export async function openPage({ width = 1200, height = 1500, scale = 1, theme } = {}) {
  const browser = await chromium.launch({ executablePath: headlessShell() });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, ignoreHTTPSErrors: true });
  if (theme) await context.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch {} }, theme);
  return { browser, page: await context.newPage() };
}
