// Hiding the players who have asked for it (hidden-players.mjs), with invented ids and names.
// Run with `node --test pipeline/` (or `pnpm pipeline:test`).
import assert from "node:assert/strict";
import { test } from "node:test";
import { hiddenPlayers, redactClubHistory, redactor } from "./hidden-players.mjs";

const ids = new Set([900001]);
const { redact, leftover } = redactor(ids, new Set(["Kari Test"]));

test("the list: ids with their merged ones, none, and required in GitHub Actions", () => {
  const merged = new Map([[900002, 900001], [900004, 900003]]);
  assert.deepEqual(hiddenPlayers({ HIDDEN_PLAYERS: "900001" }, merged), new Set([900001, 900002]));
  assert.deepEqual(hiddenPlayers({ HIDDEN_PLAYERS: "900002 900005" }, merged), new Set([900001, 900005, 900002]));
  assert.equal(hiddenPlayers({ HIDDEN_PLAYERS: "none", GITHUB_ACTIONS: "true" }, merged).size, 0);
  assert.equal(hiddenPlayers({}, merged).size, 0);
  assert.throws(() => hiddenPlayers({ GITHUB_ACTIONS: "true" }, merged), /HIDDEN_PLAYERS/);
  assert.throws(() => hiddenPlayers({ HIDDEN_PLAYERS: "", GITHUB_ACTIONS: "true" }, merged), /HIDDEN_PLAYERS/);
  // Unreadable: stops, without the id in the message
  assert.throws(() => hiddenPlayers({ HIDDEN_PLAYERS: "900001;x" }, merged), (e) => !e.message.includes("900001"));
});

test("a match: the player by id, however their name is spelled, and the id in its key", () => {
  const match = { key: "L900001 900001 vs 5", partner: { id: 900001, name: "Kari T. Test", rating: 573, club: "Test BK" }, opponents: [{ id: 5, name: "Ola", club: "Test BK" }] };
  const out = redact(match);
  assert.deepEqual(out, { key: "L900001 0 vs 5", partner: { id: null, name: "Anonym", rating: 573, club: null }, opponents: [{ id: 5, name: "Ola", club: "Test BK" }] });
  assert.equal(leftover(out), false);
  assert.equal(match.partner.id, 900001, "the original is left as it was");
});

test("by name only: a player not identified, and a list of names; a namesake with their own id is left alone", () => {
  assert.deepEqual(redact({ id: null, name: "Kari Test" }), { id: null, name: "Anonym" });
  assert.deepEqual(redact({ side1: ["Kari Test"] }), { side1: ["Anonym"] });
  const others = { players: [[7, "Kari Test", "Test BK"]], names: { 7: "Kari Test" }, one: { id: 7, name: "Kari Test" } };
  assert.deepEqual(redact(others), others);
  assert.equal(leftover(others), false);
});

test("maps by player id lose the player; tournaments with the same number stay", () => {
  assert.deepEqual(redact({ everyone: { 900001: ["K", 1], 5: ["M", 2] } }), { everyone: { 5: ["M", 2] } });
  const links = { tournamentLinks: { 900001: 11000 }, cup2000Id: 900001 };
  assert.deepEqual(redact(links), links);
  assert.equal(leftover(links), false);
});

test("a club's history: the player is 0 in the names and in the best players", () => {
  const history = { club: "Test BK", players: { 5: "Ola", 900001: "Kari Test" }, pools: { women: { rank: [1], top: [[0, [[900001], [5]]]] }, combined: { rank: [2] } } };
  const out = redact(redactClubHistory(history, ids));
  assert.deepEqual(out, { club: "Test BK", players: { 0: "Anonym", 5: "Ola" }, pools: { women: { rank: [1], top: [[0, [[0], [5]]]] }, combined: { rank: [2] } } });
  assert.equal(leftover(out), false);
});

test("bare ids elsewhere (the Eliteserien files) are found, so the export stops", () => {
  assert.equal(leftover(redact({ lineup: { WS1: { players: [900001] } } })), true);
});
