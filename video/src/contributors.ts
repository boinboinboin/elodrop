import type { RaceData } from "./Race";

/** A club's players or pairs counted in its strength in week `w`, best first (ids), or null without the data */
export function contributorsAt(d: RaceData, id: number, w: number): number[][] | null {
  const periods = d.contributors?.[id];
  if (!periods) return null;
  let slots: number[][] = [];
  for (const [from, s] of periods) {
    if (from > w) break;
    slots = s;
  }
  return slots;
}

// A surname: the name's last word, with a "jr"/"sr" kept with the word before it ("Bergland sr")
const surname = (name: string) => {
  const words = name.trim().split(/\s+/);
  const lastWord = words.at(-1) ?? "";
  return words.length > 2 && /^(jr|sr)\.?$/i.test(lastWord) ? words.slice(-2).join(" ") : lastWord;
};

/**
 * The players counted as short names: surnames, a pair joined by "/", the slots by " · "
 * ("Flåtten/J. Østhassel · Bøhn/Marum · S. Østhassel/Smith"); two players of the club with the same surname get their
 * first initial too
 */
export function contributorsText(d: RaceData, slots: number[][]): string {
  const names = d.names ?? {};
  const ids = slots.flat();
  const count = new Map<string, number>();
  for (const id of ids) count.set(surname(names[id] ?? ""), (count.get(surname(names[id] ?? "")) ?? 0) + 1);
  const short = (id: number) => {
    const name = names[id] ?? "";
    const s = surname(name);
    return (count.get(s) ?? 0) > 1 ? `${name.trim()[0]}. ${s}` : s;
  };
  return slots.map((slot) => slot.map(short).join("/")).join(" · ");
}

// The pools' short names, in the order of RaceData.poolRanks
const POOLS = ["HS", "DS", "HD", "DD", "MD"];

/** The combined club race: a club's rank in each pool in week `w` ("HS 2 · DS 1 · HD 1 · DD 1 · MD 1"), or null */
export function poolRanksText(d: RaceData, id: number, w: number): string | null {
  const periods = d.poolRanks?.[id];
  if (!periods) return null;
  let ranks: number[] | null = null;
  for (const [from, r] of periods) {
    if (from > w) break;
    ranks = r;
  }
  return ranks ? ranks.map((r, i) => `${POOLS[i]} ${r}`).join(" · ") : "";
}
