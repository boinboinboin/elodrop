# Norwegian Badminton Elo

Elo ratings for Norwegian badminton players in singles and doubles, calculated from match results on [badmintonportalen.no](https://badmintonportalen.no) (and, for 2007 to 2014, [Profixio](#profixio-tournaments-20072014)). This is the specification of the ratings (`rules.mjs`, `rate.mjs`) and of everything built on them. How the current rules were chosen is in [BENCHMARK.md](BENCHMARK.md).

- [Match data](#match-data)
- [Rating formula](#rating-formula)
- [Start rating](#start-rating)
- [Adjustments](#adjustments)
- [Doubles](#doubles)
- [Not playing penalty](#not-playing-penalty)
- [Rating uncertainty](#rating-uncertainty)
- [On the site](#on-the-site)
- [Tournament draws: draw luck and how it turned out](#tournament-draws-draw-luck-and-how-it-turned-out)
- [Eliteserien](#eliteserien)
- [How the rules were tested](#how-the-rules-were-tested)

## Files

Run every script from this folder (`node rating/rate.mjs`), as the nightly workflow does. What they read and write is under it: `data/` (fetched and generated) and `export/` (the site's files), whichever folder the script is in (`paths.mjs`).

| Folder | What's in it |
|---|---|
| `fetch/` | Fetching from badmintonportalen (`portalen.mjs`, `fetch-*.mjs`) and Cup2000's list of tournaments (`fetch-tournament.mjs`, `list-organisers.mjs`) |
| `rating/` | The ratings: the rules (`rules.mjs`), the rating run (`rate.mjs`), players' names and merged ids (`names.mjs`, `same-players.mjs`), the official ranking lists (`ranking-lists.mjs`), the rating classes (`class-cutoffs.mjs`) and what a rebuild depends on (`fingerprint.mjs`) |
| `draws/` | Tournament draws: draw luck and predictions (`upcoming.mjs`, `draw-sim.mjs`) and the matches of tournaments being played (`cup2000-results.mjs`) |
| `eliteserien/` | Eliteserien: team strengths, forecast, seasons in review, the 10-match test; `rosters/` has each season's squads |
| `site/` | What the site shows and how it's refreshed: the export (`export.mjs`), badges (`achievements.mjs`), EloStonk (`elostonk.mjs`), team matches, the gender gap, `refresh-site.mjs` and `sanity-revisions.mjs` |
| `profixio/` | The Profixio tournaments of 2007–2014 (`fetch-profixio.mjs`, `profixio-players.mjs`) |
| `tools/` | Run by hand or by their own workflow: the benchmark, comparing with the official ranking, finding duplicate players, the traffic watch |
| `inputs/` | The lists kept by hand: `corrections.txt`, `identities.txt`, `same-players.txt`, `player-clubs.txt`, `organisers.txt`, `profixio-identities.txt`, `profixio-unlisted.txt` |

## Match data

- **Sources:**
  - Team matches (league play) from September 2013 onwards.
  - Tournament matches from September 2014 onwards. Tournaments in the 2013/2014 season have no results registered.
  - Tournaments of 2007 to summer 2014 kept on Profixio, about 91,500 matches: see [Profixio tournaments](#profixio-tournaments-20072014).
  - Tournaments being played: badmintonportalen gets a tournament's results only after it has ended, so until then the matches played so far are taken from its draw on Cup2000 (scores and winners), and rated the night after they're played. The players are identified by name, from the tournament's entry lists and the player register (and `identities.txt`, see [Players](#tournament-draws-draw-luck-and-how-it-turned-out)); a match with a player not identified waits for the final results. Once the tournament's results are on badmintonportalen, they replace the draw's.
  - Late results: a tournament's results can come days or weeks after it ended, for some events only (Bygdø Høsttreff 2026's singles came 10 days after its doubles). An event (class and discipline) badmintonportalen's results have no matches in is still rated from the draw, once it has results there. A finished tournament with events still without results is asked about again on both, every night for 30 days after it ended and then once a week (the weekly runs) for the rest of the season (see [Finding tournaments](#tournament-draws-draw-luck-and-how-it-turned-out)).
- **Disciplines:** men's singles, women's singles, men's doubles, women's doubles and mixed doubles, rated as five separate pools. A player has a separate rating in each discipline they play.
- **Pool by event:** the event decides the pool, not the player. A woman playing men's singles is rated in the men's pool for that match.
- **Excluded:** [walkovers](#walkovers), unplayed matches, tournaments without results and matches removed in [corrections](#corrections).

> [!NOTE]
> The 2013/2014 and 2014/2015 seasons are a warm-up. 2013/2014 only has team matches (senior, U15 and U13 leagues), and most players get their first rated match in 2014/2015 when tournament data starts, so ratings need until about the end of 2014/2015 to settle. The Profixio tournaments before it (2007–2014) give many players a longer history and help the singles ratings settle (see [BENCHMARK.md](BENCHMARK.md#profixio-tournaments-20102014), measured with those of 2010–2014 only, which covered a few regions); the warm-up stays as it is until it's measured with all of them.

### Walkovers

Walkovers are not rated. A 21-0, 21-0 result is treated as a walkover entered as a score; from the 2026/2027 season, when sets go to 15, so is 15-0, 15-0.

### Corrections

Results that are wrong on badmintonportalen can be corrected by hand in `pipeline/inputs/corrections.txt`, which `rate.mjs` applies on every run, so corrections survive refetching the data. One match per line, identified by its match key (shown under each match on the player pages):

```
T7143 47570 vs 24320  walkover  # Mossetreffen 2026: 21-1 21-1 is impossible with sets to 15
```

The key is `T<tournament id>` (`TP<id>` for [Profixio's](#profixio-tournaments-20072014)) or `L<league tie id>` followed by the player ids of each side (`id+id` in doubles; negative for Profixio's players without a page, and a [merged player's](#one-person-with-several-ids) other ids are read as the id kept). When the same sides meet more than once in a tournament (in a group and again in a knockout round), the later meetings are numbered in playing order: `T588.2 26596 vs 24788`. A correction is `walkover`, `remove`, `score <sets>` (the winner follows from the score) or `winner <1|2>`; `score` and `winner` follow the side order written in the line. Lines that match no match are reported when rating. A `score` line with the score as recorded changes nothing; it marks the score as checked, so the match is no longer listed for review. A league match's correction shows on its team match page too (`team-matches.mjs`, with `correctedTieGames`): `remove` shows it as not played (with its chance from the ratings, unrated, as other matches not played whose sides are known), and the tie's score follows, so a match that never happened no longer counts for the side it was given to (OSI–Klemetsrud 2026-03-22, 2-8 on badmintonportalen, is 1-8 without its 1st women's doubles, entered as 21-19 21-19 but never played). The official standings stay as badmintonportalen has them.

Each run also writes `data/suspicious-scores.txt`, the scores worth checking, newest first, as lines ready to copy into `corrections.txt`:

- **Impossible for the season's set format.** Sets are won by 2 points up to a cap: to 21 (cap 30) until 2025/2026, to 15 (cap 21) from 2026/2027, and to 11 (cap 15) or 15 in some junior classes. A 21-1 set in 2026/2027, or 22-21, can't happen. Tournaments where more than a fifth of the scores break these formats evidently played their own (Sandefjord SaBK Open and Vestre Aker Fjærfest 2015) and are left out.
- **Extreme blowouts**, where the loser scored at most 1 point per set. Most are real mismatches in junior and beginner classes, but some are no-shows entered as a score.

For impossible scores the list suggests the most likely intended score, assuming one typo per wrong set: the valid score in the match's own set format, with the same set winner, that is one typo away (a digit changed, added, removed or two digits swapped), preferring the smallest change in points and then keeping the winner's score. 18-15 becomes 18-16 and 12-25 with sets to 15 becomes 12-15. Scores without a single clear fix, which are mostly matches cut short (14-11, 21-14), are marked "no clear fix". A suggestion never changes who won a set, so it never changes who won the match.

Nothing is changed until a line is in `corrections.txt`. The 575 scores listed in October 2026 were all added there, with the suggested fixes applied (314) and the rest kept as recorded, for review.

### Profixio tournaments (2007–2014)

Before badmintonportalen had tournament results, most Norwegian tournaments were run on [Profixio](https://www.profixio.com/app/tournaments). Its 495 Norwegian badminton tournaments from its first, in the autumn of 2007, to the summer of 2014 were fetched once (`fetch-profixio.mjs`, by hand; the association has moved on, so they never change), and 479 of them have results: 91,528 matches. The others show no results (Midtsommernatt 2010 lists 163 matches but none of its pages show them).

- **Fetching.** The list of tournaments loads 12 at a time as it's scrolled (Livewire); one call with a larger `limit` gives them all, but only 64 of these. The other 431 are on no list or search, only at their address: `profixio-unlisted.txt` lists them (with the first day and id, checked against the page), without the team series (club against club, without the players: `er_serie` on the page, which the fetch leaves out too), the tournaments without results, and the Swedish ones, tests and copies (named there, so they're not added again). Each tournament's day pages have every match (class, players, set scores, winner and start time), its class pages the group matches under each group's heading, and its entry list each entry's club. An entry has one club, so a pair from two clubs gets one of theirs, often the partner's: a player's club in a tournament is the one their entries give most, a singles entry counting 2, a pair's 1 and a pair's that is the partner's own singles club 0.5 (the earlier entry on a tie). An entry list giving every entry the same club (Fosentreffen 2008: "Vaksdal IL" for all 107) is left out where the match names write the clubs ("Riss", "Klbu"), which are used instead. A match with sets won but no set points (many tournaments of 2012 give only those) was played: it's rated without a score, as a typical margin; a walkover has no sets won. The pages are saved as they are (`data/profixio/raw`, kept locally) and read into `data/profixio/<slug>.json`, in the shape of badmintonportalen's tournaments but with Profixio's names and clubs and no ids; only these files are kept in the raw bucket. `--offline` reads them again from the saved pages.
- **Rounds.** Knockout matches aren't on the class pages and their round isn't given: the final is the last match whose two sides each won a knockout match before it, and each round before it the matches its sides won to get there (`Finale`, `Semifinaler`, `Kvartfinaler`, `1/8`, …); other knockout matches (a play-off for third) are `Sluttspill`. A class whose page is broken on Profixio is one group, in playing order.
- **Classes.** Senior classes are written as the letter ("A" is SEN A); junior classes often without one ("U15", mostly before 2010), next to a beginners' class ("U15 N"), so the age group's main class: read as B (`profixioLevel` in `rules.mjs`; better than as A or at the lowest level, as unknown classes are: [round 10](BENCHMARK.md#round-10-after-the-tournaments-of-20072014)); the veteran classes V1, V3 and V5 are taken to be O35, O45 and O55 (Profixio doesn't say). Reading the senior classes one level lower (A as SEN B), or as unknown classes (the lowest level), predicted worse. Players new in these tournaments start higher (see [Start rating](#start-rating)).
- **Names.** "Wallem, Kristine" is Kristine Wallem; some tournaments write the clubs in the name ("T. Treff/A. Skottun (SaBK)"), many initials for first names (most of those before 2010) and clubs as abbreviations ("Krmø" for Karmøy).
- **By hand.** `pipeline/inputs/profixio-identities.txt` gives clubs written as abbreviations or with typos their badmintonportalen names (`club BBK = Bergen`, `club BMIL = Vestre Aker`, `club BMK = Sverige (BMK Boston)`), matched on the club as Profixio writes it but for case and spaces ("ÅBK" is Ålesund, "ABK" Asker; a club name cut short that only one club starts with, "Kristia", needs no line), and players by their name's hash, as `identities.txt` does: a player id, or `= <hash>` for another Profixio name of the same player ("B. Josgård" is Benny Josgård, one player, without a page if that name has none). It's read only for these tournaments, so a common name given there doesn't claim every later player of that name in Cup2000's draws.
- **Players** are identified on every run of `rate.mjs` (`profixio-players.mjs`), so `profixio-identities.txt`, `identities.txt` and a newer player register apply without fetching again. Everyone known on badmintonportalen (the player register and every name in its tournament and league results; a person with more than one id, [merged](#one-person-with-several-ids), as one) is a candidate, if they could have played: in a junior class not too old by their birth year (U15 is everyone born in the season's start year − 14 or later, a year's slack allowed), nor born less than 5 years before (10 in a senior or veteran class: no one younger plays them, so a child "in" senior A is a parent of the same name, "Sverre Bergland" there being Sverre Bergland sr, not jr). In order: `profixio-identities.txt` and then `identities.txt` (by the name's hash, as for [Cup2000 draws](#tournament-draws-draw-luck-and-how-it-turned-out); only where that player could have played, so a line for the son doesn't take his father's senior matches); the same name, choosing by gender and then club when several fit; a name with all the words of the other in any order ("Julian Wanvik" for Julian Wanvik Hagen; not initials, so "S. Jørgensen" isn't Solvår S Flåten Jørgensen) from the same club, if only one fits; a typo, one letter off ("Kennet Sanglay" for Kenneth Sanglay) or two in a longer name, its words starting with the same letters, from the same club, if only one fits; initials ("T. Treff") if only one fits, but with a club given only one from that club or one the abbreviation fits ("Ntrø" for Nøtterøy): in the older tournaments the one player left of some initials is often someone else, who stopped before badmintonportalen's results start ("S. Jørgensen" of five clubs); and a name not identified in one tournament but identified as one player only in the others is that player there, if they could have played, with no club or the same club (for initials in a women's event, only a woman: "C. Hem" is Carl Christian Hem in men's events, never in women's).

  **Gender** chooses between players of one name (brothers and sisters of the same initials, "C. Hem", "S. Jørgensen"), per match: a women's event's players are women; in a men's event, the gender of most of the name's singles and same-gender doubles (women play men's events when there are too few of them); in mixed doubles, the pair is a man and a woman, so when both names would be the same gender and one of them has also played the other gender's events (a name two players share), the one less sure of it is the other ("C. Hem" with Fredrik Runsjø is Caroline Elisabeth Hem). Two names that have only played one gender's events stay as they are (girls together in a junior mixed). Profixio's order within a pair varies, so it says nothing. A pair of the same initials twice ("C. Hem / C. Hem", brother and sister in mixed) is two players, not one name written twice ("Siw Årstad/Siw Årstad"); if they're still one player after identifying, the match is left out. A line in `profixio-identities.txt` can give a name in women's (or men's) events alone: in mixed it applies to the pair's woman (or man). Identified players get badmintonportalen's name and club name. About 430 of the names left over are identified by hand in `profixio-identities.txt`, only names identified in no tournament (a line applies to the name everywhere): initials of a surname whose one player of those initials (in the club, or anywhere for a rare surname) played Profixio's tournaments under the full name in the same years; a name without its middle or later surname ("Iris Carrascal" for Iris Carrascal Simonsen), cut short ("Sturla F. Jørgense"), with a middle initial, reversed or with "-Ikke Møtt-" in it; typos in rare surnames and first names spelt otherwise; and one id for a name registered twice on badmintonportalen with the same birth year and club (the one with the latest match). Never a common surname for another (Kristensen for Kristiansen). A name with no club takes the clubs of the tournaments it played, more weakly. Another 600 names point to another name of the same player (`= <hash>`: initials and the same surname in the same club, the same name written otherwise), so they're identified with it, or rated as one player if it isn't. 70% of the matches have every player identified, 86% of the players' appearances.
- **Players not identified** (about 1,700 names, most of them players who stopped before 2013) are rated as one player per name, with a negative id from the name's hash: their results count for everyone they played (leaving their matches out predicts slightly worse, see [BENCHMARK.md](BENCHMARK.md#profixio-tournaments-20102014)), but they have no page and aren't ranked, now or in the [ranking history](#ranking-history), nor counted for [club strength](#club-strength-history) or [rivals](#rivals). In other players' matches and in the [upsets](#biggest-upsets) they are shown by name, without a link (`id: null`). `data/profixio/unidentified.txt` lists them by club, to fill in by hand into `profixio-identities.txt`; `players-report.txt` also lists the loosely identified ones to check.
- **Keys.** Their match keys start with `TP` and Profixio's tournament id (`TP12032 18646 vs 18830`), for [corrections](#corrections).

### One person with several ids

Some players have more than one id on badmintonportalen: registered again, often under another club or with another name (Elena Botcharova Ellingsen played 2013–2022 as one id and in 2022 as "Elena B. Ellingsen" with another; Thong Xuan Nguyen has three). `pipeline/inputs/same-players.txt` (by hand) merges them: one person per line, the id kept first (the one with the latest match, then the most matches; but the one registered with the right gender and birth year when the ids disagree), then the others; and `<id> != <id>` for two ids checked and found to be different people. In November 2026, 377 people were merged (394 ids), 17 of them with three or more (46 of them found matching Profixio's players: the same name, birth year and club; 86 more by a wider search on 29 November, among them women registered again as men, Emilie Haugland Lauvik as "Emile"). The merged player's gender and birth year are the id kept's, or the other ids' when it has none (a player registered again without a birth year). Every match is read with the other ids as the id kept (`same-players.mjs`: in `rate.mjs` and so in the achievements and team matches, which read results through it, and in `corrections.txt`), so the person has one rating, one history and one page. The other ids' player files say which id they were merged into (`{ id, mergedInto }`, `export.mjs`): their pages redirect there for good (308), and the site's player data for them (head to head, the account's followed players) is the merged player's.

`node tools/find-duplicates.mjs` (after `rate.mjs`) lists the candidates in `data/possible-duplicates.txt`, for checking by hand: two ids with rated matches and similar names (the same; one word spelled differently, by one letter in words of up to 4 letters and two in longer ones; one with all the other's words; or the same first and last name), with the same birth year, or a club in common (`data/club-history`) and a birth year missing or one year apart (registered wrong), those that never played at the same time first. Genders aren't compared: the register has players under the wrong one. Pairs merged already or marked different are left out, and a person can show up in several pairs (each of their ids with each other): checked pairs are joined into one line per person. Two ids that played each other, or as partners, or in the same event of a tournament are two people (twins, Melker and Helmer Steen); the same name at the same club with birth years far apart is most often a parent and child. In November 2026 the first run listed 272 pairs, 203 of them never at the same time; the wider run on 29 November 88 more, mostly the same name in Profixio's tournaments and since.

## Rating formula

The ratings follow the [standard Elo rating system](https://en.wikipedia.org/wiki/Elo_rating_system#Theory).

### Expected score

For player $A$ with rating $R_A$ against player $B$ with rating $R_B$, the expected score of $A$ is

$$
E_A = \frac{1}{1 + 10^{(R_B - R_A)/300}}
$$

and $E_A + E_B = 1$. A rating difference of 300 points means the stronger player is expected to win about 91% of the time. (Standard Elo uses 400; the 300 here spreads the ratings a little less.) In doubles the scale is 240, for the [doubles scale](#doubles-scale).

### Rating update

After a match, player $A$'s rating becomes

$$
R_A' = \max\left(400,\ R_A + K_A \, (S_A - E_A)\right)
$$

where $S_A = 1$ for a win, $S_A = \tfrac{1}{2}$ for a draw and $S_A = 0$ for a loss, and 400 is the [minimum rating](#rating-scale-and-minimum-rating) (550 in doubles). Draws happen in some junior and lower senior leagues that play at most two sets: a match ending 1-1 in sets is a draw.

### K-factor

The K-factor scales the base factor $\kappa$ by the adjustments described below:

$$
K_A = \kappa \cdot w_c \cdot w_j \cdot w_m \cdot w_r \cdot m(R_A) \cdot c_t
$$

| Symbol   | Meaning                                                     |
| -------- | ----------------------------------------------------------- |
| $\kappa$ | Base K-factor                                               |
| $w_c$    | [Class level weight](#class-level-weight)                   |
| $w_j$    | [Junior weight](#junior-weight)                             |
| $w_m$    | [Margin of victory weight](#margin-of-victory-weight)       |
| $w_r$    | [Cross-region weight](#cross-region-weight)                 |
| $m(R_A)$ | [Current rating multiplier](#current-rating-multiplier)     |
| $c_t$    | [Covid-19 K-factor adjustment](#covid-19-period-adjustment) |

$m(R_A)$ depends on each player's own rating, so the two players in a match can gain and lose different amounts.

### Parameters

| Parameter (doubles in brackets)            |                       Value |
| ------------------------------------------ | --------------------------: |
| Top level start rating $p_0$               |                        1150 |
| Minimum rating                             |                   400 (550) |
| Expected score scale                       |                   300 (240) |
| Base K-factor $\kappa$                     |               59 (94.4) |
| Class level weights $w_c$                  |            100% down to 17% |
| Junior weight $w_j$                        | ×1.5, at most U19A's weight |
| Margin of victory power                    |                        0.75 |
| Cross-region weight $w_r$                  |                        ×1.5 |
| Foreign players' start                     |      +100 (+160), at most $p_0$ |
| Doubles scale                              |                        ×1.6 |
| Doubles start from singles                 |              ×1.12 (0.7 · 1.6) |
| Doubles pulled towards singles             |  3% per match, first 200 matches |
| Maximum rating deviation                   |                   260 (208) |
| Not playing penalty                        | above 1750: 1 year grace, half-life 2 years |

## Start rating

A player's start rating is set by the level of their first rated match, for juniors and seniors alike: from $p_0 = 1150$ at the top level down to 700 in singles, and down to the minimum of 550 in doubles (see the [class level table](#class-level-weight)). A newcomer in SEN D starts at 925 in singles, the same as one in U15A, since the two levels are treated as equal. In doubles, players who have played singles start from their singles rating instead (see [start rating from singles](#start-rating-from-singles)).

Players from foreign clubs (clubs with no Norwegian region) start 100 points above their class's start rating (160 in doubles), at most at $p_0$: the class they enter says less about them, and they were underrated (they won more than predicted). In doubles, those who have played singles start from it as everyone else.

Players new in a [Profixio tournament](#profixio-tournaments-20072014) (2007–2014) start 300 points above their class's start rating (480 in doubles), at most at $p_0$ (`PROFIXIO_START_BONUS`): those tournaments were regional, and their first class says less about them too. Without it, adding these tournaments predicted slightly worse; with it, singles predict better in every season since (2.8 thousandths overall), and doubles the same ([BENCHMARK.md](BENCHMARK.md#profixio-tournaments-20102014)). It was 200 until [round 10](BENCHMARK.md#round-10-after-the-tournaments-of-20072014), which found 300 better in singles with the tournaments of 2007–2014 (more helps singles further, but doubles less).

Starting every senior at the top level start rating regardless of level was tested and predicted results clearly worse: adult beginners started several hundred points too high, and the extra points ended up with the players who beat them.

After the start, ratings only change through results. Juniors who improve quickly catch up through $m(r)$, which gives players below $p_0$ larger rating changes, and the [junior weight](#junior-weight).

### Rating scale and minimum rating

Only rating differences decide the expected score, so where the scale starts is a choice: the top level start of 1150 puts the top ratings around 2650, in singles and in doubles (with the [doubles scale](#doubles-scale)). Until v1.14.0 it was 1500, with doubles ratings on the half-size scale. On its own, moving the start changes no prediction, since $m(r)$, the class start ratings, the singles seed and the minimum move with it.

No rating goes below a **minimum rating**: 400 in singles (750 below the start) and 550 in doubles (375 below it on the half-size doubles scale, as tuned), at the start or after a match. A player on the minimum loses less than their opponent gains, so unlike the scale this changes ratings: the weakest players' ratings, mostly in doubles, otherwise sink further than their results justify. Of the minimums tested, this one predicted best without costing anything on settled players (see [BENCHMARK.md](BENCHMARK.md#the-floor-on-the-1100-scale)). In October 2026, 35 active singles players and 232 active doubles players are on the minimum.

## Adjustments

### Class level weight

$w_c$ depends on the tournament class or team league the match is played in, and the same levels set a new player's [start rating](#start-rating). With the [junior weight](#junior-weight) $w_j$ on top, juniors and seniors on the same level count differently, so each is listed with the weight its matches count at:

| Classes and leagues                                                                                                                   | $w_c \cdot w_j$ | Start, singles | Start, doubles |
| ------------------------------------------------------------------------------------------------------------------------------------- | --------------: | -------------: | -------------: |
| SEN X, SEN E, SEN A; Eliteserien (incl. qualification); 1. HS and 1. DS in 1st div                                                    |            100% |           1150 |           1150 |
| U19A/X; Junior NM for lag (U19)                                                                                                       |             91% |           1075 |           1000 |
| SEN B, O35–O45; 2. and 3. HS and 2. DS in 1st div                                                                                     |             91% |           1075 |           1000 |
| U17A/X; U17 leagues, Landsfinale U17; U17/U19 singles series                                                                          |             91% |           1000 |            850 |
| SEN C, O50–O55; 2nd div; 1st div qualification                                                                                        |             74% |           1000 |            850 |
| U15A/X; U15 leagues, Landsfinalen U15                                                                                                 |             87% |            925 |            700 |
| SEN D, O60+; 3rd div (incl. combined 2nd/3rd div)                                                                                     |             58% |            925 |            700 |
| U13A/X, U19B, U17B; U13 leagues, Landsfinalen U13; U13/U15 singles series                                                             |             65% |            850 |            550 |
| U11A, U15B, U13B                                                                                                                      |             38% |            775 |            550 |
| 4th div; other senior series (Oslofjordserien, Klubbserie, Trimliga, Pizzaliga, Herreserien, adult beginner series, …)                 |             25% |            775 |            550 |
| Other junior classes (U11B, U9, …); junior beginner series (Nybegynnerserie)                                                          |             25% |            700 |            550 |
| Other (incl. Åpen HC); internal club events                                                                                           |             17% |            700 |            550 |

The class weights $w_c$ are 100, 91, 74, 58, 44, 25 and 17% from the top level down: the original 100/85/60/40/25/10/5% to the power 0.6, which lets the lower classes count more (since v1.14.0; this predicted better overall, at about the same accuracy at the top). Start ratings go down 75 points per level in singles, and twice as far in doubles (1.25 times as far on the half-size scale the doubles model was tuned on, see [doubles scale](#doubles-scale)), not below the [minimum rating](#rating-scale-and-minimum-rating).

League names vary by region and season ("1. divisjon Østlandet", "1. Div Oslofjorden 18/19", "2.div. Sør", …), so they are matched by pattern.

### Junior weight

$w_j = 1.5$ for matches in junior classes and leagues (U9–U19), in every discipline, but no junior class counts more than the top junior level (U19A/X and Junior NM for lag, $w_j = 1$), which counts like SEN B; otherwise $w_j = 1$. So U17A counts 91% like U19A, not 110%. The class weights lower the K-factor in junior classes on purpose, since junior results say less about a player's level on the senior scale. But juniors improve faster than that lets their ratings follow, so their ratings lagged behind their results. The idea comes from table tennis: Germany's TTR system raises the K-factor for young players.

Junior results shouldn't count more than the senior top level: with the junior weight on top, U19A counted 128% until v1.14.0, more than SEN A. Leaving the junior weight out of U19A, and capping the other junior classes at U19A's weight, predicted as well or slightly better (see [BENCHMARK.md](BENCHMARK.md#round-3-junior-class-weights), and round 8).

### Margin of victory weight

$w_m$ depends on how one-sided the match was. With $d$ the point difference divided by the total points played,

$$
w_m = \min\left(3,\ \left(\frac{\max(d,\ 0.02)}{0.2}\right)^{0.75}\right)
$$

A typical margin ($d = 0.2$, e.g. 21-15, 21-13) gives $w_m = 1$. A close match such as 22-20, 21-19 gives about $\tfrac{1}{3}$, and a blowout such as 21-5, 21-3 gives 2.5. Draws use $w_m = 1$.

Adding the margin of victory improved predictions more than any other change tested (about 5% lower log loss on seasons not used for tuning). The power 0.75 (linear until v1.14.0) makes both extremes count a little less, which predicted slightly better in nearly every season and subset tested.

The margin also covers match length: three-set matches almost always have a small point difference, so they already count less. An earlier separate weight for three-set wins (85%) was removed, since it lowered them twice and made predictions slightly worse.

### Cross-region weight

$w_r = 1.5$ when the two players' clubs belong to different regional associations (kretser), otherwise $w_r = 1$. Clubs are mapped to regions using badmintonportalen's club list; clubs that no longer exist use the region of the regional leagues they played in. Foreign players and combined league teams have no region and get $w_r = 1$.

Players in isolated regions mostly meet each other, so their ratings drift away from the rest of the country: before this weight, players from Hålogaland, Finnmark, Innlandet and Midtnorsk Sør scored 0.05–0.08 below their expected score against players from other regions. Counting games between regions more moves more points between regions and reduces that gap. ×2 (used until v1.14.0) reduced it by about a quarter; with the other rules of v1.14.0, ×1.5 predicts better, and higher weights worse.

### Current rating multiplier

Allows lower rated players to advance more rapidly, while stabilizing ratings at the top:

$$
m(r) = 1 + \frac{2}{1 + 2^{(r - p_0)/90}}
$$

where $r$ is the player's current rating and $p_0 = 1150$; in doubles the 90 is 144 (see [doubles scale](#doubles-scale)). $m(r)$ approaches 3 far below $p_0$, equals 2 at $p_0$ and approaches 1 far above $p_0$.

### Covid-19 period adjustment

| Period                  | Not playing penalty | K-factor $c_t$ | Time towards inactive |
| ----------------------- | ------------------- | -------------- | --------------------- |
| 2020-03-18 – 2020-10-10 | None                | $\times 50\%$  | None                  |
| 2020-10-11 – 2021-02-01 | $\times 50\%$       | $\times 50\%$  | $\times 50\%$         |
| 2021-02-02 – 2021-07-24 | $\times 50\%$       | Normal         | $\times 50\%$         |
| 2021-07-25 – 2021-11-15 | $\times 70\%$       | Normal         | Normal                |
| 2021-11-16 – 2022-03-08 | $\times 90\%$       | Normal         | Normal                |
| From 2022-03-09         | Normal              | Normal         | Normal                |

The not playing penalty column is how fast time without playing counts towards the [not playing penalty](#not-playing-penalty). _Time towards inactive_ is how fast time without playing counts towards a player becoming inactive (12 months, see [Rankings](#rankings)). A player who was active when Covid-19 started stays active through the lockdown, until well into 2021. Without it, most players went inactive at once and [club strengths](#club-strength-history) dropped through 2020 and 2021: in June 2021 only 33 clubs had a men's singles strength, against 81 with it.

## Doubles

Each player has their own doubles rating; pairs have no rating of their own. A side plays at the average of its two players' ratings, and the expected score compares the averages:

$$
E_{AB} = \frac{1}{1 + 10^{\left(\frac{R_C + R_D}{2} - \frac{R_A + R_B}{2}\right)/240}}
$$

So a pair whose players are each 240 points better than their opponents wins about 91% of the time, as a singles player 300 points better does. The side's rating change $K \, (S - E_{AB})$ is shared between the partners by their [rating uncertainty](#rating-uncertainty):

$$
R_A' = R_A + K_A \cdot \frac{RD_A^2}{RD_A^2 + RD_B^2} \, (S - E_{AB})
$$

with $K_A$ as above, using the doubles base K-factor $\kappa_d = 1.6 \cdot 59 = 94.4$. Two equally established partners get half each. A newcomer playing with an established partner takes most of the change, since the result says more about the newcomer's unknown level than about the partner's well-known one.

### Doubles scale

The doubles model was tuned on per-player ratings where a side plays at the sum of its players' ratings: the half-size scale. Doubles ratings are 1.6 times that, measured from $p_0$, so that they read like singles ratings: a new top-level player starts at 1150 in both, and the top ratings are around 2650 in both. A side plays at the average of its players' ratings, and everything doubles measures in rating points is 1.6 times its half-size value to match: the expected score's scale ($300 \cdot 1.6 / 2 = 240$ for an average), $\kappa_d = 1.6 \cdot 59$, how far the class start ratings and the minimum are below $p_0$, the singles seed factor ($1.6 \cdot 0.7$), $m(r)$'s width ($1.6 \cdot 90$) and the [rating deviation](#rating-uncertainty). So every expected score and rating change is exactly the same as on the half-size scale, scaled by 1.6; the factor only sets how far doubles ratings spread (`DOUBLES_UNIT` in `rules.mjs`). This was checked on every player and match when the factor changed in v1.14.0 (from 2 to 1.6, putting the top doubles ratings level with the top singles ratings).

Singles and doubles are still separate pools, so a singles rating and a doubles rating can't be compared directly; the scales are only similar in size.

### Start rating from singles

A player who has played singles before their first doubles match starts doubles from their singles rating at that moment, instead of the class start rating:

$$
R_{\text{doubles}} = p_0 + 1.6 \cdot 0.7 \cdot (R_{\text{singles}} - p_0)
$$

A 2050 singles player starts doubles at 2158. The factor 0.7 is on the half-size doubles scale (0.6 until v1.14.0). Mixed doubles uses the singles discipline the player has played most. Players without singles keep the class start rating.

### Doubles pulled towards singles

Singles keeps telling us about a player's doubles level after their first doubles match: with few doubles matches, and the side's change shared with a partner, a doubles rating otherwise follows the player's level slowly. So after each doubles match, a player with fewer than 200 doubles matches who has played singles moves 3% of the way from their doubles rating towards the doubles rating their singles rating gives a newcomer (as above):

$$
R_A'' = R_A' + 0.03 \cdot \left(R_{\text{doubles}}(R_{\text{singles}}) - R_A'\right)
$$

A doubles rating therefore moves partly with the player's singles results. The match list shows the pull below the match's own change ("−13.6 to singles", `pull` in the match log) and the rating after both, so the matches add up to the rating: Adrian Olsen-Loe Pedersen won Båtsfjord Open 2026's mixed doubles with +37 from his five matches, but his singles (955, a doubles level of 932) pulled his 1402 down about 13 after each, and he ended the week on 1372. This was the biggest gain in the benchmark of v1.14.0 (about 28 thousandths of log loss on doubles games, in every season since 2017/18): see [BENCHMARK.md](BENCHMARK.md#rounds-48-the-tuned-rules).

## Not playing penalty

Only top ratings decay (since v1.16.0): after a grace period of 365 days without playing in a discipline, the part of the rating above 1750 (in singles and doubles alike) halves every 2 years:

$$
r(t) = 1750 + (r - 1750) \cdot 2^{-(t - 365)/730}
$$

after $t$ days away, with time during Covid-19 counting slower (see [Covid-19 period adjustment](#covid-19-period-adjustment)). Ratings at or below 1750 never change while the player doesn't play. A 2300 player away for 2 years comes back at 2139, and after 3 years at 2025. Ranking lists also leave out players who haven't played for 12 months (see [Rankings](#rankings)).

Most players come back from a break about as good as they were, or better: juniors keep improving while they don't play, and in their first 5 matches back players aged under 50 score 2 to 6 points of expected score above their rating. So a penalty for everyone predicts worse. Top players are the exception: from about 1850, returning players do somewhat worse than their rating, more so after 2 years or more. Decaying only the part above a high floor predicts as well as no penalty overall (no season better or worse), leans the right way on top players' returns, and keeps a top player who stopped playing from holding a rating they no longer play at, which counts in the [combined rankings](#combined-rankings). The floor was 1850 until round 10 of the benchmark, after the tournaments of 2007–2014 were added: floors from 1650 to 1875 predicted within half a thousandth of each other, and 1750 is in the middle. See [BENCHMARK.md](BENCHMARK.md#round-9-the-not-playing-penalty-again) and [round 10](BENCHMARK.md#round-10-after-the-tournaments-of-20072014).

Until v1.14.0, the part of every rating above $p_0$ decayed after 365 days with a half-life of 3 years; from v1.14.0 to v1.16.0 there was no penalty.

## Rating uncertainty

Every rating comes with a $\pm$ range showing how reliable it is, based on the [Glicko](https://en.wikipedia.org/wiki/Glicko_rating_system) rating deviation $RD$. The range is $\pm 2 \cdot RD$, so the player's true level is within it with about 95% probability. It is in the data (`plusMinus`) but not shown on the site, where the rating gained or lost since last week took its place. In singles it does not change how ratings move; in doubles it decides how a side's rating change is shared between the partners.

New players start at $RD = 260$ ($\pm 520$), in doubles $208$ (see below). Time without playing increases it:

$$
RD' = \min\left(260,\ \sqrt{RD^2 + c^2 t}\right)
$$

where $t$ is the number of days since the last match and $c$ is set so that an $RD$ of 40 grows back to 260 in about 10 years (in doubles, everything 0.8 times as large). Each match then reduces it:

$$
RD' = \left(\frac{1}{RD^2} + q^2 \, g(RD_B)^2 \, E (1 - E)\right)^{-1/2}, \qquad q = \frac{\ln 10}{300}, \qquad g(RD) = \frac{1}{\sqrt{1 + 3 q^2 RD^2 / \pi^2}}
$$

where $E$ is the expected score against opponent $B$, adjusted for $B$'s uncertainty. Matches with an almost certain result (against a much weaker or stronger opponent) say little about a player's level, so they reduce the $RD$ only a little. Top players who mostly play much weaker opponents therefore keep a wider range than players with many close matches.

The growth rate and the use of all matches (without class level weights) were fitted to the data: with these settings, players' actual results match the uncertainty the ranges predict.

In doubles, a player is measured against the opposing side's rating (the average), with $RD_B = \sqrt{RD_C^2 + RD_D^2}/2$ and $q = \ln 10 / 240$. A player's rating moves their side's by half, so a match tells a quarter as much about it: the $q^2$ term is multiplied by $\tfrac{1}{4}$. On the half-size scale, the doubles maximum, and with it the growth rate, is half the singles one ($RD_{max} = 130$, so $1.6 \cdot 130 = 208$ on the [doubles scale](#doubles-scale)). This was checked by splitting each player's games into blocks of 10. For each block, the rating that best explains its results (given the other players' ratings) differs from the player's rating before the block by the measurement noise of 10 games plus the player's true error. That error should match the $RD$:

| Pool                                              | True error / $RD$ |
| ------------------------------------------------- | ----------------: |
| Singles                                           |               1.1 |
| Doubles, half-size $RD_{max} = 260$               |              0.78 |
| Doubles, half-size $RD_{max} = 130$ (used)        |              1.05 |

With the singles maximum, doubles ranges were about 30% too wide.

## On the site

### Rankings

Players are ranked by their exact rating (the site shows it rounded), then by the most matches played, then by name, then by player id, so players on the same rating keep their order from week to week. Ranking lists only include players who have played in the last 12 months, with time during Covid-19 counting slower (see [Covid-19 period adjustment](#covid-19-period-adjustment)). Inactive players keep their rating and history, and reappear in the rankings as soon as they play again. The rankings page can show them too (without a rank) with "Show inactive players": the 500 best of them, with a link to a page with everyone. Each list is its own page (`/rankings` for men's singles, `/rankings/<list>`, `/rankings/<list>/inactive` and `/rankings/<list>/inactive/all`; mixed doubles women at `mixedDoubles-women`), as are the strongest clubs (`/clubs` combined, `/clubs/strongest/<pool>`), so every page can be cached until the next data update.

The club shown for a player is their club registered on badmintonportalen, or the one given for them in `player-clubs.txt` (by player id) where the register's isn't the one to show. Players no longer in the register show the club of their last tournament, or otherwise the club of their last league team. League team names such as "Kristiansand 2" are team numbers, not clubs.

### Since last week

The rankings show how each ranked player and club has moved since last week. Matches are played Friday to Sunday, so "this week" is the newest weekend's week: from Saturday (that night's run has Friday's matches) the current week, Monday to Friday the week that just ended. The comparison is with the end of the week before it (Sunday), so a weekend's changes build up over the weekend and stay until the next one starts: a green ▲ with the places gained, a red ▼ with the places lost, – for no change, and a blue dot with "new" for one who wasn't ranked then. Beside each rating is the rating gained or lost since then (from the weekly rating history; a week without matches keeps the rating it ended on), and beside each club's strength the strength gained or lost. In the combined rankings of players and of clubs, beside the score is the score gained or lost. The score is relative to everyone else's (a standard score), so the field changing (players or clubs moving, starting or stopping) shifts everyone's score a little; that shows in the rank, while the change is last week's ratings (strengths) scored against this week's field (each discipline's mean and standard deviation now), so it comes from the player's or club's own ratings only, as the rating change does. Clicking that column's header (±) sorts the list by the biggest gain since last week, again by the biggest loss, and again back to rank order (the header shows +, − or ±); players and clubs new since last week come last, and the places gained or lost stay shown beside each. Last week's club ranking is made the same way as the current one, from each player's registered club and the ranked players' ratings at the end of last week, so a club only moves through results and players becoming active or inactive, not through the club history (which follows the club played for). In `data/ratings.json`: `previousRank` and `ratingChange` on the ranked players, `previousRank` and `strengthChange` on the clubs (`scoreChange` on the combined ones); `previousRank` and `scoreChange` in `data/combined.json`.

### Men's and women's disciplines rank their own gender

Men's singles and doubles rank only men, and women's singles and doubles only women. Women mostly play men's singles when there are too few entries for women's singles, so a rank among men says little about them, and before this 202 women held men's singles ranks (the best at #114) and 274 held men's doubles ranks, pushing men down. They keep their rating and history there, which predict their matches against men as before, and these matches are what the [gender gap](#men-against-women-the-gender-gap) is fitted on; they just aren't ranked, aren't in the inactive list either, and don't count for club strength. Players of unknown gender are ranked in men's and women's disciplines (in mixed doubles they get no rank, see below). The weekly ranking history follows the same rule.

### Mixed doubles: men and women ranked separately

Mixed doubles is rated as one pool, but men and women are ranked in separate lists. Nearly every mixed pair is one man and one woman (32,297 of the 32,425 pairs where both genders are known), so results show how men compare with other men and women with other women, but not how men's mixed ratings compare with women's: raising every man's rating by the same amount and lowering every woman's would predict every result the same.

Gender comes from badmintonportalen's player register. For players not in it, it is the opposite of most of their mixed doubles partners' genders, or otherwise female if they have played women's singles or doubles. Players whose gender is still unknown get no mixed doubles rank.

### Junior rankings (U19)

`/rankings/junior` (men's singles) and `/rankings/junior/<list>` rank the juniors in each discipline from junior matches only: every match in a junior class (U11 to U19) or a junior league is rated again on its own, with the same rules, starting from nothing, so only results between juniors count. Juniors who also play senior classes keep those results in the main rankings, where their rating comes from every match; mixing the two here would rate a junior's senior matches against opponents who aren't in the junior pool. The list is everyone under 19 in the season by birth year, as badmintonportalen's age groups: in a season starting in year S everyone born in S − 18 or later (2008 or later in 2026/27). Players without a known birth year aren't ranked. Active, gender (men's and women's disciplines rank their own gender, mixed doubles ranks men and women separately) and "since last week" (the junior ratings and ranks from the junior matches up to the end of last week) are as in the main rankings. In `data/junior.json`; exported as `junior/<pool>.json`.

### Combined rankings

`/rankings/combined` (men) and `/rankings/combined/women` rank singles, doubles and mixed doubles together; `/rankings/junior/combined` and `/rankings/junior/combined/women` do the same with the junior rankings. A player's score is the average of their standard score in each of their three disciplines (mixed doubles among their own gender): their rating minus the mean rating of the listed players ranked in that discipline, divided by the standard deviation, as for the clubs' [combined list](#strongest-clubs). The disciplines are separate rating scales with different spreads, so averaging the ratings themselves would let the widest spread count most; standard scores make each count the same. 0 is an average listed player, +1 one standard deviation above.

Everyone ranked in at least two of their three disciplines is listed. In a discipline they aren't ranked in (not played in the last 12 months), their rating there counts: their level when they last played it, less any [not playing penalty](#not-playing-penalty) (Jonas Østhassel's 2106 in singles from January 2025, Aimee Hong's 1551 in singles from November 2024; 190 men and 71 women in October 2026). Only ratings from adult play count (19 or older that year, or birth year unknown): juniors come back far better than their old rating (see [Not playing penalty](#not-playing-penalty)), so Mathias Ji Hong's singles rating from 2019, at 15, would put him far below his level. The junior combined lists therefore never use one.

A discipline they never played as an adult counts as their weaker one, so doubles specialists who don't play singles are ranked (Mathias Ji Hong is #17 among men in October 2026, from #13 in men's doubles and #14 in mixed doubles), but leaving a discipline out never raises a score. It also counts at most as the score in it of anyone at least as good in both their other disciplines, so a specialist never ranks above a player who is as good everywhere they play and plays the third discipline too. Without this, 2,436 such pairs among men and 267 among women were the wrong way round: the same rank is worth a different standard score in each discipline (men's mixed doubles has 977 listed players against about 1,500 in singles and doubles, so its scores are lower at the same rank: 2.32 at #30 against 2.44 in singles), and a weaker one from singles or doubles could come out above a better player's actual mixed doubles score. Most of the specialists it applies to are held down by it, by a little. Requiring all three left out 741 men and 225 women, among them some of the best doubles players; averaging only the disciplines played would let a player gain by not playing their weakest. Players ranked in one discipline only are in that discipline's ranking. "Since last week" compares with the same list made from the ratings and ranks at the end of last week; Matches is the matches in the disciplines counted, together. In `data/combined.json`; exported as `rankings/combined-<men|women>.json` and `junior/combined-<men|women>.json`.

Birth years come from each player's profile on badmintonportalen ("Født 2006"): `node fetch/fetch-birth-years.mjs` fetches the players in the register and the fetched results who don't have one yet, one request each, into `data/birth-years.json` (null where the profile shows none). The first run takes about 45 minutes; the nightly run only fetches new players. The player pages show the birth year.

### Ranking history

At the top of a player's page, one chart shows their national rank at the end of every week since they started, with a line per discipline, and a table of their rank at the end of each season. The weekly rank uses the same rules as the ranking lists: players are ranked by their exact rating at the end of the week (then matches played by then, name and id, as the lists), among players active then (Covid-adjusted), and in mixed doubles among men or among women. The current week is the ranking itself. The chart has a logarithmic scale with #1 at the top, so a climb from #100 to #50 looks as big as one from #20 to #10.

The ranks are in `data/history/<id>.json` (`ranks`, alongside `ratings`). Both run on past the last week played while the player is still active, with the rating it ended on, so a discipline's graph ends when the player goes inactive in it (a rating above 1850 runs on to the current week, as it keeps [decaying](#not-playing-penalty)) and the number of ranked players per week in `data/rank-counts.json`. Each history also has `seasons`, the rating, club, rank and number of ranked players at the end of each season, precomputed by `rate.mjs` for the tables on the player page.

### Peak rating and best rank

Each discipline on a player's page shows their peak rating and, under it, their best rank with the month they first reached it. Both leave out the warm-up seasons, 2013/2014 and 2014/2015 (see [Match data](#match-data)): back then the ratings hadn't settled and far fewer players were ranked (about 450 in men's singles in July 2014, against about 1,440 a year later), so an early rank says little, and about 15% of players' best ranks were in the warm-up. The peak rating is the highest rating after a match from 1 July 2015 (`SETTLED_FROM` in `rules.mjs`), counting the rating a player carried into that season; a player who only played in the warm-up keeps their peak from then. The best rank is the lowest weekly rank (as in [Ranking history](#ranking-history)) in the weeks ending from 1 July 2015, the first week if reached more than once (`peakRank` in `data/history/<id>.json`: `rank` and the week's Monday); players ranked only in the warm-up have none. A player who was already at their best when the warm-up ended shows July 2015.

### Rating classes

Every senior rating has a class, named after the official senior classes: E (elite), A, B, C and D. Officially the class comes from ranking points (E from 500, A from 150, B from 50, C from 20, D from 1), which depend on how much a player plays; here it comes from the rating.

The classes start at the mean rating of the active players (played in the last 12 months) plus 2.5, 1.5 and 0.5 standard deviations (E, A, B) and minus 0.5 (C), rounded to 25; D is everything below. The cut-offs are the same in every discipline, so a rating means the same class everywhere. The mean and standard deviation are over the five disciplines, each counting equally, so mixed doubles (men and women in one list) doesn't count twice. For 2026/2027 (from the ratings of 23 November 2026, worked out again after the tournaments of 2007–2014 and round 10 of the benchmark moved the ratings; mean 971, standard deviation 359):

| Class | Rating from |
| ----- | ----------: |
| E     |        1875 |
| A     |        1500 |
| B     |        1150 |
| C     |         800 |
| D     |  below 800  |

The disciplines' ratings spread alike (mean 957–1002, standard deviation 341–372), and skewed, with a long tail at the top, so the classes come out as a pyramid of about the same shape in each: E 2–3% of the active players, A 6–8%, B 14–18%, C 35–38% and D 35–41%. In men's singles that is 33 players in E, 102 in A, 306 in B, 673 in C and 655 in D. Mixed doubles has a few more in the top classes (52 in E): its field has fewer beginners and its list has both the best men and the best women, while its ratings aren't higher (the same players are rated lower in mixed than in men's or women's doubles).

Tried before:

- **Cut-offs matching the official classes' sizes** (in men's singles the official E ends at #12, A at #63, B at #207, C at #391): 72% of the active players in D, most of them juniors, as on the official list.
- **Cut-offs per discipline**, from each discipline's own mean and standard deviation: the same rating could be E in men's doubles and A in mixed doubles (E from 1750 there and 1850 in mixed), though players play at about the same level in both.
- **Matching the classes players enter** (SEN E/A/B/C/D tournaments): far too wide a top class, as many players play up.

The cut-offs are worked out once a season, at its start, with `node rating/class-cutoffs.mjs` (after `export.mjs`), and copied into `web/utils/classes.ts`. They stay fixed through the season, so a player's class only changes with their own rating, not when others improve. The class is by the rating as shown (rounded), on the player page under each discipline's rating and in the ranking lists and a club's players (divided where each class starts, in rating order), whose lead explains it. Junior rankings have no classes, as their ratings are on their own scale.

### Club history

The rating graph is coloured by the club the player played for at the time: the club of their last tournament, if it was within the last 12 months, otherwise the club of their last league team.

A league match for the club the player is registered with (badmintonportalen's player register, or `player-clubs.txt`) after their last tournament is a move, and counts from then, unless their next tournament is for another club (a loan to the club they joined later). Without it, a player who moved and played league for the new club kept their old tournament club for up to a year: Sofia Louis Macsali, Bergen's in a tournament in February 2026, stayed Bergen through her autumn 2026 Eliteserien matches for Kristiansand. In November 2026 this changed the club history of 170 players (56 now end at their registered club), with 20 more short stints (players who played league for two clubs in a season).

Profixio's clubs (2007–2014) are often wrong, which made players jump to a club they never played for, for one tournament. So an identified player's Profixio club that they have in that one tournament only, and in no league team, is left out when they have another club that is confirmed (in two or more tournaments, Profixio's or badmintonportalen's, or a league team's) (`confirmProfixioClubs` in `rate.mjs`): it doesn't change their club history, and doesn't make the match cross-region. In November 2026 this left 581 short stints at another club (going back to the one before) in 2008–2014, down from 3,638; from 2015 on there are 13–71 a year.

### Women's singles first

On the page of a woman (by gender in badmintonportalen's player register) who has also played men's singles, women's singles is shown first.

### Matches

A player's page has one tab per discipline they have played, with a graph of all their disciplines together above the tabs. The selected tab is in the address (`?discipline=mixedDoubles`), so links from somewhere about one discipline (a ranking list, a club's players in it, a match, an upset, a tournament event, an Eliteserien lineup slot) open the player on it, and a rival on the discipline they met in most; the club page and head to head work the same way. Each tab lists all their matches, showing the last 20 with a button to show all (`data/matches/<id>.json` holds every match, newest first). Each match shows the rating after it and the change it brought, and in doubles the pull towards singles that followed it (see [Doubles pulled towards singles](#doubles-pulled-towards-singles)). Every opponent and partner is shown with their rating before the match and the club they played for at the time (their club history, as on the rating graph); rivals with the club they play for now. A Highlights box, with a tab for each, lists their 5 biggest wins and losses and the 5 matches that raised and lowered their rating most (largest rating change, in any match). Biggest wins are the wins with the lowest win chance before the match ($E_A$); biggest losses are the losses with the highest. Only matches where both players already had 10 rated matches count, since start ratings are too uncertain to make an upset meaningful.

### Rivals

A player's biggest rival is the opponent they have had the closest matches against, in all disciplines together (in doubles both opposing players count as opponents), measured by the average point margin $d$ (as in the [margin of victory weight](#margin-of-victory-weight)) over at least 3 matches. To favour many close matches over a few, the average is pulled towards a typical margin of 0.2 as if there were 10 more matches: $(\sum d + 10 \cdot 0.2) / (n + 10)$. With fewer (2), the biggest rival was usually someone met 3 or 4 times who happened to play very close; with 10, it's a long rivalry, such as Aleksander Jakovlevs and Filip Bøhn (31 matches, 10.7% average margin). The same is worked out in singles alone and in doubles alone (men's, women's and mixed doubles together). The player page shows the closest 3 in one box, once for the player rather than per discipline, with tabs for all disciplines, singles and doubles (a singles or doubles tab only when it has rivals and they differ from all disciplines'), each rival with how many of the meetings were in which discipline.

### Biggest upsets

`rate.mjs` writes each week's (Monday to Sunday) 10 biggest upsets to `data/upsets.json`: the matches won with the lowest chance of winning, from the ratings right before the match. Only matches between settled players count: every player has at least 10 matches (as for biggest wins) and a rating certain to within ±250 in singles or ±288 in doubles (RD before the match at most 125 or 144, about the more certain half of ranked players). Without the RD limit, the list filled up with juniors improving faster than their rating. Walkovers and draws are left out. The rankings page highlights the top 3 of the current week, or of the last week with matches; `/upsets` shows the newest week's top 10, `/upsets/<Monday>` any other week's and `/upsets/<year>` that year's newest week, each with the biggest upset of every week of its year. Each player is shown with their rating before the match, the rating the match gained or cost them, and their club at the time and its logo (when the club has one).

### Achievements

A player's page shows the achievements (badges) they have earned, newest first. `achievements.mjs` works them out from every tournament's results on badmintonportalen (`data/portalen`, with `corrections.txt` applied) and [Profixio](#profixio-tournaments-20072014) (2007–2014, with the players identified as for the ratings; those without a page earn nothing shown), and the weekly upsets, and `export.mjs` adds them to the player's file (`achievements`) and sums them up per badge for the badges page (`achievements.json`). Each badge's title, description and art are set in the site's Sanity Studio (Badges), which links a badge to its rule by its key; a badge without a key is given by hand to the player ids entered on it in the Studio (the creator's badge).

- **Event winners.** An event's winner is the winner of its final ("Finale"). Some events list placement matches under "Finale" as well (the group runners-up playing each other): the final is then the one whose two sides each won their match before it (or, coming from the groups, won their group); if a B play-off's final passes that too, the one whose sides won the most matches in the event. An event that is one group is won by the top of its standings: most wins; two level on wins by their match; three or more by set difference, then point difference. Events with several groups and no knockout, or without a decided final, have no winner. Checked against the 366 played events with a Cup2000 draw (where the winner is known): all agree. In November 2026, 19,629 of 20,111 events have a winner.
- **`triple`: Oooh baby a triple!** Won a singles, a doubles and a mixed doubles event at the same tournament, in any classes. Once per tournament.
- **`nationalChampion`: National Champion {year}.** Won an event in a senior class (SEN) of the senior national championships (NM): tournaments with "NM" or "Norgesmesterskap" in their title ("NM2009" too), but not the junior ("NM Jr"), U23, veteran or team championships (`NM_SENIOR_EXTRA` and `NM_SENIOR_EXCLUDE` add or leave out a tournament by id). The year is the year it started. One award per event won. NM 2014 and the NM planned for March 2020 have no results on badmintonportalen; 2009–2014 come from Profixio (NM 2014 too), and the senior NM of 2008 isn't on Profixio.
- **`threeSetWarrior`: Three-set warrior.** Won an event (a tournament class) with every match played in three sets, at least 3 of them. Walkovers (given, or entered as 21-0 21-0) aren't played, so they count neither way. Once per event won. In November 2026, 205 players have earned it, 215 times in 133 events (10 of them twice), half of them in men's doubles; it replaced the milestone "Three-set thriller" (matches won in three sets).
- **`upsetOfTheWeek`: Breaking the barrier.** Won the week's biggest upset (the first of the week in [Biggest upsets](#biggest-upsets)); both players in doubles.
- **`teamMatchHero`: Team match hero.** Won your own match as an upset (a decisive match won by the side with less than an even chance, as in [Team matches](#team-matches)) for a team that won the team match as an upset (under a 30% chance), in senior Eliteserien, 1. or 2. divisjon, their qualifications included (`leagueLevel` tiers 0–2 in `rules.mjs`), from 2015/16: the seasons before are the ratings' warm-up (see [Match data](#match-data)), and a match upset is only one between settled players already. Once per team match. There is no badge for seasons played: the results only go back to 2013, which would leave out the players who have played longest.
- **Milestones** (`PLAYER_RULES`), from each player's matches (`data/matches`): a number per player (`value`), dated by the match that last raised it. Their levels are set in the Studio alone: each level of the badge is a threshold, with its own title, description and art if wanted, and the site shows a player's badge at the highest level their number reaches (none below the lowest, or without levels). The achievements page counts each level's players from how many players have each number (`values` in `achievements.json`) and lists the highest numbers (`top`). In November 2026 the levels are:
  - **`winStreak`: On fire.** The longest run of wins in one discipline, ever: 20, or 30. A loss or a draw ends it (walkovers aren't rated). The award has the streak's discipline and first and last day, which the page shows ("Women's doubles · 11 Mar 2016 – 6 Oct 2017 · 40 wins in a row"); it is dated by its last match.
  - **`ironPlayer`: Iron player.** Rated matches played, all disciplines together: 500, or 1,000.
- **On the site.** A player's badges are a row of small badges under their name, which open a box with them all. A badge earned more than once is one badge with how many times and where; the national championships are one badge with the years won ("2015–2019, 2021" for `{year}` in its text). `/achievements` (Achievements; Prestasjoner in Norwegian) lists every badge (but those switched off there in the Studio: "Show on the achievements page"), the rarest first, with how many players have earned it, the share of all players with a rating, a milestone's players per level, and the 5 latest to earn it (one award each), from `achievements.json`.
- `node site/achievements.mjs` lists the senior NMs found, with their winners, and counts the awards per badge. A new rule is a function in `RULES` (or `PLAYER_RULES` for a milestone), its key in the Studio's list (`BADGE_RULES`, and `MILESTONES` for a milestone, in `web/sanity/schemas/badge.ts`) and the badge in the Studio.

### Team matches

`team-matches.mjs` (after `rate.mjs`) writes every league team match (tie), in every division and age group, to `data/team-matches/`: `<matchId>.json` for each team match, `weeks/<Monday>.json` for each week's team matches (Eliteserien first, then senior divisions by level, then juniors) and `index.json` with the seasons and each season's weeks (the days played and the number of team matches): all of them (`weeks`), and the weeks with senior and with junior team matches apart (`seniorWeeks`, `juniorWeeks`, each with their own days and number). Junior team matches are the U13 to U19 age groups (junior leagues, as in the [class level weight](#class-level-weight)); the few Åpen club events count as senior. `rate.mjs` records each league match's win chance, the players' ratings before it and its rating changes in `data/league-games.json` for it. It also records a chance for the league matches it doesn't rate: a match not played (a walkover, no result) whose sides are both known, and a tie's golden set (under `golden`, after the tie's matches). These get the players' ratings at that point (with the not playing penalty up to the day) and the chance from them, marked `preview`, without changing any rating. A golden set is one set, so its chance is a set's: the chance p with p²(3 − 2p) equal to the match chance (best of three, independent sets; `setChance` in `rules.mjs`), so a 70% match chance is a 64% set chance. There's no chance when a player has no rating in that discipline yet. A team match's matches are marked `rated`; the ones not played show their chance but count as before. Teams aren't known beyond Eliteserien, so a team's strength is the lineup it actually played:

- **The team match's win chance** combines its matches' win chances, as independent matches, into the chances of winning, drawing and losing it (as for [Eliteserien's lineups played](#earlier-seasons-in-review)). Walkovers count as won by the side given them, and matches not rated (no score, a side not identified) for neither side. When a draw was settled by a golden set, the draw's chance goes to each side by the golden set's chance (when a player in it has no rating yet, the set chance of that discipline's first rated match).
- **A team match upset** is one won by the team with less than a 30% chance of winning it with the lineups played: the rated matches with their win chances, walkovers as certain wins for the side given them, and a draw settled by a golden set with the set's chance. The rule is one function (`playedTie` in `eliteserien.mjs`), used by Eliteserien's results and seasons in review too, so a tie is an upset in all of them or in none.
- **A match upset** follows the rules for [biggest upsets](#biggest-upsets): a decisive match between settled players won by the side with less than an even chance.

**Divisions.** Each season's team matches are also written by division (or series: a division is its age group, region and name), `divisions/<season>/<slug>.json`, with its groups (the regular season, the playoffs) and each group's team matches in order. The slug is the division's name ("1-divisjon"), with the region and then the age group added when two divisions in a season share a name; each team match's summary has its division's slug, and `index.json` lists each season's divisions (Eliteserien first, then senior divisions by level, then juniors) with their numbers of groups, teams and team matches.

**Power ranking.** Each group in a division has a power ranking: its teams ranked by the players who played for them that season, in any of the team's groups, at their ratings at the end of the week of the group's last team match (from the weekly rating histories; today's rating for a player whose history doesn't reach that week). Missing ratings are handled as for [Eliteserien](#eliteserien): a missing doubles or mixed rating comes from the singles rating, and anything else counts at the lowest rating among ranked players. Each team fields its best lineup in the group's format (the disciplines of most of its team matches). Matches are filled one at a time with the player or pair that has the best chance against the group's average opponent there (the average of the best players over the group's teams, as Eliteserien's references), each player in at most 2 matches and one per discipline. This greedy pick replaces the Eliteserien search over every lineup because formats differ between groups, and the official ranking points that set the order of matches aren't known below Eliteserien. The teams then meet lineup against lineup, match by match, with a match a side can't field counting as a walkover. A team's power is its expected matches won per team match against the group's other teams. Next to it is what actually happened: the matches each team won per team match in the group, from the official scores.

**Standings.** Each group in a division also has its official standings (`standings`), as badmintonportalen has them (`fetch-league.mjs`, with the group's ties; `--standings` adds them to groups saved before they were fetched, one request per group, and does nothing once every group has them): each team's place, team matches played, won, drawn and lost, matches, sets and points won and lost, and table points. The table points are the official ones, not worked out from the results: they differ by division (Eliteserien's 4-0, 3-1 and 2-2 per tie; two teams with the same wins, draws and losses can have different points), and a playoff's are its placement points (Junior NM: 10 for the winner down to 1). A knockout playoff (Eliteserien's) has only the places. badmintonportalen's dashed line under a place (the places going through to the playoffs, or a split into top and bottom groups) is kept (`line`). A group before its first tie has no standings (every place is 0). The division page shows them above the power ranking.

The score is the official one; 78 older team matches have no individual matches. `/team-matches` shows the newest season and `/team-matches/<season>` (`2025-26`) another: its divisions by region (the national ones first) and its newest weekend's team matches. `/team-matches/<season>/<slug>` shows a division: each group's standings, its power ranking and its team matches, round by round. `/team-matches/<Monday>` shows one weekend's team matches, grouped by division and group, each group's heading linking to its division. `/team-matches/match/<matchId>` shows one team match with its matches, each player's rating before it and the rating it gained or cost them. These pages show the senior team matches; the same pages under `/team-matches/junior` (`/team-matches/junior/<season>`, `/team-matches/junior/<Monday>`) show the junior ones, each with its own seasons, weekends and divisions, and a toggle between them goes to the same season or weekend where the other has it (else to its season, or its newest). A weekend or season address with only the other's team matches redirects there. A junior division's and team match's breadcrumbs go through the junior pages.

**Halls.** Each team match has its hall (`venue`: badmintonportalen's free text, "Klæbu idrettshall"; saved in data/league as written, without soft hyphens, and in the export without the courts some have after the name, "Oppsal Arena 3 (6) 1-2" → "Oppsal Arena 3"; null when not given, as in 2013/14) and, when a club other than the home team arranges it (Eliteserien's rounds), that club (`organiser`), both from the group's list of ties (`fetch-league.mjs`; `--venues` adds them to groups saved before they were fetched, one request per group, and does nothing once every group has them). `venues.json` lists every hall, most used first, with the clubs hosting there (the arranging club, else the home team's), for the venues in the site's Sanity (`web/scripts/import-venues.mts`), which give the halls their addresses. A team match page's structured data (schema.org `SportsEvent`) has its hall as the location (the Sanity venue with that name or another spelling of it, else just the name; none when it isn't given, since a team match weekend is played where the teams gather, not at the home team's hall), the arranging club or else the home team's club as organiser, and the two teams.

**Clubs' team matches.** `clubs.json` lists, by club (its name, as the team matches' `homeClub` and `awayClub`; teams of several clubs left out), its next 2 team matches this season, from the groups' schedules (`schedule` in `data/league`, from today on, with the division's page once it has a team match played), and its last 3 results (score, winner, upset). It's for the site's Following card and account page (a member's followed clubs), which read it in the browser straight from the data bucket; no page reads it.

### Strongest clubs

Clubs are ranked per pool by a weighted average of their best ranked players (singles) or pairs (doubles), the best counting most:

| Pool                           | Counted                                                                    | Weights, best first   |
| ------------------------------ | -------------------------------------------------------------------------- | --------------------- |
| Men's singles, women's singles | best 4 players                                                             | 40% · 30% · 20% · 10% |
| Men's doubles, women's doubles | best 3 pairs: the club's two best players, the next two, the next two      | 50% · 33% · 17%       |
| Mixed doubles                  | best 4 pairs: its best man with its best woman, the second best of each, … | 40% · 30% · 20% · 10% |

A pair counts at the average of its two players' ratings, as in a match. Pairs are formed from the club's ranked players by rating, not from who actually plays together. In mixed doubles each pair has a man and a woman, since men's and women's mixed ratings can't be compared (see above).

Places a club can't fill (a missing player, or a missing partner) count at the lowest rating among ranked players in the pool (in mixed doubles, among men or among women). So every club with at least one ranked player is listed, and smaller clubs rank lower, as they should; adding a real player can never make a club weaker. Counting the best few, rather than all players, keeps big clubs with many beginners from being ranked low, and the falling weights keep one-star clubs from being ranked high.

The combined list ranks clubs by their average standard score in all five disciplines, so only clubs listed in every discipline are included. In each discipline, a club's score is its strength minus the average strength of the listed clubs, divided by the standard deviation of their strengths: 0 is an average listed club, +1 one standard deviation above it. The pools are separate rating scales with different spreads, so averaging the strengths themselves would let the widest spread count for more. Standard scores make each discipline count equally.

### Club strength history

Each club page shows the club's strength per pool at the end of every week since 2013, with its rank among clubs that week. It is the same weighted average of the best ranked players or pairs as above, using the ratings at the time, with the lowest rating among players active that week for places a club can't fill. A player counts for a week if they were active then (played in the 12 months before it, Covid-adjusted as for the rankings), for the club they played for at the time (as in a player's [club history](#club-history)). Weeks where the club had no ranked player leave a gap.

The current week is the club ranking itself, so the graph ends on the strength and rank shown next to it. That ranking uses players' registered clubs, so a player who has just changed clubs (and not yet played for the new one) shows up as a step in the last week. The history is written per club to `data/club-history/<NBF club id>.json`, only for clubs in badmintonportalen's club list, with each discipline's strength, rank and number of clubs at the end of each season precomputed (`seasons`) for the tables. Each discipline also lists the players or pairs counted (`top`), best first, as periods `[week, [[id], [id, id], ...]]` that start whenever they change (weeks counted from the discipline's `from`), with the players' names in `players` (by id); the current week's are the club ranking's. Hovering a week on a discipline's graph shows them, with a pair that has only one player marked "no partner" and the places not filled counted. On the club page each discipline is a tab, as on the player page, below the graphs of all disciplines together.

The club page also shows all five disciplines on one graph, and the combined score over time. The combined history uses the same standard scores as the combined ranking, computed each week among the clubs with a strength in all five disciplines that week, so a club has no combined value in weeks it was too small to be listed in every discipline. Its current week is also the combined ranking itself.

### Club content

What the site shows for a club besides the ratings (short name, full name, region, website, NBF club id and logo) is edited in Sanity (Studio at `/studio`); until Sanity is set up, it comes from `web/content/clubs.json`, the export of the old site, which `pnpm --filter web import-clubs` imports into Sanity. Players are matched to a club by its short name, as in the results.

### Head to head

`/head-to-head?a=<player id>&b=<player id>` compares two players, chosen with name search (every word must be in the name, accents ignored and æ/ø/å read as ae/o/a; names starting with the search first, then ranked players; searched in the browser, see the search bar). It shows their record against each other (all disciplines, from player A's side) and together as partners, both from the complete match logs. For each discipline both are rated in, it shows the current ratings and A's chance of beating B now from the expected score; in doubles the chance is with equally rated partners, so two players 200 apart make pairs 100 apart. Both players' rating histories in that discipline are drawn on one chart. Winning margins, overall and per discipline, come from the scores of their meetings (walkovers left out): matches, sets and points won by each, each player's average point margin in the matches they won and their biggest win, how many went to a deciding set, and the closest match (smallest point difference). Each meeting in the list shows its point margin. Player pages link to it, also from each rival.

### Doubles head to head

`/head-to-head/doubles?a1=&a2=&b1=&b2=` compares two pairs the same way: their record against each other (the same four players, from pair A's side), each pair's record together, winning margins, and pair A's chance of beating pair B now, from the averages of the partners' ratings. Pairs are compared in the discipline their genders put them in: two men's pairs in men's doubles, two women's pairs in women's doubles, two mixed pairs in mixed doubles. The players' head to head likewise compares singles and men's or women's doubles only between players of the same gender, since women mostly play men's singles when there are too few for women's singles; mixed doubles is compared between anyone. An unknown gender rules nothing out.

### Men against women: the gender gap

The disciplines are rated separately, so a woman's rating in women's singles says nothing by itself about how she would do against men, and mixed doubles can't tell either (see [mixed doubles](#mixed-doubles-men-and-women-ranked-separately)). The link is the women who play men's singles and doubles: their results against men can be set against their rating in their own discipline at the time (`gender-gap.mjs` → `data/gender-gap.json`). A woman rated $w$ in women's singles plays like a man rated

$$w + a + b\,(w - p_0)$$

in men's singles, with $a$ and $b$ fitted by maximum likelihood over those matches (the expected score as above; her rating from the end of the week before the match). In doubles, only matches with a male partner count, and her side plays at the average of her mapped women's doubles rating and his men's doubles rating. With the data up to October 2026:

| Format  | Matches | $a$ (at $p_0$) |          $b$ | Gap at $p_0 - 300$ | $p_0 + 300$ | $p_0 + 600$ | Log loss (no gap) |
| ------- | ------: | -------------: | -----------: | -----------------: | ----------: | ----------: | ----------------: |
| Singles |   4,020 |       −186 ± 5 | −0.42 ± 0.01 |                −61 |        −311 |        −436 |     0.557 (0.717) |
| Doubles |   2,118 |      −190 ± 12 | −0.38 ± 0.04 |                −76 |        −304 |        −418 |     0.505 (0.571) |

The gap grows with the level: girls in the lowest junior classes play about level with boys, and the best women play like men rated several hundred points lower. Fitted separately on bands of women's ratings (with the ratings before v1.14.0, shifted to today's scale), the gap followed the line (singles: +18 below 750, −180 at 950–1150, −254 at 1150–1350, −304 at 1350–1550, −472 above 1550), and fitted on settled players only (50+ matches, 2018 on) it was about the same. The fit covers women rated about 540–1650 in singles and 590–1590 in doubles (5th to 95th percentile); beyond that the line is extrapolated.

The head-to-head pages use it "just for fun", where the players or pairs don't meet in a shared discipline: a man and a woman in singles and in doubles (with equally rated partners), and pairs of different kinds (a men's pair against a women's or mixed pair). Everyone is then put on the men's scale: men at their men's singles or doubles rating, women at their mapped women's rating, a pair at the average.

### Search

Every page has a search bar for players (as in the head-to-head search), clubs by short or full name, tournaments with a draw, and Eliteserien's team strengths and each season in review (e.g. "elite 2024"). Every word of the search must match; choosing a result opens its page. The browser searches by itself: `/api/search-index/<language>` (`nb` or `en`, prerendered, refreshed with the data) has every player (`search-index.json`), club, tournament and Eliteserien page, and is loaded once, when a search field is first focused. `search-index.json` also has each player's last match day, which the sitemap gives as the date their page last changed (tournaments: when their draw was last fetched; team matches: the day played). Young players aren't shown to search engines: those who turn 15 or younger this year, by birth year (`export.mjs`, `NOINDEX_AGE`; so no one under 15), have `noindex: true` in their player file, so their page asks search engines to leave it out (`<meta name="robots" content="noindex">`), and a 1 last in their `search-index.json` row, so the sitemap leaves them out. On 1 January the year they turn 16 their file changes, and their page is built again without it. Players without a birth year (64 in November 2026) are shown. Their names still show on other pages (rankings, junior rankings, clubs, tournaments, team matches).

### EloStonk

The site's fantasy game (`elostonk.mjs`, run by `export.mjs`): members pick 5 players and score from how they play each round. Only players who are 18 or older this year (a known birth year), and active in a discipline or rated in all three of their own gender's disciplines (singles, doubles and mixed: a woman's rating in men's singles doesn't count, as in the rankings), can be picked (`MIN_AGE`, in step with the database's `stonk_min_age`); the database also keeps a squad to at most 2 from one club and at least one man and one woman, from the clubs and genders in `players.json`. A round runs Friday to Thursday (Norwegian days) and is known by its Friday. A player's points in a round are how much better than expected they did, over every discipline, by the match's day: each match scores 100 × (result − their chance of winning it), the same chance the rating's expected score uses. That is what moves a rating, but on one scale at every level: the rating change itself is up to 3 times bigger for low ratings ([current rating multiplier](#current-rating-multiplier)), which would make picking low-rated players the whole game. Each night the last 6 rounds are written again (`elostonk/rounds/<Friday>.json`), as late results can still change them; a round is final 3 weeks after it ended. `elostonk/players.json` has the players who can be picked, their ratings, their points in the last 8 rounds and the drawn tournaments they're entered in that aren't over. The game's database imports both every night (README: "EloStonk").

## Tournament draws: draw luck and how it turned out

`node draws/upcoming.mjs` (after `rate.mjs`) works out how lucky each player's draw is in tournaments whose draw is out and, once they are played, how the predictions turned out. `/tournaments` lists them with the season's summary, and `/tournaments/<Cup2000 id>` shows each event.

- **Finding tournaments.** From badmintonportalen's season plan: by default the tournaments whose registration closed in the last 45 days and that aren't over yet (and the ones that ended in the last week); `--season 2026` every tournament of 2026/27 whose registration has closed, played ones too (a finished tournament already fetched after it ended isn't fetched again, unless `--refetch`). **Earlier seasons:** `--season 2025 --from 2026-01-01` fetches only the season's tournaments starting from that day; the Pipeline workflow's `from` input runs it (the season from the day; one season per run, `from` its 1 July for a whole one), as for the 2025/26 tournaments played in 2026 (a year in review). They're analysed like the others and kept in the raw bucket (`upcoming/`), for analysis, but count elsewhere only from a day (`cup2000-results.mjs`): pages on the site from `DRAW_PAGES_FROM` (2026-01-01; every page is a cache write each time it's crawled after a deploy, so thousands of old ones would cost every time), and their matches rated (events without results on badmintonportalen) from `DRAW_MATCHES_FROM` (2026-07-01: badmintonportalen already has the earlier ones, and a class named differently on the two, as Askøy Open 2026's "U11" and "U11 A", would count its matches twice), so a backfill doesn't touch the ratings. A finished season's tournament (ended before this season's 1 July) is analysed once and then kept as it is: `--offline` leaves it out unless it's on an earlier rating scale, or with `--all` (after the parsing or the analysis changes), so earlier seasons don't add to every night's run (its winners' rating change, from the current history, then stays as it was). The season's summary (`evaluation` in `data/upcoming.json`, with its `season`, shown on `/tournaments` and the front page) counts only this season's tournaments, from 1 July. **Late results:** an event of a finished tournament (not cancelled) without results on Cup2000 (not every match decided) nor any match on badmintonportalen is marked `resultsMissing`; such a tournament's draw is fetched again every night for 30 days after it ended (`RECHECK_DAYS` in `cup2000-results.mjs`), then in the weekly `--season` rescan, and `fetch-portalen.mjs` does the same for a saved tournament whose results there lack an event of its draw. A draw fetched again unchanged is kept as it was (its `fetchedAt` too), so the site's pages are refreshed only when results come. The tournament info links to its draw on Cup2000; without the link, the Cup2000 tournament (`data/tournaments.json`, from `list-organisers.mjs`) starting the same day with the organising club's name (before the colon in the title) in its name or organiser is used, if there is exactly one (cancelled, "AVLYST", tournaments are left out). Otherwise: `--portalen <id> --cup2000 <id>`. **Moved draws:** when the link changes to another Cup2000 tournament (its organiser moved the draw there, as Stavanger Open 2026 did from 8307 to 10984), only the draw fetched last is kept: the old one's saved draw and analysis are deleted, so the tournament has one page and its matches are rated once, and its id is kept in `data/upcoming-moved.json` (old id → new; `tournaments/moved.json` on the site), so its old page redirects to the new one. The workflow syncs `data/upcoming` to the raw bucket (instead of copying it), so the deleted files don't come back. One tournament: `--portalen <id>` or `--cup2000 <id>`. `--offline` recalculates from the saved Cup2000 pages and entry lists (`data/upcoming/raw/`) without fetching (finished seasons only with `--all`, e.g. after the parsing changes).
- **Organiser.** Each tournament's file has its organiser (`organiser`, "Haugerud IF-Badminton") from Cup2000's list of tournaments (`data/tournaments.json`; null while it isn't there; a file without it gets it once the list has it, also a played tournament that isn't analysed again). `list-organisers.mjs` builds the list by hand, so each night `upcoming.mjs` (when it fetches) looks up on Cup2000 every tournament with a draw that the list lacks, or has as empty (its id was unused at the last scan), once each. The tournament page's structured data (`SportsEvent`) has the organiser's club (by full name or short name, else the longest short name its first words are) as organiser and the club's first home hall (Sanity; a club can have several) as location. Each night the season's tournaments are added to the site's Sanity Studio with that organiser and hall (`web/scripts/import-tournaments.mts`, after the export; if it fails, or has no token, the run shows a warning and the next night tries again), where they are checked: the Studio lists the ones whose organiser isn't recognised, that have no hall or whose hall has no address. Once a tournament is approved there, its page uses the organiser and hall given in the Studio, and publishing it adds the hall to the organiser's home halls (`web/sanity/actions.ts`).
- **Players.** Cup2000 has names and clubs only, so players are identified from the tournament's entry list on badmintonportalen (`SearchRegistrationsByClass` with the negated class id lists every class) and, for a played tournament, its results there (`data/portalen`), which have their ids: first the same name in the same class and discipline, then anywhere in the tournament, then a rated player of that name (from that club if there are several). A player whose name in the draw isn't the one on badmintonportalen (a new surname, say) is identified by hand in `pipeline/inputs/identities.txt`: a hash of the draw's name (`node draws/cup2000-results.mjs --hash "First Last"`) and the player id, so the repository doesn't name them. It comes before everything else, here and for the matches of tournaments being played.
- **Ratings** are from the end of the week before the tournament (weekly histories), so a played tournament is predicted as it would have been beforehand. Players without a rating in the event's discipline get one as a new player would (doubles from their singles rating, otherwise the class's start rating), marked ≈.
- **Locked at the start.** The draw luck is a prediction, so it stays as it was before the tournament: from the day after it starts (or as soon as its draw has a result), each event keeps the players, their ratings, the seeds, the chances and the draw luck from the last analysis before (`lockedOn` in its data). Later runs only add the results and the luck from withdrawals (below), worked out with those ratings, and check the predictions against what was locked. An event whose entries changed after the start (a late replacement) is analysed again and locked as it is then; a tournament first analysed after it started is locked from then on. `upcoming.mjs --unlock` analyses started tournaments again, e.g. after a fix. When the ratings move to a new scale (`RATING_SCALE` in `rules.mjs`), a locked tournament is analysed again with the ratings of the week before it on the new scale, keeping the day it was locked.
- **Formats.** Each event's draw is read from Cup2000 as it is, not assumed: groups (ranked by wins, ties at random), and knockout stages whose matches take a draw position, "Winner of match N", "Loser of match N" (a play-off for third) or a group place: "Vinner av Pulje 3", "Nr. 2 fra Pulje 1", and "Nr. 2 fra Pulje X", the best runner-up over all groups (by group wins). So it handles pure knockouts, groups with the winners or the top two going through (e.g. Mossetreffen SEN E: the top two to "Sluttspill 1", the third- and fourth-placed to a B play-off, "Sluttspill 2"), the winners plus the best runner-up, and the X classes' placement play-offs. The main knockout is the one the group winners go to; other stages are B play-offs or placement matches. The final is the match the most other matches lead to (the last one listed can be a play-off for third). Who goes through is read from the draw: in Haugerud's A classes only the group winners; the page says which for each event.
- **Cancelled tournaments.** A tournament drawn but not played is listed in `CANCELLED` in `upcoming.mjs` (badmintonportalen id and a reason code, whose text the site has in both languages: `page.cancelledReasons` in `web/messages/*/tournaments.json`), or has "AVLYST" in its name (`cancelled`): it is marked "Not played" on the list and its page, with its draw and luck as published. MAHI Sports Open 2026 (#7093) was cancelled at the last minute, in mourning for the King.
- **Played draws.** Once played, Cup2000 lists the players who came through instead of "Vinner av Pulje 3", and draw positions instead of "Winner of match 12" (and each player's final place). The structure is rebuilt from that: a knockout player who played in a group came through as their group place (their actual rank), and a position that played an earlier match in the stage is that match's winner (or loser). The results (each match's winner, each group's final order) are replayed through the same simulation to give each entry's actual rounds, placement and win. An event counts as played once every match has a winner, except a group match between two entries that both withdrew (each lost a match in the event by walkover): it's never played, needs no result as neither comes through, and gives neither a win (`unplayed` in the replay). In 2026/27 that made 10 of 603 events in finished tournaments count as played, Bygdø Høsttreff 2026's U13 A men's singles among them. A tournament whose results were never entered on Cup2000 can use its results on badmintonportalen (`data/portalen`): who beat whom among the entries, by player ids, with groups ranked by wins, then set and point difference; they count only if they decide the event (MAHI Sports Open 2026 was cancelled). Events with a single entry are left out.
- **The result.** A played event's page shows its winner (or winning pair) in a box of its own: the rating each of them gained or lost in the tournament's week (their rating at the end of the week of the last day minus the one at the end of the week before the first, both from the current rating history, not the ratings locked at the start: a later recalculation of the history, such as Profixio's tournaments added in November 2026, would otherwise count as a change; `winnerRatingChange`), how they won the final (sets and points, or a walkover) and their chance of winning before the tournament. Events with a final (the main knockout's round of one match) and more than two entries also show the final as a scoreboard: the winner and the runner-up with each set's points, or the walkover. The final comes from the Cup2000 draw (`final` in the event's data: the two entries and the score from the winner's side), so events whose results come from badmintonportalen show only the winner. In October 2026, 210 of the 366 played events have a final.
- **Withdrawals.** In a played event, an entry that lost a match by walkover withdrew: from that match on (by match number) it loses every match, earlier matches stand. Two more simulations give the chances with the withdrawals, with the actual draw and with a fair redraw that has the same withdrawals (wherever the withdrawn entry lands). Luck then includes them: the expectation with the actual draw minus the fair one, both with the withdrawals; the page shows the chances once the withdrawn players were out (actual and fair draw) by default, marks luck that withdrawals changed with * (hovering shows the split into draw luck and withdrawals), and compares results with those chances. E.g. Trondheim's SEN X: Kai Roger Stensen withdrew, so William Aaberg Rølvåg, expected 7.6th, was expected 5.7th once he was out (and finished 6th); being in his group was worth +0.6 places of luck. The withdrawn entries are left out of the check of whether luck showed in the results, which uses the draw luck only. A group standings row without a place (a withdrawn player) ranks after the ranked ones, and a group place left empty in the knockout ("Nr. 4 fra Pulje 2" with nobody) is still that place.
- **Simulation.** Each event is played out 20,000 times with each match won by the expected score of the entries' ratings (a pair's rating is the average of its players'), once with the actual draw and once with a fair draw: the same entries drawn again every time by NBF's rules, the seeds placed as the rules say and everyone else at random.
- **Seeding.** The fair draw seeds by the rules, not by our ratings, and whatever the organiser did: a seed placed elsewhere, or a seed left out, counts as luck.
  - **Points.** The seeds are the entries with the most points on the official ranking list valid the Wednesday after the registration deadline (a Tuesday): the first version published from the day after the deadline (`deadline` from the season plan; the lists come out on Wednesdays and Fridays), or, until that's out, the newest. The version is settled the first time the draw is fetched with a draw published, and kept from then on (later lists don't change the seeds; the organiser seeds with the list there is when they make the draw). Draws saved before this (played tournaments) got the version from the deadline alone. Each class uses its age group's lists (SEN, U13–U19, O35–O80); a pair has the sum of its players' points (mixed doubles from the men's and women's mixed lists). Ties go to the higher singles points (a pair's sum), then the higher rating. An entry without points is never seeded, so an event can have fewer seeds than its draw allows, or none.
  - **How many.** 2 below 16 entries, 4 from 16, 8 from 32, 16 from 64, 32 from 128; in group events at most one per group. Group events too are seeded by the number of entries, not one per group: in this season's draws (222 group events) the organisers kept seeds 1 and 2 apart in 203, seeds 3 and 4 in 30 and 29 of the 30 events with 16 entries or more, and seeds 5–8 in all 4 with 32 or more; below 16 entries, seed 3 was apart from seeds 1 and 2 no more often than by chance (35 against 38 of 75).
  - **Where.** Seed 1 at the top of the draw and seed 2 at the bottom; seeds 3 and 4 drawn into the top of the second quarter and the bottom of the third; seeds 5–8 drawn into the eighths without a seed, each at the end away from the seed in the other eighth of its quarter, and 9–16 the same in the sixteenths (in a draw of 32: 1, 32; 9, 24; 8, 16, 17, 25). Byes stay where the actual draw has them, so an entry with a bye fills every part of the draw under it. In group events, the places are the group winners' places in the main knockout: seed 1 goes to the group whose winner starts at its top, and so on (without such a knockout, the groups in order stand for the draw: seed 1 in the first group, seed 2 in the last).
  - **Club separation** is left out: whether it's enforced can't be seen.
  - **Lists.** `node draws/upcoming.mjs` saves the deadline and the list version with the draw (`data/upcoming/raw/<id>.json`, `seeding`) and fetches the lists of the tournament's age groups once per version into `data/ranking/seeding/<version>/<age group>.json` (player id → points per list; `ranking-lists.mjs`). A draw fetched without a deadline (`--cup2000` alone) or a class without a list (U11, "Åpen") is seeded by rating instead, the strongest entries as many as the rules allow; the page says which (`seededBy`).
- **Rounds and luck.** An entry's rounds are how far it is expected to get in the main knockout: one for getting out of the group, one for every knockout round after that (a bye counts), and one for winning. Luck is its rounds with the actual draw minus with a fair draw; luck sums to about zero over an event. Match wins aren't used, since players in bigger groups play more matches. The most rounds possible (`maxRounds`, the winner's) is the same for everyone in an event, and the event page names its rounds (e.g. out of 6: out of the group, the last 16, quarter-finals, semi-finals, final, winning). The page also shows each entry's chances of getting out of the group (reaching the main knockout, not necessarily winning the group) and of winning the event, actual and fair.
- **Single groups and two entries.** In an event that is one group, everyone plays everyone, and with two entries there is one match, so there is no draw luck (`noLuck`): the page shows only each player's chance of winning and their expected match wins.
- **X classes: placement.** An X class is always 8 players or pairs in two groups of four. The top two play cross-over semi-finals (group 1's winner against group 2's runner-up and the other way round) and the final; the third-placed play for 5th and the fourth-placed for 7th. On Cup2000 these are stages titled "1-4 plassen", "5-6 plassen" and "7-8 plassen" (or "Sluttspill 5.plass", a match for 5th), read as the places they decide; when the titles don't say ("Semi-/Finale", "Sluttspill 1, 2, 3"), an X class's main knockout decides 1–4 and its further stages the next two places each. A withdrawn player (an empty side) shares the places left over. Places are given as: the winner gets the first, the final's loser the next, and losers one level earlier share the next two (the losing semi-finalists 3.5 each, as no match for third is played; a "Loser of match" play-off for third would decide them). When every entry ends in such a stage, its luck is measured in places: the expected placement with a fair draw minus with the actual draw (above zero, the draw helps).
- **How it turned out.** For played events: how many favourites (the best chance of winning with the actual draw) won, against the number expected (the sum of their chances), the winners' average predicted chance, and the most surprising winners. Whether luck showed in the results: each entry's result minus its fair-draw expectation, regressed (through zero) on its luck; a slope of 1 means a draw rated a round luckier gave a round more on average. The event table shows each entry's result against its expectation with the actual draw.
- **2026/27 so far** (15 played tournaments, 306 events): the favourite won 166 events, against 177 expected, and the winners had a 42% chance on average beforehand. The draw luck showed in the results with a slope of 0.87 over 1,617 entries (correlation 0.25: luck is real but small next to how the matches go). Foreign players without a rating are given the class's start rating there, so they are underrated, and they win more than predicted (in the ratings themselves they [start higher](#start-rating)).
- **Links from matches.** The match lists and highlights on player pages (and head to head) link a match's tournament to its page when it has one (matched by the badmintonportalen tournament id in the match key), opening the event of that class and discipline (`/tournaments/<id>/sen-x/men`).
- **Pages.** A tournament page has two views: the events (the default: buttons per class and the event's table) and a summary (`/tournaments/<id>/summary`): how the predictions turned out, one box with tabs for the most surprising winners and the luckiest and unluckiest draws, and how it works, explaining only what the tournament's events need (rounds, X-class places, single groups). An event marked `resultsMissing` has a dot on its button and a "Results missing" tag by its heading, the tournament the same tag under its dates and on its row in the list. The list (`/tournaments`) has the tournaments being played (from the first day to the last, as of the data update) apart, above the upcoming ones.
- **Event order.** The event page lists the events by class, seniors first and juniors from the oldest, levels in the order X (grand prix: the 6 highest ranked on badmintonportalen plus 2 wildcards, seniors and juniors alike), E (elite), A, B, C, D, each in the order men's singles, women's singles, men's, women's and mixed doubles.
- **Event table order.** A single group, or an event with just two entries (one match), has no luck and one order: the most likely winner first before it is played (the same as by rating), the final standings after. Otherwise luckiest first, or by group: each group, in number order, under a header with its average rating and its players by rating (players who start in the knockout last; in a played event the places going through are marked: the group winner, the runner-up when the top two go through, and in the X classes all four places); events without groups can be ordered by rating instead; played events also by final standings: the winner first, then by place (X classes) or by how far they got and their group place, ties by rating, numbered with shared places (1, 2, 3, 3, 5, 5, 5, 5, 9, ...: the same round, or the same group place for those out in the groups) (`?order=group`, `?order=rating`, `?order=standings`).
- **Bracket.** An event with a knockout also has a bracket (`/tournaments/<id>/<class>/<pool>/bracket`, beside the table's orders): every knockout stage, the main one first, then the others (a B play-off, the X classes' placing stages) under the places they decide or their Cup2000 title. From large screens the full tree, each round a column and each match halfway between the two it comes from, joined by lines; a draw with byes leaves the bye's half of the tree empty, so the rounds still line up. Below that, round by round in tabs, each round's matches in a list. Each match shows its sides (the players, or where they come from: a group place, the best of a place over the groups, the winner or loser of a match named by its players once they're known, a bye), their seeds, the sets and the winner; before it's played, each side's chance from the ratings (the analysis's, so a locked event's from before the start), and once played an upset mark when the winner had under a 30% chance (as for team matches). A play-off for third comes after the tree. From the Cup2000 draw, rebuilt on every run, so the results come in while the tournament is played (`bracket` in the event's data: per stage its matches from the final down in draw order, each with its `round`, its `sides`, `from`: the match each side comes from, the `winner`, the `sets` from side 1, `walkover` and side 1's `chance`). Events whose results come only from badmintonportalen have no winners in their bracket.
- **Who's drawn.** `tournaments/drawn.json` (`export.mjs`) lists, by player id, every event of a tournament not over yet that the player is drawn in (not one they withdrew from), with their chance of winning it as the event page shows it, and the tournaments' names and days: the same tournaments as EloStonk's upcoming ones. It's for the site's Following card and account page (a member's followed players coming up), which read it in the browser straight from the data bucket; no page reads it.

## Eliteserien

The Eliteserien page (`/eliteserien`) follows the season in the top league: how strong the eight teams are, the table so far and a forecast of the rest. `node eliteserien/eliteserien.mjs`, run after `rate.mjs`, writes `data/eliteserien.json`.

**Teams.** The players on each team are in `pipeline/eliteserien/rosters/eliteserien-2026-27.txt`, from Norges Badmintonforbund's list (<https://www.badminton.no/siteassets/spillere-i-eliteserien-2026-27.pdf>), one per line with their player id: `M|K <id> <name> [| loan <home club>]`. Players on loan from another club play for the team and count for it; they are marked on the page. The ids were matched by name (the list often shortens names: "Amund Huus" is Amund Rikheim Huus) and checked by hand; players without rated matches have `-`. Edit the file when the list changes and run the script again.

**A tie** is 8 matches: 2 men's singles, 2 women's singles, 1 men's doubles, 1 women's doubles and 2 mixed doubles. A player plays at most 2 matches, and at most one in each discipline. The first singles player must have more official ranking points than the second, and the first mixed pair more combined mixed doubles points than the second; on equal points either order is allowed. The points are the current senior ranking lists on badmintonportalen, fetched with `node fetch/fetch-ranking.mjs 2002026` into `data/ranking/2002026.json` (players not on a list have 0 points).

**Ratings.** Each player's current singles, doubles and mixed doubles ratings. A missing doubles or mixed rating is estimated from the singles rating, as for a [new doubles player](#start-rating-from-singles); anything else missing counts at the lowest rating among ranked players.

**Lineup.** Each team is assumed to field the lineup with the most expected match wins against an average Eliteserien opponent in each match: the average of the best players over all eight teams (for the two singles, the 8 best and the next 8; doubles and mixed as pair averages). All lineups allowed by the rules are tried, including who plays mixed with whom and, on equal ranking points, the order.

**Strength.** Teams are compared lineup against lineup, match by match (first men's singles against first men's singles, and so on), with the expected score of the ratings ($E_A$, pair averages in doubles). The matches are taken as independent, which gives the chance of winning a tie (5 or more matches), drawing (4-4) or losing it. A team's strength is its expected number of matches won per tie, averaged over ties against the other seven teams.

**Table points.** The league table counts points per tie: 4-0 for winning 6-2 or better, 3-1 for 5-3 and 2-2 for 4-4 (this reproduces the official 2025/2026 table exactly). The match win chances give the chance of every result from 8-0 to 0-8, and so each team's expected table points per tie. The predicted table ranks teams by their expected table points from the regular season, one tie against each other team (28 at most).

Real lineups vary (injuries, tactics, players' availability), so the chances are for each team at full strength.

**When it runs.** The Eliteserien steps (this, the 10-match test and the seasons in review) run in a full rebuild only when the Eliteserien ties, the Eliteserien scripts and team lists, or the rating model changed (`fingerprint.mjs`, `eliteserien`); otherwise their files are kept from the last run (raw bucket) and the page isn't refreshed. With the nightly runs that's after each day played: Saturday's ties by Sunday morning, Sunday's by Monday.

### This season so far and its forecast

`eliteserien.mjs` also writes the season so far and a forecast of the rest into `data/eliteserien.json` (`eliteserien-forecast.mjs`), from the league data (`data/league`, the Eliteserien groups with their schedules):

- **Teams as they play.** As in the seasons in review: players who play for a team without being on its list are added, and players listed for one team who play for another are moved (`eliteserien-season.mjs`, shared with the review).
- **The table** from the ties played: table points as above; teams level on points are ranked by match difference, then set difference, then rally difference.
- **Rounds** are the schedule's days in runs a week or more apart: Lillerunden, Storrunden and the play-offs (Sluttspill, the play-off groups' days).
- **The forecast** plays the rest of the season 20,000 times (a seeded random generator, so the same data gives the same forecast). Each regular-season tie still to play is drawn from the chance of every result from 8-0 to 0-8 between the teams' best lineups now; simulated ties have no sets, so teams still level after match difference are ranked by their real set and rally differences so far, then by chance. Then the play-offs: 1–4 and 5–8, semi-finals 1 v 4 and 2 v 3 (5 v 8, 6 v 7), a final and a match for 3rd (5th, 7th), each tie won with P(5+ of 8) + P(4-4) × P(golden set), as in the review. Ties already played keep their results. Per team: expected points after the regular season, the chance of each place after it and after the play-offs, of the top 4, the final, the title, 7th (the qualification against 1. divisjon teams) and 8th (relegated).
- **Who may play in the play-offs.** A player who played no match for the team in the regular season (Lillerunden and Storrunden) may not play in the play-offs. While a team has regular-season ties left, all its players count, as any of them may still play; after its last one, its play-off lineup is the best of those who played (filled with players at the lowest rating among ranked players when too few are left). Each player has `played` and a status: eligible, must play (no match yet, ties left) or not eligible.
- **Next up**: the next day's ties (the regular season's, or the play-offs' once their teams are known) with each side's chances and expected score, and what's at stake: of each team's title, top-4, 7th and 8th chances, the one that changes most between winning and losing the tie (from the simulations with each result).
- **Later**: the ties after the next day, from badmintonportalen's schedule, with each side's chances.
- **The play-off picture**: each place's most likely teams, then the real pairings with their chances, then the results.
- **Results** by day, with the chances the forecast gave right before (with the night before's ratings); an upset is marked as on the team match pages (see [Team matches](#team-matches): under a 30% chance with the lineups played), not on the chances the night before.
- **Players of the season**: matches won against the sum of their win chances right before each (match logs), and the 10 biggest upsets: the matches marked upsets on the team match pages (see [Team matches](#team-matches)), smallest chance first.
- **Chances over time.** A snapshot after every tie played (and one before the season): each team's title, top-4, 7th and 8th chances and expected points, and the next ties' chances, in `data/eliteserien-forecast-2026-27.json`. Each run adds the ties played since the last one, one at a time in the order they were played (time, then match id), with the ratings of that night, so a day's ties all have the same lineups; a result registered late, before ties already in, has the snapshots from it on done again. The results' chances before each tie are from the snapshot right before it.
- **Before the season, kept.** While no tie has been played, the whole output is also written to `data/eliteserien-preseason-2026-27.json`; from the first tie on it's left as it is, for comparing later (as the seasons in review). If it's missing then, it's rebuilt from the ratings before the first round. Both files are kept in the raw bucket.

`node eliteserien/eliteserien.mjs --season 2025-26 --until 2026-01-24` runs the forecast on an earlier season (its ties as the schedule; current ratings) as it stood after a day, written to `test-runs/eliteserien-test.json`, to check the rules against what happened.

### What if a tie were 10 matches

`/eliteserien/ten-matches` runs the same model on this season's teams with a tie of 10 matches: a 3rd men's singles and a 2nd men's doubles. `node eliteserien/eliteserien-ten-matches.mjs` (after `rate.mjs`, in every nightly full rebuild) writes `data/eliteserien-ten-matches.json`, with both formats side by side.

- **Rules.** As today: a player plays at most 2 matches and at most one in each discipline; the three singles players play in order of singles ranking points, the first men's doubles pair has more combined men's doubles ranking points than the second, and the first mixed pair more combined mixed doubles points (either order on equal points).
- **Average opponent.** As for 8 matches, with the 3rd men's singles at the average of the 17th to 24th best men's singles ratings and the 2nd men's doubles at the average of the 17th to 32nd best men's doubles ratings.
- **Table points** by the same margins as today: 4-0 for 7-3 or better, 3-1 for 6-4, 2-2 for 5-5. A tie is won with 6 matches.
- **Teams.** 9 men's places need at least 5 men. Haugerud's list has 4, so Advait Mital (Kristiansand) is added to Haugerud for the test (`ADDED` in the script), and the page says so. Both formats use the same players, so the differences are the format's; Advait Mital doesn't make Haugerud's 8-match lineup, so the 8-match numbers equal `/eliteserien`'s.

### Earlier seasons in review

`/eliteserien/<season>` (2021-22 to 2025-26) runs the same model on an earlier season and compares it with what happened. `node eliteserien/eliteserien-review.mjs [season]` (after `rate.mjs`; all seasons without an argument, as in every nightly full rebuild) writes `data/eliteserien-<season>.json`, from the teams in `pipeline/eliteserien-<season>.txt`, the season's ties in the league data and the ranking versions from the day before each round (`node fetch/fetch-ranking.mjs 2002025 --before <round's first day>`). Each season's rounds, list and official standings are set in the script's `SEASONS`.

- **Teams.** The lists were not kept up to date during the season: players who played for a team without being on its list are added from their first match, and players listed for one team but playing for another are counted for the team they played for (2025/26: Mathias Ji Hong, Mina Korssund). For 2024/25 the list's registered changes before the first round are applied (Hege Leirud and Johannes Olafsson added); 5 players played without being on it.
- **Lists.** The 2021/22 and 2022/23 lists are as of 28 January 2022 and 29 November 2022 (after the first round); everyone on them counts from the start of the season. Names on the lists were matched to player ids by hand where they differ from badmintonportalen (e.g. Hege Rikheim = Hege Leirud, Natalie Syvertsen = Natalie Kristensen, Mette Skævesland = Mette Skjævesland Pedersen).
- **Ranking before 2025/26.** badmintonportalen keeps only each season's final ranking before 2025/26, not the versions from during the season. The ranking covers the 12 months before its date, so the order rules use the closest season-end list instead: the previous season's (to July) for Lillerunden, the season's own for Storrunden and the play-offs. It only affects which player may play 1st singles or 1st mixed.
- **Groups.** The regular season is the group that isn't a play-off (named "Grunnspill" or "Pulje 1"); the qualification groups against 1. divisjon teams are left out. Table points (6-2 or more 4-0, 5-3 3-1, 4-4 2-2) reproduce the official regular-season tables of all five seasons.
- **Ratings at the time.** Before each round (Lillerunden, Storrunden, play-offs), players' ratings are their rating at the end of the week before, from the weekly histories, and the lineup rules use the ranking published the day before.
- **Potential** is each tie's expected result with both teams' best lineups at the time. It is compared with the expected result with the lineups actually played (each match's win chance right before it, from the match logs) and with the actual result. Walkovers and matches not played are left out (12 of 288 in 2025/26).
- **Table points.** The predicted regular-season table before the season (expected table points from one tie against each team, with the ratings before the first round) is compared with the actual table, and each team's regular-season points with the points expected from the potential of each tie it played.
- **Ties.** Each tie shows its expected score and the home team's chance of winning twice: with both teams' best lineups (potential) and with the lineups actually played. For the lineups played, walkovers count as won by the side given them, as in the result, and matches not played count for neither side. An upset is a tie won by a team with less than a 30% chance with the lineups played, as on the team match pages (`playedTie`: the matches played only, so a play-off tie's unplayed matches and its expected golden set don't count; a golden set played counts with its own chance): judged on the potential, ties where the favourite simply fielded a weaker team would count as upsets too (2025/26: 4 ties against 2).
- **Play-offs.** In the play-offs (Sluttspill) a tie ends as soon as a team has won 5 matches, and a tie at 4-4 is decided by a golden set: the teams take turns striking out one of the five disciplines (MS, WS, MD, WD, XD), and one set is played in the last one left. In the model the golden set is played in the discipline where the teams' top players or pairs (1st singles, the doubles, 1st mixed) are closest in rating, with that match's win chance, so a play-off tie has no draw: the home team wins with P(5+ of 8) + P(4-4) × P(golden set). Stopping at 5 wins doesn't change who wins, so the odds are still over all 8 matches; with the lineups played, the matches left unplayed count with their listed players' chances from the ratings before the round. The golden set is stored with the tie (`goldenSet` in data/league, from the tie page's "Golden Set" row) but is not rated, being a single set; it decides the tie's winner. Golden sets are played in other divisions' play-offs too (1. and 2. divisjon Midt-Norge, the Pizzaliga), stored the same way; ties saved before golden sets were fetched get theirs with `fetch-league.mjs --golden` (the ties whose games are level but whose score isn't, one request each; `goldenSet: null` when the page has none, so it isn't asked again), which does nothing once every one has it (2025/26: Haugerud–Moss 4-4, Aleksander Jakovlevs beat Shubham 23-21 in MS, so Haugerud took 3rd; 2024/25: the final Bergen–Kristiansand 4-4, Vilde Espeseth beat Katja Botcharova Ellingsen 21-10 in WS, so Kristiansand won). In 2021/22 there was no golden set yet: the final (Kristiansand–Frogner) and the match for 5th (Sandefjord–Moss) ended 4-4 and were left drawn, so that season's play-off odds keep the draw (`goldenSet: false`).
- **Won − potential** splits into **lineups** (expected with the lineups played, minus the potential: players missing or rested, and opponents not at full strength either) and **performance** (matches won minus the expected with the lineups played).

Before the 2025/26 season the model had Kristiansand first and Bergen second, which is how the play-offs ended; Bergen won the regular season by winning 5.5 matches more than its lineups were expected to. Frogner was predicted third and finished sixth, mostly because it seldom fielded its best lineup.

## How the rules were tested

Changes are judged by log loss (lower is better) on matches the settings weren't tuned on. The current rules were chosen with `benchmark.mjs`, on the 2025/26 and 2026/27 matches with 2023–25 as a holdout, and checked on every season since 2017/18: see [BENCHMARK.md](BENCHMARK.md). Earlier tuning used the matches before 2023 and tested on 2023 onwards, with the parameters and scale of the time.

### Earlier tuning

**Doubles side rating.** Counting only games where all four players have 10+ matches in the discipline (2023 onwards). On the half-size doubles scale of the time, the sum of the partners' ratings is today's average:

| Side rating (half-size scale)                                                            | 2023 onwards |
| ---------------------------------------------------------------------------------------- | -----------: |
| Sum of the partners' ratings, $\kappa = 54$ (used: today's average on the doubles scale) |       0.4519 |
| Average of the partners' ratings, best $\kappa$ (120)                                    |       0.4560 |
| Average of the partners' ratings, $\kappa = 54$                                          |       0.4723 |

Averaging ratings on the singles-sized scale made every doubles match look closer than it was, and a larger K-factor only partly made up for it (also with stricter thresholds of 30 or 60 matches). With the sum, the best $\kappa$ was the same as in singles. Sharing the change equally instead of by uncertainty predicted the pre-2023 matches equally well, and later matches slightly worse.

**Start rating from singles and junior weight.** Both were inspired by table tennis rating systems (such as Germany's TTR) and added together. All doubles games, including those with newcomers, where the start rating matters most (2023 onwards):

| 2023 onwards, doubles               | Before | With both | Change |
| ----------------------------------- | -----: | --------: | -----: |
| All doubles games                   | 0.5304 |    0.5066 |  −4.5% |
| Games with a newcomer (<10 matches) | 0.6302 |    0.5877 |  −6.7% |
| Games between settled players       | 0.4515 |    0.4425 |  −2.0% |
| Favourite wins                      |  73.0% |     74.7% |        |

The pre-2023 matches improved as much. Seeding from singles is most of the gain: just compressing the class start ratings towards the top level start helped far less. Factors from 0.55 to 0.65 did about equally well.

The junior weight, all games counted (change in thousandths of log loss):

| Junior weight | Singles before 2023 | Singles 2023 onwards | Doubles before 2023 | Doubles 2023 onwards |
| ------------- | ------------------: | -------------------: | ------------------: | -------------------: |
| ×1 (none)     |              0.5129 |               0.5153 |              0.5208 |               0.5304 |
| ×1.25         |                −2.9 |                 −3.1 |                −3.5 |                 −3.2 |
| **×1.5**      |            **−3.9** |             **−4.5** |            **−5.0** |             **−4.7** |
| ×1.75         |                −3.6 |                 −4.4 |                −5.0 |                 −4.8 |
| ×2            |                −2.2 |                 −3.2 |                −3.7 |                 −3.8 |
| ×2.5          |                     |                      |                +2.0 |                 +0.8 |

×1.5 was best with the class weights of the time, for newcomers and settled players alike, and ratings did not drift (the doubles figures are without the start rating from singles). With the class weights of v1.14.0, ×1.5 is best again, capped at U19A's weight.

### Tested and not used

**Repeated opponents.** Making repeated matches against the same opponent count less (to reward playing a wider range of opponents) was tested with several weights: $a^n$ for $n$ earlier meetings in the last one or two years ($a$ from 0.6 to 0.9), $1/\sqrt{1+n}$ and $1/(1+n)$. Every variant predicted results worse, both on the tuning seasons and the held-out seasons, and the stronger the reduction the worse. Counting repeated matches more did not help either. Repeated matches carry as much information about the players as any other match, so all matches count the same.

**Higher K-factor for newcomers.** Table tennis systems such as TTR raise the K-factor for a player's first matches. A higher K-factor for a player's first 10, 20 or 30 doubles matches (×1.5 or ×2) predicted results worse on both the tuning and the held-out seasons, and made ratings drift down, since newcomers then lose more points than their opponents win. The same held for singles. Doubles newcomers already move fast, since they take most of their side's rating change (see [doubles](#doubles)).

**Matches against unsettled players counting less.** A result against a player whose rating is still uncertain says less, so it could move ratings less, as in the Glicko system. In thousandths of log loss compared with the rules of the time (positive = worse):

| Variant                                                             | Singles before 2023 | Singles 2023 onwards | Doubles before 2023 | Doubles 2023 onwards | Average rating drift |
| ------------------------------------------------------------------- | ------------------: | -------------------: | ------------------: | -------------------: | -------------------: |
| Change × $g(RD)$ of the opponents (Glicko)                          |                +5.5 |                 +6.5 |                +2.3 |                 +3.9 |                  −15 |
| Change × $g(RD)^3$                                                  |               +19.6 |                +23.3 |                +8.6 |                +13.0 |                  −22 |
| Opponents with fewer than 10 matches count ×0.5                     |               +24.9 |                +30.3 |               +21.9 |                +32.1 |                  −30 |
| Change × $g(RD)$, $\kappa$ ×1.25 to make up for the smaller changes |                +6.0 |                 +6.7 |                +2.7 |                 +3.1 |                  −17 |

Every variant predicted worse, and the stronger the discount the worse; a higher K-factor did not make up for it. Newcomers here are not unknowns: their start rating comes from the class they enter (and from their singles rating in doubles), so a result against them still says a lot about the established player. Discounting only the established player's change also lets rating points leak out, so ratings drifted down over the years. Where uncertainty does matter, in doubles, the side's rating change is already shared by the partners' uncertainty.

**No levels, chess-style K and Glicko's K.** Flat start ratings without class levels, a fixed chess.com-style K, and Glicko's K (alone or after a player's first matches) were tested in 2026 and are in [BENCHMARK.md](BENCHMARK.md): none beat the class levels.

**Also tested in 2026 without a gain** ([BENCHMARK.md](BENCHMARK.md#rounds-48-the-tuned-rules)): a home advantage in league ties (side 1 is the home team in every tie, but many ties are played at shared venues), rating a whole tournament or tie at once from the ratings before it (much worse: ratings need to follow results within a tournament), another expected score scale, a wider or narrower $m(r)$, sharing a doubles side's change equally, and a separate typical margin for sets to 15.

### Comparison with the official ranking

The official NBF ranking lists (badmintonportalen.no/NBF/Ranglister/) rank seniors by points collected in tournaments over the last 12 months. For each season from 2014/2015, the season's final official list and these ratings on the same date were both used to pick the favourite in every game played in the following 12 months between two players on the list (`fetch-ranking.mjs`, `compare-ranking.mjs`):

|                                |  Games | Favourite won |
| ------------------------------ | -----: | ------------: |
| Official ranking (more points) | 41,285 |         64.3% |
| Elo (higher rating)            | 41,285 |         76.7% |

Elo predicted better in every season and both pools, best on the 2021/2022 list (79.7% against 64.3%; only the 486 games after the 2019/2020 list, when Covid stopped most play, did better). When the two disagreed on the favourite (14,412 games), the Elo favourite won 67.8% of the time. In the 28,648 games between established players, with at least 20 rated games each before the list date, the Elo favourite won 78.5% and the official favourite 65.5%: a settled rating predicts a little better, and the testing starts after the warm-up, so new players are the only ones still settling. The rank correlation between official points and Elo is only about 0.4–0.6: official points reward playing many tournaments, Elo only rewards results.
