// Players who have asked to be hidden: no page, search entry, rankings or badges, and "Anonym" without a link where
// others' results mention them. Their matches still count (rate.mjs rates them as before). export.mjs takes them out of
// every file it writes, as the data bucket is public.
//
// Who they are is never in this repo, which is public too: the ids are in the HIDDEN_PLAYERS secret (ids separated by
// spaces, "none" if there are none), and nothing here logs or throws one.
import { mergedIds } from "../rating/same-players.mjs";

export const HIDDEN_NAME = "Anonym";

/**
 * The hidden players' ids, with their merged ones (same-players.txt). In GitHub Actions the secret must be set, so
 * losing it stops the export instead of publishing them again; locally, unset means nobody.
 */
export function hiddenPlayers(env = process.env, merged = mergedIds()) {
  const text = (env.HIDDEN_PLAYERS ?? "").trim();
  if (!text && env.GITHUB_ACTIONS) throw new Error('Set the HIDDEN_PLAYERS secret (the ids of the players to hide, or "none")');
  if (!text || text === "none") return new Set();
  const ids = text.split(/[\s,]+/).filter(Boolean);
  if (ids.some((id) => !/^[1-9]\d*$/.test(id))) throw new Error('HIDDEN_PLAYERS: only player ids separated by spaces, or "none"');
  const kept = new Set(ids.map((id) => merged.get(+id) ?? +id));
  return new Set([...kept, ...[...merged].filter(([, to]) => kept.has(to)).map(([other]) => other)]);
}

/**
 * What takes hidden players out of a file: `ids`, and `names`, their names as rated (for where a player is listed by
 * name only). `redact(value)` gives a copy without them, `leftover(value)` whether one is still in it, in a shape
 * redact doesn't know (the Eliteserien files' bare ids).
 */
export function redactor(ids, names = new Set()) {
  const inKeys = ids.size ? new RegExp(`\\b(${[...ids].join("|")})\\b`, "g") : null;
  // A list naming players ("Name", "Name"), not a row of one player's values ([id, name, …])
  const isRow = (list) => typeof list[0] === "number";
  // By a player's id: their name (club history) or their values. A number is a tournament's page (tournamentLinks)
  const isPlayerKey = (key, value) => ids.has(+key) && typeof value !== "number";

  function redact(value) {
    if (Array.isArray(value)) return value.map((v) => (typeof v === "string" && names.has(v) && !isRow(value) ? HIDDEN_NAME : redact(v)));
    if (!value || typeof value !== "object") return value;
    const out = {};
    for (const [key, v] of Object.entries(value)) {
      if (isPlayerKey(key, v)) {
        if (typeof v === "string") out[0] = HIDDEN_NAME;
      } else if (key === "key" && typeof v === "string") out[key] = v.replace(inKeys, "0");
      else out[key] = redact(v);
    }
    // Every object with an id and a name is a player's
    if (typeof value.name === "string" && (ids.has(value.id) || (value.id == null && names.has(value.name)))) {
      if ("id" in out) out.id = null;
      out.name = HIDDEN_NAME;
      if ("club" in out) out.club = null;
      delete out.age;
    }
    return out;
  }

  function leftover(value) {
    if (Array.isArray(value)) return value.some((v) => ids.has(v) || (typeof v === "string" && names.has(v) && !isRow(value)) || leftover(v));
    if (!value || typeof value !== "object") return false;
    if (ids.has(value.id)) return true;
    return Object.entries(value).some(([key, v]) => isPlayerKey(key, v) || leftover(v));
  }

  return { redact, leftover };
}

/**
 * A club's history (club-history/<club>.json) names its players by id, and lists its best players by those ids: a
 * hidden player is 0 in both
 */
export function redactClubHistory(history, ids) {
  const slots = (list) => list.map(([week, best]) => [week, best.map((slot) => slot.map((id) => (ids.has(id) ? 0 : id)))]);
  const pools = Object.fromEntries(Object.entries(history.pools).map(([pool, h]) => [pool, h.top ? { ...h, top: slots(h.top) } : h]));
  return { ...history, pools };
}
