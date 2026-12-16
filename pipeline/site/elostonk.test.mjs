// EloStonk's scoring (elostonk.mjs; pipeline/README.md, "EloStonk"): 100 × (result − chance) per match before
// NEW_SCORING_FROM; from it a tenth of that, tournaments by placement, the deep-run extra and the upset bonus.
// Run with `node --test pipeline/` (or `pnpm pipeline:test`).
import assert from "node:assert/strict";
import { test } from "node:test";
import { NEW_SCORING_FROM, PLACEMENT, matchPoints, placementPoints, stonkFiles } from "./elostonk.mjs";

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
const before = "2026-12-25";

test("match by match: 100 × (result − chance) before NEW_SCORING_FROM, a tenth from it, with the upset bonus", () => {
  close(matchPoints({ result: 1, winChance: 0.2, upset: true }, before), 80);
  close(matchPoints({ result: 0, winChance: 0.9 }, NEW_SCORING_FROM), -9);
  close(matchPoints({ result: 1, winChance: 0.2, upset: true }, NEW_SCORING_FROM), 8 + 3);
  close(matchPoints({ result: 1, winChance: 0.48, upset: true }, NEW_SCORING_FROM), 5.2 + 0.2);
  // A win under an even chance that isn't an upset (an unsettled player in it) earns no bonus
  close(matchPoints({ result: 1, winChance: 0.2 }, NEW_SCORING_FROM), 8);
});

const knockout = { groups: [], singleGroup: false };
const grouped = { groups: [{}, {}], singleGroup: false };
const oneGroup = { groups: [{}], singleGroup: true };
const entry = (expected, result, early = null) => ({ actual: expected, early, result });

test("placement without groups: PLACEMENT.round per knockout round over expected, settled or not", () => {
  close(placementPoints(knockout, entry({ progress: 1.5 }, { progress: 2 }), true), 0.5 * PLACEMENT.round);
  close(placementPoints(knockout, entry({ progress: 2.5 }, { progress: 1 }), false), -1.5 * PLACEMENT.round);
});

test("placement with groups: group places count only for a settled entry, knockout rounds for all", () => {
  const e = entry({ progress: 0.5, groupRank: 2.6 }, { progress: 1, groupRank: 1 });
  close(placementPoints(grouped, e, true), 0.5 * PLACEMENT.groupRound + 1.6 * PLACEMENT.groupPlace);
  close(placementPoints(grouped, e, false), 0.5 * PLACEMENT.groupRound);
  // One group: its places only, and nothing for an unsettled entry
  const one = entry({ progress: 1.2, groupRank: 3 }, { progress: 3, groupRank: 1 });
  close(placementPoints(oneGroup, one, true), 2 * PLACEMENT.onePlace);
  close(placementPoints(oneGroup, one, false), 0);
});

test("a deep run: 1.5 × d(d − 1) more for d > 1 knockout rounds over expected, for a settled entry only", () => {
  close(placementPoints(knockout, entry({ progress: 0 }, { progress: 2 }), true), 2 * PLACEMENT.round + 3);
  close(placementPoints(knockout, entry({ progress: 0 }, { progress: 3 }), true), 3 * PLACEMENT.round + 9);
  close(placementPoints(knockout, entry({ progress: 0 }, { progress: 3 }), false), 3 * PLACEMENT.round);
  close(placementPoints(knockout, entry({ progress: 0.5 }, { progress: 1.5 }), true), PLACEMENT.round);
});

test("placement measures against `early` (those who withdrew before playing out) when there is one", () => {
  close(placementPoints(knockout, entry({ progress: 1 }, { progress: 2 }, { progress: 1.5 }), true), 0.5 * PLACEMENT.round);
});

