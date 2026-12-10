// Renders a carousel's slides.html to PNGs: each <section class="slide"> as s1.png, s2.png, … next to it
// (old ones removed first), and lists slides with something running into the footer or a screenshot whose text
// comes out too small.
// Usage: node tools/render-slides.mjs <carousel folder>   (from archive/, after npm install)
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { openPage } from "./browser.mjs";

const dir = resolve(process.argv[2] ?? ".");
// The smallest text on a 1080 px slide that still reads on a phone
const MIN_TEXT = 24;
const sizes = existsSync(`${dir}/img/sizes.json`) ? JSON.parse(readFileSync(`${dir}/img/sizes.json`, "utf8")) : {};
for (const f of readdirSync(dir)) if (/^s\d+\.png$/.test(f)) rmSync(`${dir}/${f}`);
const { browser, page } = await openPage();
await page.goto(`file://${dir}/slides.html`, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
const count = await page.locator("section.slide").count();
for (let i = 0; i < count; i++) {
  const slide = page.locator("section.slide").nth(i);
  // anything but the footer within its 130 px
  const near = await slide.evaluate((s) => {
    const bottom = s.getBoundingClientRect().bottom - 130;
    return [...s.querySelectorAll("*")].filter((e) => !e.closest(".footer") && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().bottom > bottom).length;
  });
  if (near) console.log(`s${i + 1}: something runs into the footer`);
  // screenshots (img/sizes.json, from the carousel's capture.mjs) whose smallest text is under MIN_TEXT on the slide
  const small = await slide.evaluate((s, sizes) => [...s.querySelectorAll("img")].map((img) => {
    const size = sizes[img.getAttribute("src").replace(/^img\//, "")];
    return size && { src: img.getAttribute("src"), text: (size.minFont * parseFloat(getComputedStyle(img).width)) / size.width };
  }).filter(Boolean), sizes);
  for (const { src, text } of small) if (text < MIN_TEXT) console.log(`s${i + 1}: ${src}'s smallest text is ${text.toFixed(1)} px (under ${MIN_TEXT})`);
  await slide.screenshot({ path: `${dir}/s${i + 1}.png` });
}
console.log(`${count} slides in ${dir}`);
await browser.close();
