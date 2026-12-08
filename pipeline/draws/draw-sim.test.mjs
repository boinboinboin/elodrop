// The draw simulation's newcomer spread (draw-sim.mjs; pipeline/README.md, "Tournament draws": Ratings).
// Run with `node --test pipeline/` (or `pnpm pipeline:test`).
import assert from "node:assert/strict";
import { test } from "node:test";
import { expectedScore } from "../rating/rules.mjs";
import { NEWCOMER, entrySpread, simulate, spreadChance, winsSpread } from "./draw-sim.mjs";

// Four entries in one group, everyone against everyone, and a final between the group's top two
const event = {
  slots: 4,
  groups: [{ name: "Pulje 1", number: 1, slots: [0, 1, 2, 3], matches: [] }],
  stages: [],
};
const ratings = [1400, 1250, 1100, 950];
const oneMatch = { slots: 2, groups: [{ name: "A", number: 1, slots: [0, 1], matches: [[0, 1, 1]] }], stages: [] };

test("an event without newcomers gives the same results with spreads given as without", () => {
  const without = simulate(event, ratings, { pool: "men", runs: 5000 });
  assert.deepEqual(simulate(event, ratings, { pool: "men", runs: 5000, spreads: [0, 0, 0, 0] }), without);
  assert.deepEqual(simulate(event, ratings, { pool: "men", runs: 5000, redraw: true, spreads: [0, 0, 0, 0] }), simulate(event, ratings, { pool: "men", runs: 5000, redraw: true }));
});

test("the same draw gives the same results every time, newcomers included", () => {
  const spreads = [0, 330, 0, 225];
  assert.deepEqual(simulate(event, ratings, { pool: "men", runs: 5000, spreads }), simulate(event, ratings, { pool: "men", runs: 5000, spreads }));
});

test("a newcomer's spread makes them less sure either way", () => {
  const plain = simulate(event, ratings, { pool: "men", runs: 20000 });
  const strongNewcomer = simulate(event, ratings, { pool: "men", runs: 20000, spreads: [330, 0, 0, 0] });
  const weakNewcomer = simulate(event, ratings, { pool: "men", runs: 20000, spreads: [0, 0, 0, 330] });
  assert.ok(strongNewcomer[0].win < plain[0].win, "the favourite, a newcomer, wins less often");
  assert.ok(weakNewcomer[3].win > plain[3].win, "the outsider, a newcomer, wins more often");
});

test("a simulated match agrees with spreadChance", () => {
  for (const [ra, sa] of [[1200, 330], [900, 330], [1000, 450]]) {
    const [a] = simulate(oneMatch, [ra, 1000], { pool: "men", runs: 100000, spreads: [sa, 0] });
    assert.ok(Math.abs(a.win - spreadChance(ra, 1000, "men", sa, 0)) < 0.01, `${ra} ± ${sa}: ${a.win} against ${spreadChance(ra, 1000, "men", sa, 0)}`);
  }
});

test("spreadChance: the expected score without a spread, symmetric, and nearer even with one", () => {
  assert.equal(spreadChance(1200, 1000, "men"), expectedScore(1200, 1000, "men"));
  assert.equal(spreadChance(1200, 1000, "mixedDoubles"), expectedScore(1200, 1000, "mixedDoubles"));
  const a = spreadChance(1200, 1000, "men", 330, 0);
  assert.ok(Math.abs(a + spreadChance(1000, 1200, "men", 0, 330) - 1) < 1e-9);
  assert.ok(a > 0.5 && a < expectedScore(1200, 1000, "men"));
  assert.ok(Math.abs(spreadChance(1000, 1000, "men", 330, 225) - 0.5) < 1e-9);
});

test("a pair's spread: its players' together, as it plays at their average", () => {
  assert.equal(entrySpread([{ rating: 1000 }]), 0);
  assert.equal(entrySpread([{ spread: 330 }]), 330);
  assert.equal(entrySpread([{ spread: 330 }, { rating: 1000 }]), 165);
  assert.ok(Math.abs(entrySpread([{ spread: 330 }, { spread: 330 }]) - 330 / Math.SQRT2) < 1e-9);
});

test("the newcomer settings are whole numbers and spreads positive", () => {
  assert.deepEqual(Object.keys(NEWCOMER).sort(), ["foreign", "junior", "singles", "start"]);
  for (const { shift, spread } of Object.values(NEWCOMER)) {
    assert.ok(Number.isInteger(shift) && Number.isInteger(spread) && spread > 0);
  }
});

test("winsSpread: as separate matches without a spread, as spreadChance's on average and wider with one", () => {
  const opponents = [1000, 1100, 900];
  const plain = winsSpread(1050, 0, opponents, "men");
  const ps = opponents.map((rb) => expectedScore(1050, rb, "men"));
  assert.ok(Math.abs(plain.mean - ps.reduce((a, b) => a + b, 0)) < 1e-9);
  assert.ok(Math.abs(plain.variance - ps.reduce((a, q) => a + q * (1 - q), 0)) < 1e-9);
  const spread = winsSpread(1050, 330, opponents, "men");
  const cs = opponents.map((rb) => spreadChance(1050, rb, "men", 330, 0));
  assert.ok(Math.abs(spread.mean - cs.reduce((a, b) => a + b, 0)) < 1e-9);
  assert.ok(spread.variance > cs.reduce((a, c) => a + c * (1 - c), 0), "a newcomer's matches go together");
});