test("stonkFiles: a played event scores by placement from NEW_SCORING_FROM, match by match before it", () => {
  const event = (portalenId, played) => ({
    cup2000Id: portalenId + 1000,
    portalenId,
    startDate: portalenId === 1 ? "2026-12-26" : "2027-01-02",
    endDate: portalenId === 1 ? "2026-12-27" : "2027-01-03",
    events: [{ pool: "men", groups: [], singleGroup: false, played, entries: [{ players: [{ id: 7 }], actual: { progress: 0.5 }, early: null, result: { progress: 3 } }] }],
  });
  const analyses = new Map([1001, 1002, 1003].map((id) => [id, event(id - 1000, id !== 1003)]));
  const files = stonkFiles({
    byPlayer: new Map([[7, { men: { name: "Ola", club: null, gender: "M", rating: 1500, active: true } }]]),
    matchesOf: () => ({
      men: {
        // newest first, as in data/matches
        all: [
          { day: "2027-01-03", key: "T3 7 vs 9", result: 1, winChance: 0.3 }, // an event not played yet: match by match
          { day: "2027-01-03", key: "L55 7 vs 8", result: 0, winChance: 0.6 }, // a team match
          { day: "2027-01-03", key: "T2 7 vs 9", result: 1, winChance: 0.3, upset: true, sure: true },
          { day: "2027-01-02", key: "T2 7 vs 8", result: 1, winChance: 0.6, sure: true },
          { day: "2026-12-26", key: "T1 7 vs 8", result: 1, winChance: 0.3, upset: true, sure: true },
        ],
      },
    }),
    birthYears: { 7: 1990 },
    tournaments: [...analyses.values()],
    entriesOf: (cup2000Id) => analyses.get(cup2000Id),
    today: "2027-01-08",
  });
  const round = (friday) => files.find((f) => f.path === `elostonk/rounds/${friday}.json`).value.points[7];
  assert.deepEqual(round("2026-12-25"), [70, 1]);
  // Tournament 2: 2.5 rounds over expected (6 each), the deep run 1.5 × 2.5 × 1.5, the upset 10 × 0.2; tournament 3:
  // 10 × 0.7; the team match 10 × −0.6
  const points = 2.5 * PLACEMENT.round + 1.5 * 2.5 * 1.5 + 2 + 7 - 6;
  assert.deepEqual(round("2027-01-01"), [Math.round(points * 10) / 10, 4]);
});

test("players.json lists the weekends' team matches ahead by round (Friday to Sunday), only those that have any", () => {
  const fixture = (time, home) => ({ time, home, away: `${home} B`, division: "1. divisjon" });
  const files = stonkFiles({
    byPlayer: new Map(),
    matchesOf: () => ({}),
    birthYears: {},
    tournaments: [],
    entriesOf: () => null,
    fixtures: [fixture("2027-01-19T18:00", "Past"), fixture("2027-01-21T19:00", "Thursday"), fixture("2027-01-23T10:00", "Saturday"), fixture("2027-01-24T12:00", "Sunday"), fixture("2027-01-26T18:00", "Tuesday"), fixture("2027-02-13T10:00", "Later")],
    today: "2027-01-20", // a Wednesday: the round under way is 2027-01-15's
  });
  const { teamMatches } = files.find((f) => f.path === "elostonk/players.json").value;
  assert.deepEqual(teamMatches, { "2027-01-22": [["1. divisjon", "Saturday", "Saturday B"], ["1. divisjon", "Sunday", "Sunday B"]] });
});

test("players.json says which of the next two rounds have play: a tournament on any of its days, or a team match", () => {
  const scheduled = (coming, fixtures = []) =>
    stonkFiles({ byPlayer: new Map(), matchesOf: () => ({}), birthYears: {}, tournaments: [], entriesOf: () => null, fixtures, coming, today: "2026-12-16" })
      .find((f) => f.path === "elostonk/players.json").value.scheduled;
  // Wednesday 16 December: the round under way is 11 December's, the next two 18 and 25 December's
  assert.deepEqual(scheduled([{ start: "2026-12-27", end: "2026-12-28" }]), { "2026-12-18": false, "2026-12-25": true });
  // A tournament from a Thursday into the weekend is in both rounds; one that ended before isn't in either
  assert.deepEqual(scheduled([{ start: "2026-12-24", end: "2026-12-26" }, { start: "2026-12-12", end: "2026-12-13" }]), { "2026-12-18": true, "2026-12-25": true });
  // A team match on a Tuesday counts for its round
  assert.deepEqual(scheduled([], [{ time: "2026-12-22T18:00", home: "A", away: "B", division: "1. divisjon" }]), { "2026-12-18": true, "2026-12-25": false });
});
