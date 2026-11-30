# The most improved players of each year, men and women, by combined score: the average of their standard
# scores in singles, doubles and mixed doubles, as on /rankings/combined (pipeline/rate.mjs combinedRanking),
# at the end of each year against the end of the year before. Each year's score is against that year's own
# field, so a gain of +1.00 is rising one standard deviation relative to everyone else.
#
# Rebuilt from the weekly histories (pipeline/data/history, after rate.mjs), so it needs a local pipeline run.
# Checked against data/combined.json on 2026-11-29: 1,544 of 1,550 men and all 810 women listed in both, scores
# within 0.01 but one (0.08). Unlike rate.mjs, an inactive discipline's rating has no not playing penalty.
#
# Usage: python3 index.py [check]     writes index.json and index.txt next to this file
#        check: only compares this week's rebuilt scores with data/combined.json
import json, glob, sys, os, statistics
from datetime import date, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, "..", "..", "pipeline")
TOP = 10
POOLS = {"M": ["men", "mensDoubles", "mixedDoubles"], "K": ["women", "womensDoubles", "mixedDoubles"]}
JUNIOR_AGE = 19  # rate.mjs: an inactive rating counts only from adult play

players = {p["id"]: p for p in json.load(open(f"{D}/data/players.json"))}
births = {int(k): v for k, v in json.load(open(f"{D}/data/birth-years.json")).items() if v}
hist = {int(os.path.basename(f)[:-5]): json.load(open(f)) for f in glob.glob(f"{D}/data/history/*.json")}


def at(h, day):
    """A pool's history at the week holding `day`: (rating, ranked then, about when last played), or None"""
    start = date.fromisoformat(h["from"])
    i = (day - start).days // 7
    r = h["ratings"]
    if i < 0 or not r:
        return None
    # After the last recorded week the rating stays the same (rate.mjs seasonTable)
    j = min(i, len(r) - 1)
    rating = r[j]
    if rating is None:
        return None
    while j > 0 and r[j - 1] == r[j]:
        j -= 1
    ranks = h.get("ranks") or []
    return rating, i < len(ranks) and ranks[i] is not None, start + timedelta(days=7 * j)


def club_at(pid, day):
    """The club played for at the end of the week holding `day`: from the discipline played most recently by then
    (each discipline keeps its own club history: [week index, club] from the week they started for it)"""
    best = None
    for h in hist.get(pid, {}).values():
        a = at(h, day)
        if not a:
            continue
        i = (day - date.fromisoformat(h["from"])).days // 7
        club = next((c for w, c in reversed(h.get("clubs") or []) if w <= i), None)
        if club and (best is None or a[2] > best[0]):
            best = (a[2], club.strip())
    return best[1] if best else None


def combined(day):
    """Per gender: player id -> combined score at the end of the week holding `day`"""
    out = {}
    for g, pools in POOLS.items():
        ranked, inactive = [{}, {}, {}], [{}, {}, {}]
        for pid, h in hist.items():
            if players.get(pid, {}).get("gender") != g:
                continue
            for k, pool in enumerate(pools):
                a = at(h[pool], day) if pool in h else None
                if not a:
                    continue
                rating, is_ranked, last = a
                if is_ranked:
                    ranked[k][pid] = rating
                elif births.get(pid) is None or last.year - births[pid] >= JUNIOR_AGE:
                    inactive[k][pid] = rating
        # Listed: ranked in at least two of the three disciplines
        ids = [pid for pid in set().union(*ranked) if sum(pid in m for m in ranked) >= 2]
        scales = []
        for k in range(3):
            vals = [ranked[k][pid] for pid in ids if pid in ranked[k]]
            mean, sd = sum(vals) / len(vals), statistics.pstdev(vals)
            scales.append(lambda x, mean=mean, sd=sd: (x - mean) / sd)
        res = {}
        for pid in ids:
            scores = [scales[k](ranked[k][pid]) for k in range(3) if pid in ranked[k]]
            missing = next((k for k in range(3) if pid not in ranked[k]), None)
            if missing is not None:
                if pid in inactive[missing]:
                    scores.append(scales[missing](inactive[missing][pid]))
                else:
                    # As their weaker one, and at most as anyone at least as good in both other disciplines
                    played = [k for k in range(3) if pid in ranked[k]]
                    fill = min(scores)
                    for other, r in ranked[missing].items():
                        if all(ranked[k].get(other, -1e9) >= ranked[k][pid] for k in played):
                            fill = min(fill, scales[missing](r))
                    scores.append(fill)
            res[pid] = sum(scores) / 3
        out[g] = res
    return out


generated = json.load(open(f"{D}/data/combined.json"))["generatedAt"][:10]
last_day = date.fromisoformat(generated)

if len(sys.argv) > 1 and sys.argv[1] == "check":
    c = json.load(open(f"{D}/data/combined.json"))
    mine = combined(last_day)
    for g in "MK":
        real = {p["id"]: p["score"] for p in c["senior"][g]}
        both = set(real) & set(mine[g])
        diff = sorted(abs(real[i] - mine[g][i]) for i in both)
        print(g, "listed", len(real), "rebuilt", len(mine[g]), "in both", len(both), "median diff", round(diff[len(diff) // 2], 3), "max", round(diff[-1], 3))
    sys.exit()

ends = {y: combined(min(date(y, 12, 31), last_day)) for y in range(2008, last_day.year + 1)}
years = {}
for y in range(2009, last_day.year + 1):
    years[y] = {}
    for g, label in (("M", "men"), ("K", "women")):
        a, b = ends[y - 1][g], ends[y][g]
        gains = sorted(((b[i] - a[i], i) for i in set(a) & set(b)), reverse=True)[:TOP]
        years[y][label] = [
            {"rank": n, "id": i, "name": players[i]["name"], "club": club_at(i, min(date(y, 12, 31), last_day)), "clubNow": players[i]["club"].strip(), "born": births.get(i),
             "ageThatYear": y - births[i] if births.get(i) else None, "from": round(a[i], 2), "to": round(b[i], 2), "gain": round(gain, 2)}
            for n, (gain, i) in enumerate(gains, 1)
        ]

about = {
    "title": "Most improved players by year (combined score)",
    "dataFrom": generated,
    "measure": "Combined score (average standard score in singles, doubles and mixed doubles, as on /rankings/combined) at the end of each year minus at the end of the year before, each against that year's own field. Only players in the combined list both years.",
    "notes": [
        f"{last_day.year} runs to {generated}; 2008 is only the starting point.",
        "Club: the one played for at the end of that year (in the discipline played most recently); clubNow in index.json is today's.",
        "Mostly juniors: they improve fastest. Not published (Instagram) for that reason.",
        "2020 gains are small: Covid stopped most play.",
    ],
}
json.dump({**about, "years": years}, open(os.path.join(HERE, "index.json"), "w"), ensure_ascii=False, indent=1)

lines = [about["title"].upper(), "=" * len(about["title"]), "", f"Data from: {generated} (elodrop pipeline, local run)", "", "How it's measured:", "  " + about["measure"], "  Gain is in standard deviations: +1.00 = rose one standard deviation relative to the field.", "", "Notes:"]
lines += [f"  - {n}" for n in about["notes"]]
lines += ["", "Regenerate: python3 index.py (after a local pipeline run); index.json has the same lists.", ""]
name_w = max(len(p["name"]) for y in years.values() for l in y.values() for p in l)
club_w = max(len(p["club"] or "") for y in years.values() for l in y.values() for p in l)
for y, by in years.items():
    lines += [f"{y}" + (f" (to {generated})" if y == last_day.year else ""), "-" * 4]
    for label, rows in by.items():
        lines.append(f"  {label.capitalize()}")
        lines.append(f"    {'#':<2} {'Name':<{name_w}}  {'Club':<{club_w}}  {'Born':<4}  {'Age':>3}  {'From':>6}  {'To':>6}  {'Gain':>6}")
        for p in rows:
            age = "" if p["ageThatYear"] is None else p["ageThatYear"]
            lines.append(f"    {p['rank']:<2} {p['name']:<{name_w}}  {(p['club'] or '').strip():<{club_w}}  {p['born'] or '':<4}  {age:>3}  {p['from']:>+6.2f}  {p['to']:>+6.2f}  {p['gain']:>+6.2f}")
        lines.append("")
open(os.path.join(HERE, "index.txt"), "w").write("\n".join(lines))
print(f"Wrote index.json and index.txt ({len(years)} years)")
