# Changelog

Every change merged into `main` gets an entry here, newest first.

**Versions** are `major.x.y`:

- **major**: `0` before the launch, `1` from the launch on elodrop.no. It only changes when the owner says so, for a major change.
- **x**: big features: new pages, new components, new capabilities.
- **y**: smaller features, improvements, bug and issue fixes.

## v1.40.17 (2026-12-31)

- Players can ask to be hidden: they then have no page and aren't in the search, the rankings or the badges, and are shown as "Anonym" in others' matches, team matches and draws. Their results still count, so nobody's rating changes.
- For those running the site: the ids of hidden players are in the GitHub secret `HIDDEN_PLAYERS` (`none` if there are none), which the nightly run now needs.

## v1.40.16 (2026-12-29)

- Elodrop Recap: pull a slide down on a phone to close the Recap, as with a story on Instagram: it follows your finger, rounds into a blob and shrinks away. Let go early and it springs back.
- Elodrop Recap: swiping sideways no longer turns the slides like a cube, as it made the Recap unstable. Tap to go on or back, as before.

## v1.40.15 (2026-12-29)

- Elodrop Recap: swipe sideways on a phone to turn to the next or previous slide, like the sides of a cube. Taps work as before.
- Elodrop Recap: the tournaments and the clubs that grew the most have a slide each, as together they were cut off on phones.
- Elodrop Recap: the slides with last year's missing players, the longest matches and the most tournaments aren't cut off at the bottom on short phone screens any more.

## v1.40.14 (2026-12-23)

- What's new: a grid of the days since the launch at the top, as on GitHub and GitLab: a square a day, darker the more updates reached the site that day. A day with updates leads to them further down the page.

## v1.40.13 (2026-12-23)

- For those running the site: the traffic watch no longer denies a network whose issue is labelled `challenge-only`: it stays challenged, so people on a big consumer provider (Comcast, AT&T, Verizon, Deutsche Telekom, BT) aren't shut out along with a scraper on home IPs. A network now counts as going through the site page by page from 75 uncached page loads a day (was 50).

## v1.40.12 (2026-12-16)

- Elodrop Recap: the year's EloStonk players count only the rounds since the game opened (20 November), not the six rounds of points imported before anyone could pick them.

## v1.40.11 (2026-12-16)

- The Elodrop Recap has more to show:
  - Leaderboards: pick a count (matches, wins, sets, sets won, points won, tournaments, days on court, opponents, three-setters or comebacks) and seniors or juniors to see the year's top 5, with who led it the year before.
  - More against the year before: who played (the share of last year's players who came back, men, women, juniors, seniors and clubs), what was played (sets, each discipline's matches, the share won by the underdog), and the tournaments and clubs that grew the most.
  - Who the players are: an age pyramid of the year's players, men and women, with the year before's dashed over it, the median age, the share of women and the youngest and oldest ages; and a map of where they play, each region's players and their change since the year before, with its women and juniors.
  - EloStonk's year: the top managers, the year's best round, and the players who earned the managers the most, with the most picked and the most captained.
- Your own Recap has more too:
  - You vs Norway: your rank in each count among everyone who played that year, and among the men or the women, with your rank the year before.
  - Your game against the year before: the share of points you won, your wins in each discipline, the three-setters and the tight sets. "You against you" also counts sets, sets won and points won.
  - Your EloStonk year as a manager (your points, place, best round and best buy), and your year as a stock: the points you'd have earned a manager and how often you were picked.

## v1.40.10 (2026-12-16)

- EloStonk: no Thursday reminder before a round without matches (no tournament and no team match that week, as at Christmas and New Year).
- EloStonk: a round without matches wins no one a round in a league's table, and a league's "last round" winners are from the last round with matches.

## v1.40.9 (2026-12-14)

- The traffic watch also catches scrapers that run the site's script: a network whose page loads in a day are nearly all uncached (at least 50, and 80% of them) is challenged, and denied if it's still at it a day later. Over the weekend's traffic it would have challenged Datacamp, Web2Objects, M247 and FDC on Friday and denied them on Saturday, while no Norwegian ISP came near (their worst day was 18% uncached).

## v1.40.8 (2026-12-14)

- EloStonk scores differently from 1 January 2027, so the best players aren't the only good picks and underdogs are worth a place in the squad. How it works explains it all:
  - Points are a tenth of what they were: 10 × (result − chance) a match.
  - A tournament scores by how far each player gets in each class, compared with how far the draw said they'd go, not by how many matches they play. Players who withdrew before their first match are taken out first, so a walkover doesn't count as doing better than expected.
  - Going 2 or more knockout rounds further than expected earns extra (+3 for two rounds, +9 for three), and an upset (a win with under an even chance between players with settled ratings, as in the weekly upsets) earns 10 × (0.5 − the chance) on top.
  - A player whose rating is still uncertain (fewer than 10 matches in a discipline, or a long break) doesn't score their group places or the deep-run extra.
  - Team matches still score match by match.
- EloStonk's player search starts with only the players drawn in a tournament ticked (unless no one is, as in the Christmas break), and lists the senior team matches of the round's weekend, by division, when there are any.
- EloStonk's leaderboard runs by half-year seasons from 2027: spring (January to June) and fall (July to December), each starting from zero. The rounds so far stay on the leaderboard as fall 2026, and all time counts from spring 2027.

## v1.40.7 (2026-12-13)

- Tournament pages have a search for a player or a club, as on the rankings. Type a name and the page shows only their matches in the whole tournament, class by class: group matches first, then the knockout, each with its result (or, before it's played, each side's chance) and an upset badge where there was one. Click a class to go back to its draw.

## v1.40.6 (2026-12-11)

- For those running the site: an Audit workflow runs `pnpm audit` every Monday and keeps one GitHub issue (label `vulnerabilities`) with what it finds: opened when something turns up, updated each week with a comment when something is new, and closed once the audit is clean. So vulnerabilities in the packages get fixed within the week instead of piling up.
- For those running the site: `pnpm audit` finds no known vulnerabilities again (34 before: 1 critical, 26 high, 7 moderate). Sanity 6.28.2 and React 19.3.1, the newest within their versions, bring newer Sanity CLI packages; overrides in `pnpm-workspace.yaml` (ws, tar, minimatch, css-what) cover the rest until Sanity takes the fixes up. All of them were in Sanity's command-line tools and ESLint, not in the site's pages, except DOMPurify, which the Studio uses.

## v1.40.5 (2026-12-11)

- For those running the site: the traffic watch now denies a scraper network that gets past the challenge. When the visitors of a challenged network solve the challenge 50 times or more in 6 hours, it's moved to a second firewall rule, "auto: denied scraper networks", with a comment on its issue (label `denied`). Closing the issue lets it in again. GTT (AS3257) has done this since 9 December: a headless browser solving the challenge for every page, about 500 uncached pages a day, around the clock.

## v1.40.4 (2026-12-10)

- Rankings: a "U19 only" box beside "Show inactive players" (and on the combined rankings) shows only the players under 19 this season, with their rating from every match and their place in the whole list. It stays on when switching discipline, gender or inactive players, and is in the address (`?u19=true`), so a link can open it.
- Rankings: the junior rankings (the "All players" and "Junior (U19)" tabs, rated from junior matches only) are gone, replaced by the "U19 only" box. Their old addresses lead to the same list of everyone.
- For those making the race videos (`video/`): the junior races are now U19 races from every match, as the "U19 only" box (`u19-<list>`, each discipline and combined), instead of from junior matches only. They also come as line races, as the club races' v2 does (`u19-v2-lines-<list>-portrait`): each line ends in the player's initial and surname, the list under the chart shows each player's club and seasons left as a junior, and the birth years ranked are under the title. The doubles races show each player's most common partner in the last 12 months, and the combined races each player's place in the three disciplines.
- Pipeline: the rankings files mark the players under 19 (`u19`), with the season's first birth year (`bornFrom`, also in `data/ratings.json`). The junior rankings are no longer made (`data/junior.json`, `junior/*.json`, the juniors' combined rankings), which shortens each run a little.

## v1.40.3 (2026-12-09)

- Elodrop Recap: the year in numbers shows how each number changed since 2025, and a new slide follows it, the year against the year before: matches per player, tournament and team matches, the typical player's matches and the most by one player, three-setters, and points per match (with the shorter sets from 1 July).
- Your own Recap does the same with your own year: each number's change since 2025, last year's months dashed over this year's, and a slide of you against you: the share of matches won, matches, wins, tournaments, team matches, opponents, days on court, three-setters and how many players you played more matches than.
- Pipeline: the year's story also has the year before's totals (`lastYear`).

## v1.40.2 (2026-12-09)

- Elodrop Recap: before it opens, a signed-in visitor who has chosen themselves is told their account is ready, instead of “all set”, which sounded as if the story already was.
- Elodrop Recap: your own story is now called “your own Recap” everywhere (the description, the buttons and the sign-in prompts), instead of “your own 2026” or “your year”.
- Elodrop Recap: the Norwegian description says “fortalt som en story”, as in an Instagram story.

## v1.40.1 (2026-12-08)

- Elodrop Recap: until it opens, its page is the countdown card's night sky from top to bottom, the site's header and footer included, with the countdown, the tournaments still waited for and the way to get your account ready.

## v1.40.0 (2026-12-08)

- New: 2026 Elodrop Recap (`/year/2026`), the year in Norwegian badminton told as a story: the records, the upsets, the longest matches, the most improved, the streaks, the rivalries, draw luck, the strongest fields, clubs and regions. It opens on 29 December at 18:00, after the year's last tournaments.
- New: your own year (`/year/2026/me`), once you're signed in and have chosen yourself under "This is me": your matches and rating through the year, your biggest upsets and best wins, your longest and tightest matches, your tournaments and podiums, your draw luck, your partners and opponents, and the badges you earned.
- Front page: a countdown to the year in review under a night sky with fireworks, listing the tournaments it still waits for, and a nudge to create an account and choose yourself beforehand, so your own year is ready on the day. Once it opens, a way to the story and to your own year; the account's overview has one too.
- Account: signing in or signing up from the year in review takes you back to your year when you're done (after choosing yourself, if you haven't).
- Pipeline: `site/year-story.mjs` makes the year's story and the list of tournaments it waits for, every night in December and January (see the README, "Year in review"); `fetch-portalen.mjs` lists the tournaments not saved yet in `data/cache/unsaved-tournaments.json`.

## v1.39.38 (2026-12-08)

- Ratings: 14 wrong scores from this autumn's tournaments are corrected (typos such as 115-13 for 15-13, and a 21-5, 21-5 in a season of sets to 15), and 10 extreme blowouts are checked and kept as played.

## v1.39.37 (2026-12-08)

- Tournaments: the list and a tournament's link preview now show how many players take part, each counted once, instead of the number of entries, which counted a pair as one and a player in three events three times (Djerv Høsttreff 2026: 180 participants, not 219 entries).
- Pipeline: the tournaments' index (`upcoming.json`) gives each tournament's `participants`, next to `entries`.
- Tournaments: better chances for players new to a discipline (no rating in it yet, marked ≈ in a draw). They're now estimated where newcomers actually play in their first tournament, with the uncertainty that comes with it: Norwegian newcomers well below their class's start rating (juniors further), players from foreign clubs above it, and some turn out much stronger either way. They were often shown as favourites and then lost, and foreign players were underrated. Tested on this season's and last season's draws, the predictions improve by 4–5% (log loss), the favourites win 93–97% of what's expected (91–94% before), and the matches with a newcomer are predicted about right (before, the favourite was predicted to win 70% and won 58%). The ≈ tooltip says what the estimate is. For draws from now on; tournaments already started keep their predictions.
- Pipeline: `tools/fit-newcomers.mjs` fits the newcomer estimates again and says whether they still fit; each draws run logs how this season's newcomers did against their predictions; the draw simulation has tests (`pnpm pipeline:test`), run on pull requests that change the pipeline.
- Database tests: the nightly pipeline's test now expects its start at 02:15 UTC, where it moved on Dec 2; it still expected 01:15.

## v1.39.36 (2026-12-08)

- EloStonk: a reminder on Thursday at 17:00, the day before the round locks, if you have notifications on and haven't changed your squad for the next round yet. It only comes if you saved a squad in one of the last two rounds. You can turn it off under Notifications in your account's settings and still get the draw notifications.

## v1.39.35 (2026-12-07)

- Tournaments: a draw on the front page's Following card and your next tournament on the account page now link straight to the group, with its matches opened. A group with you or a player you follow opens its matches by itself.
- Tournaments: moving between a tournament's disciplines, views and table orders no longer fills the browser's history; the back button goes back to where you came from.
- EloStonk: a squad opened in the leaderboards for a round more than eight weeks back now shows its players' points; they showed ±0.0.
- How it works: the comparison with the official ranking ("Does it work?") is now worked out again every week, so its numbers stay current (now 41,993 matches, the higher rating winning 77.9% against 64.3% for more ranking points); before, they were set by hand.
- Pipeline: `tools/compare-ranking.mjs` writes its totals to `data/ranking/comparison.json` and runs on Mondays; the export adds `ranking-comparison.json`.

## v1.39.34 (2026-12-07)

- Tournaments: the group stage's results. In the "By group" view each group now has its standings (matches, sets and, on wider screens, points won and lost, those who went through to the knockout marked), and under them its matches, sliding open on a click, with the sets and upsets, or each side's chance before they're played; an event that is one group shows them under its table.
- Pipeline: the draws' analysis keeps each group match's result (`matches` in an event's groups).

## v1.39.33 (2026-12-07)

- Front page: the Following card now lists every player you follow, the ones whose rating changed the most since last week (up or down) first, in a box that scrolls with its header staying put, instead of only the first four by name.

## v1.39.32 (2026-12-07)

- EloStonk: a manager's squad opened in the leaderboards (a league's too) now shows the round you're looking at; it stayed on the round it was opened in (often the newest) when you chose another round, and the season's table showed the round last chosen instead of the newest.

## v1.39.31 (2026-12-03)

- For those running the pipeline: a new analysis in `archive/` lists the top 20 of U17, U15 and U13 in each discipline and in the combined score, from all their matches, senior and junior, with their rank from junior matches only beside it, also as a spreadsheet to share.

## v1.39.30 (2026-12-02)

- Tournaments: the tournaments played since January 2026 (the rest of the 2025/26 season) have their pages too, with their draws, draw luck and how the predictions turned out, so the whole year is there.
- Tournaments: "How the predictions turned out" (and the front page's "This season" line) counts only this season's tournaments, and says which season.
- For those running the pipeline: a manual run can fetch an earlier season's draws from a given day (`from`), one season at a time. Draws before 2026 are kept for analysis only, without pages on the site; earlier seasons' draws never change the ratings, and a finished season's tournaments are analysed once instead of every night.

## v1.39.29 (2026-12-02)

- For those running the site: the nightly run starts an hour later, at 02:15 UTC (03:15 in Norway in winter, 04:15 in summer), and so does its deploy of the day's changes.

## v1.39.28 (2026-12-02)

- For those running the site: changes reach the site once a day instead of with every merge. The nightly run deploys at its end when the site's code changed, on that night's data, and an urgent fix can be deployed at once from GitHub Actions (Deploy → Run workflow). Branches no longer get preview builds. Builds were Vercel's biggest cost, two for every change.

## v1.39.27 (2026-12-02)

- For those running the site: the traffic watch no longer fails when Vercel times out on its month of firewall hits (twice since it started running every 3 hours). It asks for them only once a challenged network has been in the rule for 30 days, and if the query fails, letting networks go waits for the next run while the rest (the rules and the ISR spike check) still runs.

## v1.39.26 (2026-12-02)

- EloStonk opens on the leaderboard when you're not signed in (your squad when you are).
- EloStonk's leagues are open to look at without signing in: the public leagues, and the forms to make or join one. Joining or making a league asks you to sign in first.
- The front page has an EloStonk card, with what a match scores.
- Every invitation to sign in now says it's completely free :)

## v1.39.25 (2026-12-02)

- Switching between a tournament's classes, table orders or views no longer jumps to the top of the page: you stay where you were, as on the English pages. The fix is in how Norwegian pages load after a click, so other links meant to keep your place there do too, and the browser no longer makes a round of extra requests after such clicks.

## v1.39.24 (2026-12-01)

- For those running the site: the traffic watch now runs every 3 hours as meant, started from Supabase (GitHub started it every 9 hours or so), and each run looks back to the last one, judging by its busiest 6 hours, so a late run leaves no hours unseen. A scraper's one-hour burst on 30 November (half that day's ISR writes) fell between two runs 14 hours apart; it would now raise an ISR spike issue.

## v1.39.23 (2026-12-01)

- EloStonk: opening a league and going back no longer jumps to the top of the page. A league opens from its own top, and back returns to where you were in the list, with the browser's back button too.

## v1.39.22 (2026-12-01)

- EloStonk moves more smoothly. With reduced motion on (the system setting), only the fades remain.
  - A squad opened from the leaderboard, or a round opened under My squad, slides open and shut instead of appearing at once, its players' cards coming in one after another. The team of the round slides open once it's loaded.
  - Picking your squad: a player added slides into their place, and one taken out fades while those below glide up. The captain's star pops when you choose one, and "Lagret" comes in with a tick.
  - My squad's numbers (this round, the season, your best, worst and average round) count up as they first show.
  - Opening a league slides it in from the side, and going back slides the list back.
  - The leaderboard's rows fade up one after another each time a table loads, and so do a league's squads.

## v1.39.21 (2026-12-01)

- EloStonk: a squad's players' points now add up to its score. Each player's points in a round were rounded to whole numbers, while the score adds them up to a tenth, so the two could be up to about 3 points apart. The players' points are now shown to a tenth too, in leagues as well.

## v1.39.20 (2026-12-01)

- For those making the bar chart race videos (`video/`): races of the combined rankings (men and women), the junior rankings (U19, each discipline and combined; the oldest drop out each July) and the strongest clubs (each discipline and combined), made week by week by `export-races.mjs`. A player who leaves a list altogether now fades out where they stood instead of sliding down through it.
- Fixed: three clubs written in short form in the results of 2008–2011 are now read as the clubs they are: "HBK" as Hamar, "K" as Karmøy (or, in three tournaments, Kristiansand or Kolvereid) and "H" as Hamar, Herøy or Hadsel, by tournament. Players' club histories no longer flick to "HBK", "K" or "H" and back, and ratings from those years shift a little, as players new in those tournaments had started as if from a foreign club. Today's rankings barely change.
- Fixed: `video/export-top10.mjs` stopped working when the pipeline's scripts moved into folders.

## v1.39.19 (2026-11-30)

- For those running the pipeline: its scripts are now sorted into folders by what they do (`fetch/`, `rating/`, `draws/`, `eliteserien/`, `site/`, `profixio/`, `tools/`), with the hand-kept lists in `inputs/` and the Eliteserien rosters in `eliteserien/rosters/`. Run them from `pipeline/` as before, with the folder: `node rating/rate.mjs`. `pipeline/README.md` maps the folders. Nothing changes in what they make.

## v1.39.18 (2026-11-30)

- For those running the pipeline: a new `archive/` folder keeps one-off analyses of the rating data to work on later. Their scripts are in the repo, while their results stay local (the repo is public, and they often name young players). The first one lists the most improved players of each year.

## v1.39.17 (2026-11-30)

- The nightly update now runs at night (01:15 UTC, 02:15 Norwegian time) instead of mid-morning: GitHub started it 7 to 9 hours late, so it's now started from Supabase, with GitHub's schedule as the fallback. Ratings, draws and EloStonk's points (imported at 04:00 UTC) are ready by morning.

## v1.39.16 (2026-11-30)

- A tournament whose organiser moves its draw to another Cup2000 tournament no longer shows up twice: only the new draw is kept, its matches are rated once, and the old page redirects to the new one (Stavanger Open 2026 was listed as both 8307 and 10984).

## v1.39.15 (2026-11-30)

- The "Three-set thriller" badge (matches won in three sets) is now "Three-set warrior": won a tournament class with every match in three sets, at least three of them. 205 players have earned it so far.

## v1.39.14 (2026-11-30)

- Young players' pages are no longer shown in Google and other search engines: those who turn 15 or younger this year (by birth year) are left out of the sitemap, and their pages ask search engines not to index them. The pages are still there for everyone else, and come back to search engines from 1 January the year the player turns 16.

## v1.39.13 (2026-11-29)

- 84 more players who were registered twice on badmintonportalen are now one player each, with one rating and one page; the other ids' pages lead there. Among them are players registered again as the other gender (Emilie Haugland Lauvik as "Emile"), without a birth year or with a wrong one, and players of the 2008–2014 tournaments who later played under another id.
- A merged player whose kept id has no gender or birth year registered now gets them from their other ids, so they show up in the right rankings and junior lists.
- The list of possible duplicates for checking by hand (`find-duplicates.mjs`) now also includes ids registered as different genders, ids without a birth year at the same club, and birth years a year apart.

## v1.39.12 (2026-11-28)

- On phones, a player's match table no longer has its rating column cut off at the right edge. A long tournament name ("Vestlandsmesterskapet") or a doubles match's "mot single" line made the table wider than the screen; long names now break onto the next line ("Vestlands-mesterskapet"), and the "mot single" line wraps.

## v1.39.11 (2026-11-24)

- A player who has moved club now shows the new club on their rating graph (and beside them in match lists) from their first league match for it, instead of keeping their last tournament's club for up to a year.

## v1.39.10 (2026-11-24)

- EloStonk: the players in the squads on the leaderboard, in leagues, in your squad and in the team of the round link to their pages.
- EloStonk's How it works is laid out in numbered sections with proper headings, as the site's own How it works page, instead of showing asterisks around them.
- EloStonk: a player in your squad can be taken out from the player list too (press the tick), and while picking, a tip points to the filter for who plays a tournament this weekend. "Høyst 2" from one club now reads "Maks 2".

## v1.39.9 (2026-11-24)

- Public EloStonk leagues: the owner chooses when making a league whether it's public or private (private unless ticked) and can change it later. Public leagues are listed on the Leagues tab for anyone to join; private ones are joined with the link or code, as before.
- League codes are 4 letters and digits, typed in four boxes. Existing leagues get a new code, so invite links shared before stop working.
- New accounts can suggest ideas after 3 days instead of 7, and have up to 3 ideas waiting to be looked at instead of 2. Voting has no wait.

## v1.39.8 (2026-11-24)

- A tournament winner's rating change is right again: it counted every later recalculation of the ratings (such as the older tournaments added) as part of the tournament.

## v1.39.7 (2026-11-24)

- Players no longer jump briefly to clubs they never played for in 2007–2014 (Profixio's tournaments, whose entry lists often gave a pair the partner's club). Fixes the rating graph's colours, opponents' and partners' clubs in the match lists, and the clubs' strength history.
- Brothers and sisters with the same initials in 2007–2014 ("C. Hem") are told apart: the sister's women's doubles and mixed matches are no longer on her brother's page, and their mixed matches together, left out until now, are rated.
- A parent and child of the same name in 2007–2014 are told apart: senior matches from before the child was 10 are the parent's (Sverre Bergland sr, not jr).

## v1.39.6 (2026-11-23)

- Elodrop is on Instagram: linked in the footer, and with a button beside the share buttons on the front page.

## v1.39.5 (2026-11-23)

- Clubs written as abbreviations in the 2008–2014 tournaments now show their full names in players' club history: Frog is Frogner, Kr Kristiansand, By Bygdø, Sand Sandefjord and GBK Grimstad, and players from abroad show their country (Danmark (GUG), Malaysia, Sverige (chbs)). One more player is identified because of it (Hans-Christian Martinsen in a 2011 tournament), which moves a few ratings slightly.
- Players' names no longer carry the player register's notes at the end, such as "(chbs - Sv)" or "(ikke bruk denne)". Nicknames in brackets ("Freya (Tobi) Smallshire") stay.

## v1.39.4 (2026-11-23)

- The ratings are tuned for the tournaments of 2007–2014: players new in a Profixio tournament start 300 points above their class's start rating (was 200), Profixio's junior classes written without a letter ("U15") count as B rather than the lowest class, and a top rating decays after a year away above 1750 (was 1850). Together they predict slightly better: in 12 of 20 comparisons by season (singles and doubles since 2017/18), and worse in none.
- The rating classes are worked out again from the new ratings: E from 1875, A from 1500, B from 1150, C from 800 (were 1800, 1450, 1125 and 775), so a player's class can change once now.
- On your account page, partner chemistry ranks every partner you've played with more than once, and where you're strongest every tournament class as written ("SEN A", "U17 A", "O35 A"; they were only senior class letters, with junior A counted as A), both best first: the five best, and the rest under "Show all" (they were the three most played partners and a fixed order).
- For the pipeline: `benchmark.mjs` can read games at another level (`levelOf`), and BENCHMARK.md has round 10.

## v1.39.3 (2026-11-22)

- The front page, the site's description, How it works and the achievements say the results go back to 2008, not 2010, now that Profixio's tournaments from 2008 are rated; How it works no longer says they're mostly from the north and west.
- Players' names written all in lower case or in capitals on badmintonportalen ("lasse hansen", "EIRIK EGGEN") are shown with capitals as names are written ("Lasse Hansen", "Eirik Eggen"), on their pages, in match lists, rankings, search and draws.
- A badge given by hand shows on the player's page as soon as it's published in the Studio, not the next night: only the pages of the players given it (or taken from) are refreshed.
- The national champions of 2009 get their badge: Profixio's "NM2009" wasn't recognised as an NM. The junior NMs on Profixio ("NM Jr") are no longer taken for senior ones (they gave no badges).
- For the pipeline: `names.mjs` tidies the names; the nightly check of the Studio refreshes a hand-given badge's players alone, as a safety net for the webhook.

## v1.39.2 (2026-11-22)

- Far more of the years before badmintonportalen are rated: 479 tournaments kept on Profixio from January 2008 to the summer of 2014, about 91,500 matches from all over the country, where there were 49 tournaments and 7,700 matches from 2010. Most of them aren't on Profixio's own list; a contributor found them. 1,683 more players get a page of their own, and today's ratings move by a few points for the typical ranked player (under 40 for 9 in 10), more for some with a long history and few matches since.
- Matches recorded on Profixio with only the sets won, not their points (many tournaments of 2012), count now: they were taken for walkovers, 389 of them in the tournaments rated before.
- Players in these tournaments are matched more carefully: a name with a typo ("Kennet" for Kenneth) is matched within the same club, and a name with initials ("S. Jørgensen") only to a player of the same club, so players of the older tournaments who stopped before 2013 are no longer given to someone else of the same initials. About 430 more names are matched by hand (initials, typos, names cut short or without a later surname: "Iris Carrascal" is Iris Carrascal Simonsen), the clubs Profixio abbreviates are read as the clubs they are ("BMIL" is Vestre Aker, "BMK" BMK Boston), and players registered twice on badmintonportalen count as one (46 more such players are merged into one page each). Players not found are joined where they're one person under two names ("M. Thunem" and Michael Thunem), so they're rated as one.
- For the pipeline: `profixio-unlisted.txt` lists the tournaments missing from Profixio's list (left out: team series, tournaments without results, the Swedish ones, tests and copies), and `fetch-profixio.mjs` fetches them, skipping team series and saving the pages it checks.

## v1.39.1 (2026-11-22)

- For the pipeline: the traffic watch runs again. Its check for challenged networks quiet for 30 days asked Vercel for more rows than it allows (30 days in hours), so every run stopped there; ranges that long are now asked in days.

## v1.39.0 (2026-11-22)

- Tournaments from 2010 to 2014 are now rated too: about 7,700 matches from 49 tournaments kept on Profixio, from before badmintonportalen had tournament results, mostly in Trøndelag, Møre, Vestland and Nord-Norge. About 1,300 players' histories now go back to 2010, 377 of them players who only played then and now have a page of their own.
- Profixio has names and clubs only, so its players are matched to badmintonportalen's by name, club and birth year. The few that can't be matched count for everyone they played, but have no page: they're shown by name, without a link, in match lists and upsets.
- With these tournaments, singles ratings predict results a little better, most of all in 2014–2018. Today's ratings move by 1–3 points for the typical ranked player and under 15 for 9 in 10, more for some with few matches. Upsets go back to 2011.
- Tournaments won in 2010–2014 count for the achievements too: 44 more "three disciplines at one tournament" badges. The front page, the footer, the achievements page and the site's description now say "since 2010" and name Profixio among the sources. The site's numbers count the seasons with rated matches (18, from 2009/10), not the team matches' seasons.
- Players with more than one id on badmintonportalen (registered again, often under another club or name) are now one player: one rating, one history and one page, and the other ids' pages lead there. 245 players are merged, 8 of them from three or more ids.
- Typing in the search at the top no longer scrolls the page up with every letter, and opening the search on a phone no longer jumps the page.
- For the pipeline: `fetch-profixio.mjs` fetches the tournaments once, `profixio-players.mjs` matches the players on every run (with `profixio-identities.txt` by hand), players new in these tournaments start 200 points above their class (see the README and BENCHMARK.md), `same-players.txt` merges one person's ids, and `find-duplicates.mjs` lists the likely ones. Corrections now also take Profixio's match keys.

## v1.38.3 (2026-11-21)

- Sign in with Google as well as with a code by email. It's the same account for the same address: if you've signed in with a Gmail address before, Google takes you to the account you have, with what you follow and your EloStonk squad. Typing a Gmail address offers Google instead of a code.
- Coming back from Google's sign-in now signs you in (the address's code was never used), and a sign-in cancelled or refused at Google says so.

## v1.38.2 (2026-11-21)

- On a tournament page, switching to another class or discipline keeps the view you're in: the bracket, or the table in the same order (by group, by rating, final standings). Where the other event doesn't have that view (no knockout, or not played yet), it opens on its default.
- A test page left in by mistake in v1.38.1 (`/preview-following`) is gone.

## v1.38.1 (2026-11-21)

- Following does more. Besides your followed players' ratings, the front page's Following card and your account page now show:
  - **Coming up**: who of them (and you) is drawn in a tournament soon, the event and their chance of winning it.
  - **Latest results**: their matches of the last two weeks, with the score, the rating change and an upset mark.
  - **Clubs**: each followed club's next team match and its last result.
- The card shows a few of each, the account page all of them.
- For running the pipeline: `export.mjs` writes `tournaments/drawn.json` (who is drawn in a tournament not over yet), and `team-matches.mjs` writes `team-matches/clubs.json` (each club's next fixtures and last results this season).

## v1.38.0 (2026-11-21)

- Tournament brackets: every event with a knockout has a Bracket tab beside the table's orders, with every match of the knockout, the winners and the sets.
  - On a large screen it's the full tree, each round a column.
  - On a phone it's round by round: the round's name between arrows ("‹ Quarter-finals ›") with a dot per round under it. Swipe sideways, use the arrows, or tap a dot to jump to a round.
  - Before a match is played, each side's chance of winning from the ratings. Once it's played, an upset mark when the winner had less than a 30% chance.
  - A side not known yet says where it comes from: a group's winner, the best runner-up, or the winner of a named match.
  - Every stage is there: the main knockout, a B play-off, the X classes' placing matches and the play-off for third.
- For running the pipeline: `upcoming.mjs` exports each event's knockout matches (`bracket`) from the Cup2000 draw on every run, so the bracket fills in while a tournament is played.

## v1.37.7 (2026-11-20)

- The front page shows the site's numbers under its intro: players with a rating, matches rated (singles, doubles and mixed together), team matches and seasons. They replace the "players rated" line beside the rankings button. Four numbers sit in one row on a wide screen and in two rows of two on a phone.
- The numbers block on the About page (and wherever it's used) can show the matches rated too. It's picked in the Studio. The count shows from the next nightly run.
- The hover line under a link or a question that runs over two lines (on a phone, say) is drawn under each line, as under one line, instead of once under the whole block: the questions on Help & support, match events on player pages, player and club names, the Cup2000 link on tournaments and the team matches' group headings. The footer's What's new has the line under the name only, not the version beside it.
- For running the pipeline: `rate.mjs` saves the number of matches rated in `ratings.json`, and `export.mjs` passes it on in `meta.json`.

## v1.37.6 (2026-11-20)

- The sign-in page lists what an account gives you: your own overview, draw notifications, following players and clubs, EloStonk, ideas and reporting mistakes about yourself. It also says it's free, needs no password and can be deleted at any time. (It no longer promises a tournament calendar, which there isn't.)
- Signed out, you're shown what an account is for in a few more places: a card at the bottom of the front page, "Is this you?" on player pages, draw notifications on tournaments still to be played, and "Sign in" written out on the header's account button (on screens wider than a phone).
- The header's links are grouped, to make room: Players (rankings, head to head, upsets) and Teams (clubs, Eliteserien, team matches) open a list of their pages, beside Tournaments and EloStonk. The menu lists them under the same headings. The search and the header's buttons are evenly spaced.
- Links all over the site behave the same on hover: a line grows under them from left to right. The same goes for what opens or switches something (the header's groups, questions that open, sort buttons, rounds that unfold). On a name with a logo or a tag beside it ("Beta"), the line goes under the name only. Links in running text stay faintly underlined so they're seen as links, with the full line growing over it.

## v1.37.5 (2026-11-20)

- EloStonk leagues: click a league to open it. It shows every member's squad in the round that last locked (from Friday 14:00 the new round's, before it last week's), ranked by its points, then the league's tables, its most picked players, its members and the invite link. The back button takes you back to your leagues.
- The list of leagues is shorter: each league with its members, your place in its table and who won its last round.

## v1.37.4 (2026-11-20)

- Eliteserien marks upsets by the same rule as the team match pages, so a tie is an upset in both places or in neither: won by a team that had less than a 30% chance with the lineups played. The results no longer judge it on the chances the night before, and the seasons in review no longer count matches left unplayed in a play-off tie.
- Eliteserien's biggest upsets of the season are the matches marked as upsets on the team match pages (won with less than an even chance, between settled players), smallest chance first.

## v1.37.3 (2026-11-20)

- EloStonk: a squad can have at most 2 players from one club, and needs at least one man and one woman. The squad picker shows what to fix, and players from a club you already have 2 from can't be added. Squads saved before keep playing until you change them.
- EloStonk leagues: each league shows who won its last round, its season table with the rounds each member won, each round's table, the members' squads, and the league's most picked players this round.
- EloStonk: your rounds show your best, worst and average round this season, a chart of your season rank after each round, and your rank in each round. Open a round to see your squad beside the team of the round: the best squad anyone could have picked within the rules.
- EloStonk statistics show the team of the round.

## v1.37.2 (2026-11-20)

- Draw notifications come as soon as the pipeline has published a new draw, also after a run in the day, instead of waiting for the night.
- EloStonk: with "Only players with an upcoming tournament" on, the players are grouped by the week they play in, this weekend first, then next weekend and so on, each with that week's tournament.

## v1.37.1 (2026-11-19)

- EloStonk: the nightly import of the pickable players and their points works again, and the leaderboards, statistics and leagues' tables read what the game's database now works out ahead (pipeline and database had come apart).

## v1.37.0 (2026-11-19)

- New accounts get a short welcome right after they're made: choose who you are among the players (or skip it, if you're not a player), turn on notifications for your tournament draws, follow players by name, and pick your first EloStonk squad. Every step can be skipped, and all of it can be changed later.
- EloStonk is marked as beta in the header and the menu.
- EloStonk: inactive players can be picked too, as long as they're 18 or older and rated in singles, doubles and mixed.
- EloStonk: when a squad has players who can't be picked, the warning names them, and they're marked in red in the squad, so you can see which to swap out.
- EloStonk: a round now locks at 14:00 on its Friday instead of at midnight, so you can change your squad until Friday afternoon. That Friday's matches still count in the new round, and the round's squads and picks are shown right after the lock.

## v1.36.2 (2026-11-19)

- Your account's recent weeks show how far each rating really moved: in doubles with the pull towards your singles rating, and at the minimum rating (a loss there moves nothing), where it used to add up only the matches' own changes.
- Your account's season in review lists your 3 most frequent partners that season, beside your 3 most played opponents.
- Your account's next tournament shows your record against each player in your group, when you last met, and their form over the last 4 weeks.
- A new "Where you stand" part on your account: your rank in each discipline, the players just above and below you, your rank in your club, how many points to the next class, and how many EloStonk squads picked you.
- Your account's season in review shows your close matches and your tournaments that season, with how far you got in each event.
- Your account's career shows your close matches, your partner chemistry (how you do with each partner against what your ratings predict) and where you're strongest: team matches or tournaments, and each tournament class.
- Development: `pnpm dev` serves the site over https (`https://localhost:3000`), as the live site does.

## v1.36.1 (2026-11-19)

- EloStonk's player list shows each player's own three disciplines first (a woman's singles, doubles and mixed before a men's singles rating she may also have); points still count from every discipline they play.

## v1.36.0 (2026-11-19)

- Notifications: turn them on in your account (Settings) and get one on your phone when a tournament draw on Elodrop includes you, as soon as it's published, with your events and groups. On Android straight from the site; on iPhone in the installed app (Add to Home Screen).

## v1.35.3 (2026-11-19)

- For running the site: the traffic watch's setup asks for a Vercel token scoped to the team; a token scoped to the project alone can't read the traffic, so every run failed.

## v1.35.2 (2026-11-19)

- For running the site: a data file whose download breaks off (a reset connection) or that the data bucket fails to send is tried again, up to 3 times, so one dropped connection no longer fails a deploy.

## v1.35.1 (2026-11-19)

- EloStonk's leaderboards are updated once a week (Monday mornings, with the weekend's results) and its statistics every morning, and say so; a leaderboard shows the top 100 and your own place below them.
- The players to pick from load faster: a smaller file, read straight from the data bucket.
- Nicknames are now usernames: one word of 3–20 letters, digits, \_ . or -, unique, and changeable once every 30 days (the first change after signing up is free, and capitals can change any time).
- A rude username can be hidden from the leaderboards and ideas, and names with blocked words are refused for leagues too.

## v1.35.0 (2026-11-18)

- EloStonk, a fantasy game on Elo ratings: pick 5 players (18 or older), make one your captain, and score each round from how much better than expected they play: a win at a 20 % chance is +80, a win at 90 % +10, a loss at 90 % −90, and the captain counts twice. A round runs Friday to Thursday and locks at the start of its Friday; your squad carries over until you change it.
- Find players by name or club, by gender and discipline, sorted by form, last round, rating or how many picked them, with each player's points in the last 8 rounds, and a filter for players drawn in an upcoming tournament.
- Leaderboards for the season, each round and all time, with anyone's squad a click away; leagues of your own, joined by an invite link; and each round's statistics: the most picked and captained players, the best picks and the best players nobody picked.
- For running the site: the game's players and points are exported with the rest of the data (`elostonk/`), and Supabase imports them every night from the data bucket, so it needs no new secrets.

## v1.34.0 (2026-11-18)

- Accounts: sign in with a code sent to your email (or with Google), from 15 years old, with a quick check that you're not a bot. Every page stays open to everyone; an account adds things for you only.
- Follow players and clubs with the star on their page. The front page then gets a Following card: you and the players you follow, with their singles, doubles and mixed ratings and last week's change. Your account page lists them all, with a cross to stop following each.
- "This is me" on your account page: pick yourself among the players. Only you see it: your player page is marked "You", and your rating is on the front page.
- My Elodrop: your account page opens on an overview of your own numbers, once you've said who you are: your next tournament as soon as its draw is out (your events, partner, seed, your group with your chance against each, your chance to win and your draw luck), your last weeks of matches, each season in review (record, as the underdog, in deciding sets, ratings, partners and opponents) and your career and form (your last 10, streaks, your most frequent doubles and mixed partners, and your nemeses). A season's badges are shown with their art.
- Ideas: a new page to vote for what Elodrop does next, and, with an account a week old, to suggest ideas. Suggestions are read before they're shown, with the nickname of who sent them, and you can let Elodrop email you to talk an idea through.
- Report a mistake about yourself (your club, a match that isn't yours, a missing tournament, a duplicate of you, your birth year) from your own player page, once your account is a month old. Reports are checked by hand.
- Privacy: a new page on what an account keeps, why and for how long. You can delete your account and everything in it from your account page at any time (under Danger zone).
- For running the site: the accounts are in Supabase (free tier; `supabase/` has the database and its rules) and are off until its keys are set. The overview is the one new cost on Vercel: a few function runs a day for each member at most.

## v1.33.0 (2026-11-18)

- For running the site: a traffic watch (a GitHub workflow every 3 hours) finds scrapers that open uncached pages by the hundred without ever running the site's script, challenges their networks in Vercel's firewall and opens an issue for each; closing the issue lets the network in again, and networks quiet for 30 days are let go on their own. It also keeps a per-IP rate limit on full page loads and warns in an issue when ISR writes jump far above the week's.

## v1.32.0 (2026-11-16)

- Dark mode: a new colour theme, Lights out, pitch black for OLED screens, with soft cream text, light blue links and chart colours chosen for black (still easy to tell apart with colour blindness).
- Automatic, the new default in the menu's colour themes: Yinyang when your device is in light mode, Lights out when it's in dark mode, switching along with it. A theme you've picked yourself stays as it is.
- Black-and-white club logos turn white in Lights out, so they don't disappear on black.
- For editors: club logos and badge art have an "Invert in dark mode" box in the Studio, for images that are black on a transparent background.

## v1.31.2 (2026-11-16)

- Eliteserien: the line under the title counts all the season's regular-season ties ("12 of 28", not "12 of 16"), and a round with ties still to play no longer shows as finished after its first day. In the play-offs, semi-finals already played stay in the brackets.

## v1.31.1 (2026-11-16)

- The site's name is written Elodrop, with a capital E, everywhere: the logo, page titles, link previews, the app and the texts.

## v1.31.0 (2026-11-16)

- New pages: About Elodrop (who's behind it, why and how it began) and Help & support (common questions, how to report a mistake, contact, and ways to support the site), in the menu and the footer once they're published. Their parts move in as you scroll: titles rise in, numbers count up, answers slide open.
- How it works, Achievements and What's new move a little too: the title rises in, and the parts fade up as you scroll to them.
- For editors: the two pages are written in the Studio, with a preview beside the editor that follows the draft as you type.

## v1.30.0 (2026-11-16)

- The app opens with a startup screen: the Elodrop mark draws itself, the shuttle drops into place and the screen lifts away (about a second, once each time you open the app; not on the website).
- Installing the app is easier to find: a download button in the header, beside the search and the menu, where your browser can install it. The install buttons in the menu and the footer have a download icon too.

## v1.29.0 (2026-11-16)

- Elodrop can be installed as an app: "Install the app" in the menu and the footer (on Android and in Chrome and Edge), or on iPhone how to add it to the home screen. It opens in its own window, without the browser's bars, on the front page in your language.
- The phone's bars around the page (in the browser and in the app) are no longer orange: they take the header's and footer's colour in each colour theme.
- The header stays at the top while you scroll. On phones it slides away as you scroll down and comes back as you scroll up, and the search is tucked behind a search button beside the menu. Table headings, tabs and other headings that stick to the top now stick just below it.

## v1.28.12 (2026-11-16)

- Player pages: a "Show details" button beside the badges (under them on phones) makes it clear they open, and opens them.
- Division pages: clicking a team in the standings or the power ranking shows just that team's team matches (click it again for all), and on smaller screens scrolls down to them.
- Division pages: between 1024 and 1280px wide, the tables no longer lie over the team matches; they now sit above them until the screen is wide enough for both side by side.
- Team match pages show the hand corrections the ratings already used: a match that never happened is shown as not played, with each side's chance as for other matches not played, and no longer counts in the score. OSI–Klemetsrud (22 March 2026) is now 1–8: its 1st women's doubles, entered as 21-19 21-19, was never played and is no longer rated.

## v1.28.11 (2026-11-14)

- Page titles no longer hyphenate long words in odd places on phones: a long word now breaks only where it's been marked by hand ("Turnerings-trekninger", "badminton-rangering").

## v1.28.10 (2026-11-14)

- Norwegian: "lagkamper" is now "lagspill": the menu item and the team match pages' titles are "Lagspill", as are Eliteserien's headings and the page descriptions. One is still "en lagkamp", and "lagkampene" stays.

## v1.28.9 (2026-11-13)

- Only the search engines (Google, Bing, DuckDuckGo, Apple) and link previews are let in by robots.txt; every other crawler is asked to stay out, instead of only the ones named. SEO tools and new AI crawlers are kept out before their first sweep of the site, not after: AhrefsBot fetched 18,000 pages in a week.

## v1.28.8 (2026-11-11)

- The upsets link to where they happened: the tournament's class page when the tournament has a page on the site, or the team match. In the week's cards and in the year's list of each week's biggest upset.
- The upsets carousel's dots wrap onto a second line on the narrowest phones, instead of making the page scroll sideways.

## v1.28.7 (2026-11-11)

- The nightly refresh of what changed in the Studio (clubs, badges, halls) shows a warning on the pipeline's run when it can't run, instead of being skipped silently: it and the tournament import were skipped because the pipeline had no Sanity project id.

## v1.28.6 (2026-11-11)

- New tournaments get their organiser from Cup2000 the night their draw comes in, so they reach the Studio with their club (and its hall, where the club has one) filled in, ready to check and approve. Before, every tournament since late October came in without one.
- A failed or skipped import of the tournaments into the Studio now shows as a warning on the pipeline's run, instead of passing silently (Polarcirkel Cup 2026 was missing from the Studio, and has been added).

## v1.28.5 (2026-11-11)

- Results that come late are picked up. When a tournament's results reach badmintonportalen or Cup2000 days or weeks after it ended, for some classes only (Bygdø Høsttreff's singles came 10 days later), they're rated and shown once they're there. Until then, a class with results on one of them is rated from it.
- A tournament that has ended with classes still without results has a "Results missing" tag in the list and on its page, and a dot on those classes' buttons.
- The tournament list shows the tournaments being played on their own, above the upcoming ones.
- A class where two players who both withdrew never played each other now counts as played, with its winner and in how the predictions turned out: 10 classes this season, so Bygdø Høsttreff shows its favourites winning 15 of 23 classes, not 14 of 22.
- Long words in page headings ("Turneringstrekninger") no longer make the page scroll sideways on the narrowest phones.

## v1.28.4 (2026-11-10)

- More buttons keep the page where it was instead of jumping back to the top: a tournament's classes and disciplines, the earlier and later week and the years on the upsets page, and the seasons in Eliteserien's season reviews.

## v1.28.3 (2026-11-10)

- Switching a list with its buttons (the discipline, men or women, all players or juniors on the rankings, the discipline on the club rankings, the "show inactive players" box, the season and division pickers on the team match pages) keeps the page where it was, instead of jumping back to the top.
- The footer says "© 2026 Elodrop. All rights reserved.", the years running on from the launch with each new year's release, and that the club logos belong to the clubs and some achievement badges are, for now, drawn parodies of memes.

## v1.28.2 (2026-11-10)

- Eliteserien on mobile: the Teams tab no longer makes the whole page scroll sideways. The head-to-head table scrolls in its own box again, as it did before the new page.
- The Chances tab's table of final places scrolls the same way, each chance on one line, instead of breaking "97 %" in two.
- The later ties on the Table tab are grouped by time under each day (the days in two columns on wide screens), with the chances as a bar between the two teams (the numbers show on hover). Each tie fits on one line on a phone.
- The next day's ties and the later ones use the same chance bar as the team match pages.
- The status at the top before the season says just "Before the season", with the first day (in Lillerunden) on the line under it, instead of the date twice.
- In Norwegian, a percentage never breaks between the number and the "%" anywhere on the site.

## v1.28.1 (2026-11-10)

- Fixed the nightly refresh of the site failing on the files of the doubles disciplines (`junior/mensDoubles.json` and the like): their names have capitals, which the site refused as not data files. The run's refresh-pending mark makes the next run refresh everything, so the pages left stale catch up then.

## v1.28.0 (2026-11-10)

- The Eliteserien page follows the season as it's played, updated each night after a day of play, in tabs (kept in the address):
  - **Table**: the table so far, with a forecast of the rest from playing the season 20,000 times with each team's best lineup now: expected points and the chances of the top 4, the title, 7th (qualification) and 8th (relegation), with the change since the day before. Then the next day's ties with their chances and what's at stake for each team, and the ties after them from badmintonportalen's schedule;
  - **Play-offs**: the most likely pairings, then the real ones and their results;
  - **Chances**: a team's chances after every tie on the site's chart (pick the team; the detail box names each tie, the days along the bottom), and the chance of each final place;
  - **Results**: with the chance the winner had the night before, and the upsets;
  - **Players**: the season's players against expectation, and the biggest upsets;
  - **Teams**: head to head, and each team's lineups and players.
- The outcomes have their own colours throughout: green for the title, blue for the top 4 (also the edge of places 1–4 in the table), yellow for 7th and red for 8th.
- The site's line chart can show points by name (days instead of weeks) and chances from 0% to 100%.
- The forecast follows the play-off rule: a player who played no match for the team in Lillerunden or Storrunden can't play in the play-offs. Each team's players show their Eliteserien matches and who still has to play, and a team's play-off lineup is shown when the rule changes it.
- The page links to the official table on the team match pages, and its how-it-works is folded at the bottom.
- The forecast before the season is kept, to compare with how it ends.
- The Eliteserien pipeline steps run only when new Eliteserien results (or its scripts) come in, so the page is refreshed only then.

## v1.27.7 (2026-11-10)

- The team match pages can show one team's team matches. On a division's page, a team dropdown next to the season and division narrows its rounds to that team's matches and marks the team in the standings and the power ranking. The team is kept in the address (`?team=…`), so a link opens it. The weekend pages have a search for a team or club, as in the rankings, narrowing the weekend's list as you type. Both filter what the page already has, so they cost nothing extra to serve.

## v1.27.6 (2026-11-10)

- Club pages have the rankings' "Show inactive players": each discipline's list can also show the club's players who haven't played in the last 12 months, in grey with the month they last played, in rating order among the ranked ones. Also for a discipline with no ranked players. It's kept in the address (`?inactive=true`) for every discipline at once, so a link can open it. The inactive players load when it's switched on, so the page itself stays as light as before.

## v1.27.5 (2026-11-10)

- The rankings and a club's players are divided by class: in rating order, each class starts with a header with its ratings ("Class A · 1,450–1,799"). In the rankings it stays in view under the table's header while its players scroll past. It replaces the class column and the badge under the rating on phones.

## v1.27.4 (2026-11-10)

- Player pages are about a third lighter: the matches of the other disciplines, and the highlights after "Biggest wins", load when their tab is opened instead of coming with the page, and each match row's markup is a third smaller (same look). A player page is stored again whenever the player's data changes, so this cuts what each of those writes costs.
- The rankings show each player's class on phones too, under the rating, where the class column doesn't fit.

## v1.27.3 (2026-11-10)

- Google's image crawler is asked to leave the link preview pictures alone (about 10,000 a day, each one drawn and stored again). Link previews in chats and social media, and Google's web search, are unaffected.
- A player's link preview shows the day of their last match instead of the day of the last data update, so the picture is only redrawn when the player's own data changes, not after every nightly run.

## v1.27.2 (2026-11-10)

- Exa's and Amazon's AI search crawlers (ExaSearchBot, ExaUser, Amzn-SearchBot) are now asked to stay away, like the other AI crawlers. Exa alone opened about 81,000 pages in a week, each one rebuilt and stored again in the site's cache. Search engines (Google, Bing) and link previews are unaffected.

## v1.27.1 (2026-11-10)

- After each nightly update, only the pages whose data changed are rebuilt: the pages of players who played or moved, the rankings, the season's tournaments and so on. Old team matches, finished tournaments and the pages of players whose numbers didn't change stay as they are. Before, every update rebuilt every page as it was next visited, and search engines visit nearly all of them, which made the site's cache writes many times what was needed.
- Pages are no longer rebuilt every day by time alone, only when their data changes.
- The footer's "Updated" time and the badges' "Held by … players" are loaded in the page, so they don't tie every page to data that changes every night.
- Club, badge and hall changes in the Studio show after the next night's run, which refreshes each kind once if it changed (a badge change used to rebuild every player page at once, a hall every team match page). A tournament's approval still shows at once, and the nightly run catches one the Studio's call missed. To show a change right away, refresh it by hand (see `README.md`).
- If refreshing the site fails after a run's upload, the next run refreshes everything, so no page is left with old data.
- `refresh-site.mjs` refreshes the files an upload changed, and `sanity-revisions.mjs` tells what changed in the Studio.

## v1.27.0 (2026-11-10)

- Every rating now has a class, as in the official senior classes: E (elite), A, B, C or D. It's from the rating, not ranking points, so it shows the class you play like. Player pages show it under each discipline's rating, and the rankings have a class column.
- Each class starts about one standard deviation above the next, with the same cut-offs in every discipline (E from 1800, A 1450, B 1125, C 775), so a rating means the same class everywhere: E is roughly the top 2% of active players, A the next 6%, B 17%, C 39% and D the rest. The rankings page explains it under the heading, as does "How does Elodrop work?". The cut-offs are set at the start of each season, so your class only changes with your own rating.
- `node class-cutoffs.mjs` works out the cut-offs from the latest ratings.

## v1.26.3 (2026-11-08)

- Player pages show each discipline's best rank, and the month it was first reached, under the peak rating.
- Pages show new results on the first visit after an update: before, the first visit could show the old page and only a refresh showed the new one.
- Peak ratings and best ranks leave out the 2013/14 and 2014/15 seasons, the ratings' warm-up, when ratings hadn't settled and far fewer players were ranked. Peak ratings are lower for some players who played then.

## v1.26.2 (2026-11-06)

- A drawn match in a team match (1-1 in sets, in leagues that play two sets) shows its score, with a "Draw" label where upsets have theirs, instead of "Not played". Its rating changes were already counted and shown.

## v1.26.1 (2026-11-06)

- Team matches outside Eliteserien decided by a golden set now show it, and their win chance counts it, as Eliteserien's do (e.g. Norborg–Trondheim in the 2024/25 play-off of 1. divisjon Midt-Norge). A few team matches change whether they count as upsets.
- A team match's golden set shows its players' ratings and each side's chance of winning it. Because it's a single set, the chance is closer to even than a whole match's would be. The team match's win chance now uses this chance for the golden set.
- Matches in a team match that weren't played (walkovers, no result) show each side's chance from the ratings when both sides are known. They still don't count towards the team match's chance or expected score.
- The biggest upsets page explains what a rating "certain to within ±250" means, and that the uncertainty grows while a player isn't playing.
- `fetch-league.mjs --golden` adds the golden sets of ties saved before they were fetched, one request per tie; the nightly run does it once.

## v1.26.0 (2026-11-06)

- A division's page shows each group's official standings, from badmintonportalen, above its power ranking. Each team shows its place, team matches played, won, drawn and lost, matches and sets won and lost, and table points. badmintonportalen's dashed line, which usually marks the places going through to the playoffs, is kept. Eliteserien's knockout playoffs show their final places.
- The pipeline fetches each league group's standings with its team matches; `fetch-league.mjs --standings` adds them to groups saved before, one request per group.

## v1.25.2 (2026-11-06)

- On a phone, the achievements page lists an achievement's levels with the level's name and how many players have it on separate lines.

## v1.25.1 (2026-11-05)

- Achievements are called "prestasjoner" in Norwegian (were "bragder").
- An achievement can be left off the achievements page with a switch in the Studio; players who have it still show it on their pages.
- On the achievements page, an achievement with levels shows their art stacked like a pile of medals: step through the levels with the arrows, a click on the pile or a level in its list.
- "Klasse" instead of "øvelse" for a discipline in the Norwegian text about achievements.

## v1.25.0 (2026-11-05)

- Players earn achievements ("bragder" in Norwegian). They show as small badges under the player's name. Clicking one opens it in full, with how many players hold it, and the player's others below it, the rarest first, each with its art, what it's for and where it was earned:
  - **Oooh baby a triple!**: won singles, doubles and mixed doubles at the same tournament.
  - **National Champion**: won an event at the senior national championships (NM). One badge, with the years won ("2015–2019, 2021").
  - **Breaking the barrier**: won the week's biggest upset.
  - **Team match hero**: won your match as the underdog for a team that won its team match as the underdog, in Eliteserien, 1. or 2. divisjon, from 2015/16.
  - **On fire**: 20 or 30 matches won in a row in one discipline: the longest streak ever, with its discipline and the dates it ran.
  - **Iron player**: 500 or 1,000 rated matches.
  - **Three-set thriller**: 50 or 100 matches won in three sets.
  - One given by hand, for the site's creator.
- A new Achievements page (in the menu, and linked from a player's achievements) lists every achievement, the rarest first: how many players have earned it and what share of all rated players that is, how many reached each level, and the latest to earn it.
- Sections that fold open (the tables by season, "show all", the explanations) now slide open and closed smoothly instead of jumping, in Chrome and Edge (other browsers open them at once as before, or fade them in). Not with reduced motion.
- Achievements cover every result since 2013. Their titles, descriptions and art are edited in the Studio (Badges), in Norwegian and English, with their own for each level if wanted. A milestone's levels are set in the Studio too (a new level, say 2,000 matches, is just a new entry there), and new achievements given by hand need no change to the site.

## v1.24.11 (2026-11-05)

- Pages show their content straight away instead of a loading text first. Most pages used to paint "Laster …" and swap the content in a moment later, which delayed it on phones and made the footer jump. This covers the rankings, Eliteserien, the tournaments, players, clubs, team matches, upsets and the front page's cards. On a slow phone the content now shows about 0.7 seconds sooner.
- An address that doesn't exist (a player, club or ranking list) now answers "not found" (404) to search engines too, not just on the page.
- The page's styles come with the page itself, so it can paint without waiting for a separate stylesheet.
- The strongest clubs lists are much lighter to load: the table's rows are sent once, as data, instead of twice. Screen readers no longer read each club's name twice (its logo's and its own).
- The text no longer jumps when the site's fonts arrive. A page shows its fonts from the start, or, on the odd first visit where they're late, keeps the fallback font until the next page.
- Links and buttons that were too small or too close to tap reliably have more room: the leaders on the front page, the dots under the upsets carousel, and the players' clubs in the upset cards and the Eliteserien season reviews.
- Team match pages tell search engines when the match ends (the event data's end date, which Google asks of sports events): 2 hours after the start from the 2026/27 season, when sets went to 15 points, and 3 hours after it in earlier seasons, when they went to 21. A match whose start time isn't known ends the day it's played.

## v1.24.10 (2026-11-04)

- On the team match pages, the second dropdown now picks a division, listed under its region (the national ones first), instead of a weekend. Each region's heading stays at the top of the list while you scroll through its divisions.
- A weekend's team matches keep their division and group heading ("2. divisjon · Grunnspill") at the top of the page while you scroll through them. It's also on each division's page, to go straight to the season's other divisions. Weekend pages still open from their links.

## v1.24.9 (2026-11-04)

- Links are prefetched when you point at, tab to or touch them, not as soon as they scroll into view, so pages with hundreds of player links no longer make the server render pages nobody opens.
- A push to `main` that changes only the pipeline no longer deploys the site.

## v1.24.8 (2026-11-04)

- Changes in the Studio refresh only the pages that show them, instead of the whole site: approving a tournament refreshes just its own pages, a hall (or a club's home halls) the tournament and team match pages. This cuts Vercel's ISR writes for a publish from thousands to tens. The Sanity webhook needs the projection given in README.md to tell home halls apart from other club changes.
- Other club changes (a new logo, a renamed club) show after the next full nightly run (Saturday to Monday, a night with new results, or a run started by hand), which refreshes every page anyway, instead of rewriting every page at once.

## v1.24.7 (2026-11-04)

- Links keep the discipline you're looking at. A player in the mixed doubles ranking opens on their mixed doubles tab, and a club in the women's singles club ranking opens on its women's singles tab. The same goes for a club's players, the counted players in the club rankings, a player's opponents and partners, rivals (on the discipline you met in most), team matches, upsets, tournament events, Eliteserien lineups and the home page. Head to head links open on the match's discipline too.
- In the combined rankings, each discipline's rating links to the player's page on that discipline.

## v1.24.6 (2026-11-04)

- Breadcrumbs are separated by › instead of /, which seasons use ("25/26").

## v1.24.5 (2026-11-04)

- Junior and senior team matches are apart. The team matches pages show the senior leagues; a Seniors / Juniors (U13–U19) toggle leads to the junior leagues at /team-matches/junior, each with its own seasons, weekends and divisions. The toggle keeps the season or weekend you're on where the other has it.
- An old weekend or season link that only has the other age group's team matches leads there. A junior division's and team match's breadcrumbs go back to the junior pages.

## v1.24.4 (2026-11-04)

- Players on the same rating no longer swap places from week to week, showing a move up or down that didn't happen. Last week's ranks were worked out from ratings rounded to whole points, so players on the same rounded rating were put in no particular order. All rankings (also the weekly rank history and the junior rankings) now order players by their exact rating, then by the most matches played, then by name.

## v1.24.3 (2026-11-04)

- The combined rankings (all players and juniors) and the combined club ranking show the score gained or lost since last week beside each score, and can be sorted by it like the other rankings: a click on the ± header sorts by the biggest gain, again by the biggest loss, again back to rank order.
- That change comes from the player's or club's own ratings only. Others moving, starting or stopping shows in the rank movement, not as a change in score.

## v1.24.2 (2026-11-04)

- The "Biggest rival" box on the player page has tabs for singles and doubles rivals, beside the rivals over all disciplines together. Doubles counts men's, women's and mixed doubles together. A tab is left out when it would show the same rivals as all disciplines.

## v1.24.1 (2026-11-04)

- Publishing an approved tournament in the Studio adds its hall to the organiser's home halls, if it isn't there yet (after the ones it has, so the club's default stays first).

## v1.24.0 (2026-11-04)

- Tournaments in the Studio: each night, this season's tournaments with a published programme are added to Sanity with their organiser (the club recognised from Cup2000's organiser) and hall (that club's first home hall). The Studio lists the ones needing a look (organiser not recognised, no hall, or a hall without an address) and the ones not approved yet. Once approved, a tournament's search engine data uses the organiser and hall given there; until then, the guess. The nightly run needs a `SANITY_WRITE_TOKEN` secret and a `SANITY_PROJECT_ID` variable in GitHub; locally: `pnpm --filter web import-tournaments`.
- An approved tournament's page shows its hall and address under the dates, with a map pin, linking to it on Google Maps.
- Links that leave Elodrop (badmintonportalen, Cup2000, club websites, the maps, the code on GitHub) have an arrow-out icon after them.
- Link underlines sit a little further below the text.
- Fixed: extra spaces typed in the Studio (at the start or end of a field, or two in a row) no longer reach the site, so a club's short name with one still links the club to its ratings (Oslofjorden Badmintonkrets had a double space). The Studio warns about such spaces in the clubs' and halls' fields.
- Clubs can have several home halls in Sanity ("Home halls"); the first is the default hall for its tournaments.
- Search engines: a team match's hall is only the one badmintonportalen gives for it. When none is given, the home team's club's home hall is no longer used, since team matches are played where the teams gather that weekend, not at the home team's hall.
- `import-venues` moves each club's old single home hall to its home halls.

## v1.23.0 (2026-11-03)

- Link previews for head to head: a shared comparison of two players or two pairs shows who's in it, in its title and in a preview image with their record against each other (H2H) and a bar of each side's chance of winning now, as on the page (in singles for two players, in their doubles discipline for two pairs), instead of the general head to head preview. X, LinkedIn, Slack, Discord and the other link preview bots may now open head to head pages; search engines are still kept off them (a page for every pair).
- Link previews for team matches: a preview image with the teams, the division and day, the result (and whether it was an upset) and a bar of the chances before (home win, draw, away win) with the lineups played, as on the page.
- Share buttons (open the preview image, share or copy the link) on the front page and on club, tournament, team match and head to head pages, as on player pages.
- A player's preview image says which day its ratings are from ("Ratinger per 2. nov. 2026", as on the head to head previews) and shows at most three disciplines, their own gender's, without the ratings a woman has in the men's lists.
- A club's preview image shows its rank in all five disciplines it's ranked in (it stopped at four, leaving out mixed doubles).
- Discord shows shared links with the Elodrop orange, and phones' browsers colour their bar with it.
- Search results and link previews say "badminton" for the clubs: a club page is titled "Alta: badmintonklubb" ("Alta: badminton club" in English) and its description starts with "Badmintonklubben Alta", and the strongest clubs lists are "Sterkeste badmintonklubber".
- Search results say "badminton" for the players too: a player page is titled "Markus Barth: badmintonspiller" ("Markus Barth: badminton player") and its description starts with "Badmintonspilleren Markus Barth".
- Search engines: the sitemap now lists every team match weekend and every team match, so they're found without going through the division pages, and gives each page the day it last changed (a player's last match, a tournament's last update, the day of a team match) instead of the same date for every page. An English club page's structured data gives the English page's address (it gave the Norwegian one).
- Search engines: tournaments and team matches are described as sports events with their organiser, their hall and a description and picture, and team matches with their two teams, for Google's event results. The halls and their addresses are kept in Sanity (Venues, and each club's home hall), and team matches now have their hall and arranging club from badmintonportalen.

## v1.22.3 (2026-11-03)

- The site's types are checked with TypeScript 7, the new native compiler, before every build: the whole site in under a second (TypeScript 6 took about 6). A type error now stops the build before it starts. Locally: `pnpm --filter web typecheck`. Next.js and the linter keep using TypeScript 6's interface until TypeScript 7 has one.

## v1.22.2 (2026-11-03)

- The site and the nightly pipeline run on Node.js 26 (the current LTS, supported until April 2029), installed with pnpm 12 and type-checked with TypeScript 6. Nothing changes on the site; the pipeline's ratings come out the same. To run it locally, use Node.js 26 (on Linux it needs `libatomic1`; `.nvmrc` picks it with `nvm use`) and pnpm 12, installed with `npm install -g pnpm@12.17.0` now that Node.js no longer ships Corepack; the README's setup steps say how.

## v1.22.1 (2026-11-03)

- Fixed: the site failed to deploy when its data was from before the team match divisions (until the next nightly data run). Team matches now show without the division list and links until the divisions are in the data.

## v1.22.0 (2026-11-03)

- Team matches are now organised by division: each season lists its divisions by region (the national ones first, junior series marked with their age group), and each division has its own page with every round's team matches. The weekend picker is still there, and each group in a weekend links to its division.
- Power rankings: every division page ranks each group's teams by the players who played for them that season, as expected matches won per team match with each team's best lineup, next to the matches each team actually won, with a note on how it's worked out. The ratings are from the week of the group's last team match, so earlier seasons show how strong the squads were by the end.
- Player pages: two icon buttons on the club's line, under the player's name: one that opens the page's link preview image and one that shares the page (the phone's share menu, or the link copied on a computer).
- Club pages: the players table can be sorted by matches played, most first, with a click on the Matches header, as in the rankings.
- Eliteserien: the note under a team's players only explains ≈ (an estimated rating) when one of the team's players has one.
- Easier reading: the longer explanations around the site (team matches, upsets, Eliteserien and its season reviews, tournaments' draw luck, combined rankings, a player's ranking history, the score calculator and How it works) are split into short paragraphs and lists, with the key terms in bold. The power ranking's "how it's worked out" note is a list of its steps.
- Phones: the team match pages, the division pages and Eliteserien's tables fit a 375 px screen (iPhone SE) without scrolling sideways. Combined teams' names ("Lambertseter/Frogner") break after the slash instead of mid-word.
- Fixed: Eliteserien's team player lists showed the women first; they now show the men first, then the women, each by singles rating, as the note under them says.

## v1.21.3 (2026-11-02)

- Fixed: the Sanity Studio at /studio could show the site's "Out!" page, because the Studio's own page data was sent to the Norwegian pages' not-found page.

## v1.21.2 (2026-11-02)

- Search finds names spelled another way or with a typo: Christian and Kristian, Alexander and Aleksander, Flaten for Flåtten, "barht" for Barth, "kristiansnad" for Kristiansand. Exact matches come first, then the close ones, in the search bar and in the head to head player picker.

## v1.21.1 (2026-11-02)

- Search: hovering over a result highlights it, the same as moving to it with the arrow keys, in the search bar and in the head to head player picker.

## v1.21.0 (2026-11-02)

- Team matches: a new page with every league team match, week by week, from Eliteserien down to the junior series, since 2013. Pick a season and then one of its team match weekends (with how many team matches each had) to see that week's team matches, grouped by division, with the result and their upsets. "Team matches" is in the menu.
- A page for each team match: the result, each team's chance of winning with the lineups they played, and every match with its score, the players' ratings before it and what they gained or lost, the home side's win chance and a head to head link.
- Upsets in team matches: a team match is labelled an upset when the winner had less than a 30% chance with the lineups played, and a match when it was won with less than an even chance between settled players (as on the upsets page).
- League matches on player pages and the results in Eliteserien's seasons in review link to their team match.

## v1.20.1 (2026-11-02)

- Biggest upsets: the table of each week's biggest upset shows the week number ("Week 41", "W41" on phones) instead of the week's Monday. Hover over it to see the week's dates.
- What's new: on phones, the date that stays at the top while you scroll now has a thin line under it.

## v1.20.0 (2026-11-02)

- Head to head: a calculator of what a match would do to the ratings, under "What would a match do?" in each discipline. Type in a score, up to three sets, to see the winner, each player's points gained or lost and their new rating. Close matches move fewer points and big wins more, as in the real ratings. It's in the singles tabs of the players' head to head, and in the pairs' head to head when all four players are different, where each pair's change is shared between the partners as in the real ratings. Rated as a top-level match between clubs in the same region.

## v1.19.7 (2026-10-30)

- Fixed: security warnings from `pnpm audit` in the Sanity command-line tools, by moving js-yaml, smol-toml, uuid and undici to patched versions. `pnpm audit` now reports no known vulnerabilities.

## v1.19.6 (2026-10-30)

- Labels such as "New", "Improved", seeds and "Withdrew" are set in the monospace font, like version numbers.
- Fixed: the colour theme you picked could switch back to black and white when you went to another page.
- Fixed: labels beside a name (such as "Not played" on the tournament list, or a loan in Eliteserien) sat a little below the middle of the line.

## v1.19.5 (2026-10-30)

- The site's text is set in Redaction, a serif typeface, instead of Geist. So are the preview pictures shown when a link to the site is shared.

## v1.19.4 (2026-10-30)

- A player's rating graphs no longer stop at their last match in a discipline: the line carries on at the rating they ended on until they go inactive there (12 months without playing), like the ranking graph.

## v1.19.3 (2026-10-29)

- Clicking the logo (or any link to the front page) in Norwegian showed the "Out!" page instead of the front page. It goes to the front page again.

## v1.19.2 (2026-10-29)

- A few things are hidden around the site. Happy hunting.
- An address that doesn't exist (a mistyped link) shows the site's own page, with the menu and search, instead of a plain "404".
- Head to head no longer has a "Swap" button, which only flipped the two sides.

## v1.19.1 (2026-10-28)

- A tournament's events that aren't played yet show their favourite where a finished event shows its winner: the player or pair with the best chance of winning with the draw as it is (and with a fair draw), which isn't always the highest rated. When it isn't, it says who is rated higher.
- A tournament summary's lists (surprising winners, luckiest and unluckiest draws) are numbered, so their order is clear in two columns.
- Why a tournament wasn't played is shown in the page's language: "Avlyst i siste liten på grunn av landesorg etter Kongens død" for MAHI Sports Open in Norwegian. The pipeline now writes a reason code (`kingMourning`, `cancelled`) instead of English text; the site still reads the English text in data exported before.
- Eliteserien 2026/2027: three players on the federation's list are now found despite their names there: Filip Isdahl-Larsen and Léonard Thor Achaz Grøndahl (Klemetsrud, misspelt on the list) and Hege Leirud (Frogner, listed under her former name, Rikheim). They show with their ratings instead of as unrated.
- Switching language on head to head no longer leads to a missing page, and keeps the players you compared: elodrop.no/head-to-head/doubles?a1=…&b2=… opens elodrop.no/en/head-to-head/doubles?a1=…&b2=…, and back.
- Head to head is called "head to head" in Norwegian too, instead of "innbyrdes", and "H2H" in the short links next to a rival and an upset.
- The Norwegian text says "prediksjon" (predikert tabell, hvordan prediksjonene gikk) instead of "spådom".
- A finished tournament is "ferdigspilt" in Norwegian ("Ferdigspilt", "Klasser ferdigspilt"), not just "spilt".
- "What's new" is "Hva er nytt?" in Norwegian, not "Nytt".
- Mixed doubles is "Mixdouble" in Norwegian (and "mix" for short), not "Mixed double".

## v1.19.0 (2026-10-28)

- Elodrop is in Norwegian: every page, at the same addresses as before (elodrop.no/rankings, elodrop.no/players/…), with numbers and dates written the Norwegian way ("2 646", "31. okt. 2026"). The English site is under /en (elodrop.no/en/rankings), and the menu switches between Norsk and English on the same page.
- Search engines get both languages: each page names its Norwegian and English version, and the sitemap lists both.
- The "What's new" page and a few Eliteserien notes from the data are still in English.

## v1.18.0 (2026-10-28)

- Links to Elodrop show a preview when shared (Facebook, Messenger, Slack, X and others): a player's card has their club and rating and rank in each discipline, a club's its logo and rank in each discipline, a tournament's its dates and number of events and entries, and every other page the site's card.
- Every page has its own description for search results, written from its data: a player's ratings and ranks, a club's full name and region, a tournament's dates. Search engines and AI answer engines also get each page's canonical address and what it's about as structured data: players, clubs, tournaments, the breadcrumbs, and the questions "How does Elodrop work?" answers.
- Clearer titles for search results: "Men's singles badminton rankings, Norway" instead of "Men's singles", and the front page's "Elodrop · Elo ratings and rankings for Norwegian badminton". The rankings pages' heading is "Norwegian badminton rankings".
- The search bar and the head-to-head player search answer as you type: everything they search is loaded once, when you first click a search field, and searched in your browser instead of asking the server on every keystroke.
- Club logos load at the size they're shown (and as WebP or AVIF) instead of the full upload: the 150 logos on the rankings page went from about 13 MB to about 0.1 MB. Logos in the long ranking and draw lists load only when scrolled to.
- The search fields (the search bar, the head-to-head player search and the rankings' search) share the site's magnifying glass, and clear with a cross drawn like the site's other icons instead of the browser's own.
- Vercel Speed Insights on the site's pages: how fast pages load for real visitors (Core Web Vitals), page by page.
- The rankings choose men (♂) or women (♀) first, then the discipline: Singles, Doubles, Mixed doubles or Combined. Women's mixed doubles and combined lists are one click away, like the men's, instead of behind a separate switch on the men's lists. Switching between men and women keeps the discipline (and the inactive players or juniors).
- A player's page sits under the rankings in the breadcrumbs: Home / Rankings / the player.
- The ranking lists show their first 100 players at once and the rest as you scroll, instead of building all of them (up to 2,000 rows) before the page can be used: the rankings page is about a tenth of the size. The search above the table still finds every player.
- robots.txt keeps out more AI crawlers: AI search and assistants fetching pages for their users (ChatGPT, Claude, Perplexity, Mistral and more), Meta's, DuckDuckGo's and You.com's, and more dataset crawlers.
- A sitemap (/sitemap.xml, linked from robots.txt) lists every page search engines should find: the rankings, clubs, tournaments, Eliteserien, upsets and every player, rebuilt with each data update.

## v1.17.3 (2026-10-27)

- A player whose name in a tournament's draw differs from the one on badmintonportalen can now be identified by hand (`pipeline/identities.txt`, which keeps names out of the repository by storing a hash). A player listed under another name in Sandefjord Ranking U17\*AB and ÅlesundCupen 2026 now shows with her rating there instead of an estimate.

## v1.17.2 (2026-10-27)

- A doubles match in a player's match list now shows the pull towards their singles that followed it ("−13.6 to singles"), below the match's own change, and the rating after includes it. Until their 200th doubles match, a player's doubles rating moves a little towards the level their singles gives after every match, so the matches didn't add up to the rating or to the rating change in a tournament's winner box.

## v1.17.1 (2026-10-27)

- A finished event's winner box keeps half the width when there's no final or no score to show next to it, instead of stretching across the page.
- A rating change that rounds to zero shows as ±0.0 (or ±0), not +0.0 or −0.0.

## v1.17.0 (2026-10-27)

- What if an Eliteserien tie were 10 matches instead of 8? A new page, /eliteserien/ten-matches, adds a 3rd men's singles and a 2nd men's doubles to every tie of this season, with the same players and rules, and compares it with today's format: the predicted table in both, how each team's points and places change, head to head with the change in every pairing, and each team's strongest lineup of 10 with who plays what. Haugerud's list has too few men for 10 matches, so one player is added to Haugerud for the test, as the page says at the top. Linked from the Eliteserien page and found in the search.

## v1.16.1 (2026-10-27)

- The rankings and the strongest clubs can be sorted by the biggest gain or loss since last week: click the ± column's header.
- A finished tournament event shows its winner in a box of its own, and in events with a final, the final's score with the winner and the runner-up.

## v1.16.0 (2026-10-27)

- Junior rankings (U19): a ranking for every discipline of everyone born in 2008 or later, rated from matches in junior classes and junior leagues only. Switch between all players and juniors at the top of the rankings.
- Combined rankings for men and for women, for everyone and for juniors: singles, doubles and mixed doubles together. Everyone ranked in at least two of the three is listed, so doubles specialists are ranked too: a discipline they no longer play counts with their rating from when they last played it, and one they never played as an adult as their weaker one. Each list shows the player's rating and rank in every discipline and their matches, and can be sorted by matches.
- Player pages show the player's birth year.
- Top ratings decay again while a player is away: after a year without playing a discipline, the part of the rating above 1850 halves every 2 years. Ratings at or below 1850 never change while away, since most players come back as good as before; top players come back a little worse.

## v1.15.2 (2026-10-26)

- The comparison with the official ranking is up to date (41,290 games, Elo's favourite won 76.7% against 64.3%), on the How it works page and in the pipeline's README. It now also reports the games between established players (20+ rated games each), where Elo's favourite won 78.5%.

## v1.15.1 (2026-10-26)

- Club pages: hovering a week on a discipline's strength history now also lists the players (or pairs) counted for the club's strength that week, best first, with any places the club couldn't fill.

## v1.15.0 (2026-10-26)

- A page on how Elodrop works: /how-it-works explains how the ratings are calculated, in plain words anyone can follow, from where a new player starts to doubles, rankings and the rest of the site. Flip the "I'm a big nerd" switch for the formulas, parameters and tests under each part (a link with ?nerd=1 opens them). A "Try it" box shows two players' chances and what a win would be worth as you drag their ratings, and a chart shows how the ratings spread over the players in each discipline, the ranked players or everyone ever rated, against a normal distribution with the same average and spread (the ratings lean towards the bottom, with a long tail of strong players).
- A What's new page: /whats-new is this changelog made readable, a timeline by day with new features and improvements marked, and the versions before the launch folded away.
- Both pages are on the front page, each with a card (what a win is worth for the favourite and the underdog, and the three newest updates), in the header's menu at every screen size, under "About Elodrop", and in the footer, with the current version beside What's new.

## v1.14.0 (2026-10-26)

- New rating calculation, which predicts results clearly better: in the 2025/26 and 2026/27 seasons, about 28 thousandths better in log loss in singles and 63 in doubles, and better in every season since 2017/18 and at every level. The rankings are also steadier from week to week.
  - Lower classes count more than before. No junior class counts more than U19 A, which counts like SEN B (it counted more than SEN A before), and the junior weight is ×1.5 up to that.
  - A doubles rating now also follows the player's singles rating: for their first 200 doubles matches, each match moves it a little towards what their singles rating suggests. New doubles players start closer to their singles level too.
  - Ratings no longer decay while a player is away. Players who haven't played for 12 months are still left out of the rankings.
  - Players from foreign clubs start a little higher, games between regions count ×1.5 (×2 before), and very one-sided and very close matches move ratings a little less.
- New rating scale: a new top-level player starts at 1150 (1500 before), and the best players are now around 2650, in singles and in doubles. Doubles ratings are on a scale like singles', and a pair plays at the average of its players' ratings (the sum before). No rating goes below 400 (550 in doubles). The scale on its own doesn't change rankings or win chances.
- Tournament draw luck and the Eliteserien seasons in review are worked out again with the new ratings, and the seasons in review are now redone on every full nightly rebuild.
- Pipeline: a benchmark of rating settings (`pipeline/benchmark.mjs`, results in `pipeline/BENCHMARK.md`), with intervals, every season since 2017/18, calibration and rank stability; `compare-ranking.mjs` runs again.

## v1.13.1 (2026-10-24)

- Chart colours that colour-blind readers can tell apart, in every theme: the five disciplines' colours are now distinct from each other in any combination (before, men's singles and men's doubles looked alike with red-green colour blindness in Totebag and All England), and every chart colour has at least 3:1 contrast on its theme's cards. The front page's cards use the same colours, with head to head's in its two sides' colours, so neighbouring cards never look alike.

## v1.13.0 (2026-10-24)

- A front page: what Elodrop is, and a card for each part of the site with a live glimpse of it: the number one in each ranking, the strongest clubs, the predicted Eliteserien table, the week's biggest upset, the next tournament's luckiest draw and the season's favourites, and the top two men head to head.
- The rankings moved to /rankings (men's singles; the other lists as before). Old links to /rankings/men and /ranking go there, and every ranking list has a heading and a short introduction.

## v1.12.0 (2026-10-24)

- Ratings follow a tournament weekend day by day: the matches played on Friday are in the ratings, rankings, player and club pages the next morning, and so on through the weekend. Until a tournament has ended and its results are on badmintonportalen, they're taken from its draw on Cup2000; the final results from badmintonportalen then replace them. A match with a player who can't be identified from the draw waits for the final results.
- A tournament fetched from badmintonportalen before its results are there is fetched again each night for a week, instead of being kept without results.
- A tournament's draw luck is locked when it starts: the players' ratings, the seeds, the chances and the luck stay as they were before the first match, instead of being worked out again every night as the results came in. Only the results, and the luck from withdrawals on top, are added after that.

## v1.11.0 (2026-10-22)

- Icons instead of text symbols: the sort and rank-movement arrows, the search field's magnifier, the "show inactive players" tick, and a chevron on the sections that open (such as "Rating by season") instead of the browser's own triangle.
- The site's text is in translation files (one per area of the site), ready for a Norwegian version.
- Cleaner code: components grouped by area, shared building blocks (sections, cards, link tabs, badges, stat tiles) and helpers (formatting, URLs) used throughout instead of copies, and the data, utilities and types in folders of their own. The pages look and behave as before.
- Small text fixes on the way: counts of one in the singular ("+1 point", "1 player"), a proper minus sign on the strongest clubs' combined scores, and chances near zero shown as "<1%" in Eliteserien's predicted table.

## v1.10.0 (2026-10-21)

- Colour themes, chosen in the header's menu and remembered in the browser: "Yinyang", today's black and white (the default); "Totebag", light cream with dark olive text and court-green links; and "All England", the All England Open's grey courts. Every text colour passes WCAG AA contrast in each theme, and the chart lines are checked to stay apart for colour-blind readers.
- A menu button in the header: the site's links on phones, tablets and small laptops (below 1280 px), and the colour theme everywhere. On phones it opens as a panel under the header, from tablets as a dropdown; it closes on a link, Escape or a tap outside. On phones the header keeps to one line with the search below it, and tablets give the search more room.
- Eliteserien's head-to-head table spans the full width, and its colours follow the theme; the cells are now light enough for dark text to read on every one (the deepest used white text at about 2:1).

## v1.9.0 (2026-10-21)

- A logo: a drop shot. One line runs across like a rating graph that drops and recovers, its dip the feathers of a shuttlecock falling cork first, with the cork in orange, the one accent colour.
- The header shows the logo leading into the name; on a page load the line draws itself and the cork drops in (not with reduced motion).
- The site's own icon in browser tabs, bookmarks and on phone home screens, replacing the default Next.js icon. The 16 px tab icon is drawn on the pixel grid, so it stays sharp.
- `pnpm --filter web make-icons` renders every icon from the logo (`web/lib/logo.ts`).

## v1.8.0 (2026-10-21)

- Breadcrumbs above the title on every page below the front page (such as Home / Clubs / Kristiansand, or Home / Tournaments / Mossetreffen), instead of a single "← Rankings" or "← Clubs" link: each step links back, and the trail wraps on phones.
- The strongest clubs in one discipline (such as /clubs/strongest/mixedDoubles) lead back to all clubs, where they used to link to that discipline's player ranking.

## v1.7.0 (2026-10-21)

- A thin bar along the top of the page while the next page loads, so a tap or click visibly did something (especially on phones). It only appears when loading takes more than a moment, and fills and fades once the page is there; searches show it too.

## v1.6.0 (2026-10-21)

- Draw luck follows NBF's seeding rules: the fair draw seeds by the official ranking list valid the Wednesday after registration closed (a pair has the sum of its players' points; no points, no seed), with 2, 4, 8, 16 or 32 seeds by the number of entries, also in group events (at most one per group, as the organisers' draws show). Seed 1 goes to the top, seed 2 to the bottom, seeds 3–4 to the second and third quarters and 5–8 into the eighths, as the rules say. A seed the organiser placed elsewhere, or left out, now counts as luck. Before, the seeds were the strongest by our ratings, kept where the organiser put them. The ranking list is settled when a tournament's draw is first published, so later lists don't change its seeds.
- Seeded players and pairs are marked with their seed number on the tournament pages (hover for their ranking points), and each event says which ranking list it's seeded by.
- Classes without an official ranking (such as U11) are still seeded by rating.

## v1.5.1 (2026-10-21)

- Charts' detail box lists the lines from highest to lowest (on ranking charts: the best rank first), and glides smoothly as it moves and as the lines change order.

## v1.5.0 (2026-10-21)

- The week's 10 biggest upsets on the upsets page are a carousel: one card at a time on phones, two on tablets and three on desktop. Swipe or drag it, or use the arrows, which move one card at a time; the dots show and jump to each position.
- A reusable carousel component (Embla).

## v1.4.12 (2026-10-21)

- Fixed: club and player names were broken in the middle of a word in tables on tablets and smaller laptops (such as the combined club ranking at 1024 px). Names now only break inside a word on phones, where there's no other way to fit.

## v1.4.11 (2026-10-21)

- Club logos without their transparent margins, so they line up and fill their space: `pnpm --filter web trim-logos` saves each logo's visible part as its crop in Sanity, and the site shows the logos cropped (Sanity's image servers do the cropping).
- The Studio's crop tool for club logos, to adjust a crop by hand (the script leaves those alone).

## v1.4.10 (2026-10-19)

- The nightly pipeline fetches only what can have changed: team matches only for groups with a tie due (by date, up to 14 days late), tournament results only once a tournament's end date has passed, the official ranking only Wednesday to Friday and only when a new list is out, and the player register on Mondays. A quiet weekday night fetches in about a minute and a half instead of five.
- Raw files are kept between runs, so finished history isn't downloaded again every night.

## v1.4.9 (2026-10-19)

- Fixed: the nightly pipeline stopped when downloading tournament draws, which needed the ratings before they were calculated (since v1.4.4).

## v1.4.8 (2026-10-19)

- Fixed: the pipeline stopped at its Node.js setup after the update to setup-node v5, which looked for pnpm to cache packages the pipeline doesn't use.

## v1.4.7 (2026-10-19)

- Fixed: a tournament's final results (and how the predictions turned out) reached its draw page only with the next Sunday's rescan, a week later. Nightly runs now also fetch tournaments that ended in the last week, once more after they ended, so a Sunday tournament is complete after Monday's run.

## v1.4.6 (2026-10-19)

- Fixed: the changelog check on pull requests could fail although the PR added its entry; it now compares the PR's own commits and lists the files it saw.
- GitHub Actions updated (checkout and setup-node v5), ahead of Node.js 20 being retired on GitHub's runners.

## v1.4.5 (2026-10-19)

- The upsets table fits phones: one player per line (club and rating change after the name, wrapping together), "beat" between the sides, and on phones the chance under the event instead of in a column of its own.

## v1.4.4 (2026-10-19)

- The nightly pipeline only rebuilds what's needed: on nights with nothing new it stops after fetching (no uploads, the site keeps its cache), and a new tournament draw on a weekday updates just the tournament pages. Full rebuilds on Saturday, Sunday and Monday nights, and whenever results arrive, including team results registered late.
- The site can refresh one area of its data (such as the tournaments) without the rest.

## v1.4.3 (2026-10-19)

- Fixed: the change since last week (rating, strength and rank arrows) was empty every Monday until new matches. It now shows the newest weekend's results against the week before: building up over Saturday and Sunday, and staying until the next weekend starts.

## v1.4.2 (2026-10-19)

- Club pages: the discipline tabs stick to the top while scrolling, as on player pages.
- A thin line under the sticky discipline tabs while they're stuck, separating them from the content scrolling underneath.

## v1.4.1 (2026-10-19)

- Fixed: sliding along a chart while holding stopped after a few weeks on Android (the page took over and scrolled); the page no longer scrolls while holding.
- Fixed: the chart's detail box could end up partly outside the screen; it now always stays inside the chart.
- The detail box shows the week number ("Week 41, 2026") instead of "Week ending 11 Oct 2026" (the date is in its hover text).

## v1.4.0 (2026-10-19)

- Charts work on touch screens: holding a chart shows the values (as hovering does), sliding moves through the weeks, and a tap hides them.
- Player page: rating and ranking history in one "History" box, with a tab each.
- Player page: the discipline tabs stick to the top while scrolling, with the match table's header below them.
- Arrows in links ("Rankings", "Earlier", "Show all" and the like) are SVG icons instead of text characters.

## v1.3.3 (2026-10-18)

- Tournament pages on phones: each class keeps one line, its discipline buttons scrolling sideways, starting with the current one in view.

## v1.3.2 (2026-10-18)

- Every page fits phones down to 375 px wide (iPhone SE), checked in a browser at that width.
- Tournament events on phones: each entry's numbers (group, rating, chances, rounds, luck, result) under its names instead of a table wider than the screen.
- Tighter rankings and club tables on phones; long names may break.
- Head to head: the header cards shrink with long names. Eliteserien: the lineup cards fit.
- Season tables with discipline codes and short seasons ("25/26") on phones; winning margins with wrapping names.

## v1.3.1 (2026-10-18)

- Fixed: played tournaments disappeared from the tournament draws page after a normal nightly run. Their analyses are now kept between runs.

## v1.3.0 (2026-10-18)

- Rankings show the movement since last week: a green or red arrow with the places gained or lost, "–" for no change and a blue dot for new entries, for players and clubs.
- The rating (clubs: strength) gained or lost since last week, in its own column after it.
- Sort the rankings by matches played, and the club rankings by ranked players (click the header; again for rank order).
- Disciplines as MS, WS, MD, WD and XD on phones.
- Sticky table headers in the rankings, club rankings and match tables.
- Match tables fit phones: the win chance under the score, the date over two or three lines.
- The ± range after ratings is no longer shown.
- The front page is just the rankings: no upsets highlight or links below the title (they're in the header).
- Fixed: charts with several lines kept an empty margin on the right; the combined history charts overflowed on phones.

## v1.2.2 (2026-10-18)

- The nightly pipeline runs two hours earlier, at 01:15 UTC.

## v1.2.1 (2026-10-17)

- The footer's "Updated" time is when the pipeline finished building the data, in Norwegian time.

## v1.2.0 (2026-10-17)

- Rivals over all disciplines together, in one "Biggest rival" box on the player page, weighing the number of matches more.
- Every opponent and partner in the match lists with the club they played for at the time; rivals with their current club.
- The upsets table shows club names as well as logos.

## v1.1.8 (2026-10-17)

- Fixed: the pipeline's "refresh the site" step never reached the site (it stopped at the redirect to www) yet passed; it now follows it and fails unless the site confirms.
- `pnpm data:pull` and `pnpm data:pull-raw` copy the live data to a local checkout.

## v1.1.7 (2026-10-17)

- Fixed: team matches weren't rated until the whole league group was finished. Groups still being played are saved with the ties played so far and fetched again every night.

## v1.1.6 (2026-10-17)

- Fixed: the pipeline workflow had never run (an invalid workflow file).
- The nightly run also fetches the player register, the clubs and the official ranking.
- Fewer bucket writes: player files no longer change on every run.
- The footer shows the time as well as the date.

## v1.1.5 (2026-10-17)

- Lighter player pages: only the 20 newest matches per discipline come with the page; "Show all" loads the rest.
- Fixed: player and club pages prerendered at build showed only "Loading…" until the browser filled them in.

## v1.1.4 (2026-10-17)

- Vercel Web Analytics on the site's pages.

## v1.1.3 (2026-10-17)

- Static, cached pages for the strongest clubs (/clubs/strongest/<discipline>), upsets (/upsets/<week or year>) and tournament events and summaries (/tournaments/<id>/<class>/<discipline>, /summary). Old links redirect.
- "Show inactive players" lists the 500 best inactive players, with a link to all of them.

## v1.1.2 (2026-10-17)

- Pages are cached until the nightly data update instead of rendered on every request, to stay within Vercel's free plan.
- The rankings are static pages per list (/rankings/<list>); old /?pool= links redirect.
- robots.txt keeps AI crawlers out, and all crawlers off head to head.

## v1.1.1 (2026-10-17)

- Men's disciplines rank only men and women's only women (women who play men's singles keep their rating there, unranked).

## v1.1.0 (2026-10-17)

- Head to head for doubles pairs: four players, their record and margins, and each pair's chance.
- Head to head compares men and women "just for fun", with a gender gap fitted on women's matches against men.
- Disciplines in head to head follow the players' genders.

## v1.0.1 (2026-10-17)

- Tabs remember their choice in the URL (?discipline=…).
- Dates and times through date-fns; date ranges across months and years read correctly ("30 Sep – 2 Oct 2026").
- New packages: date-fns, nuqs, Embla Carousel, Motion.

## v1.0.0 (2026-10-16): launch

- elodrop.no is live: the site on Vercel, the data on Cloudflare R2, club content in Sanity, updated by a nightly pipeline on GitHub Actions.
- Fixed for the launch: the example environment settings, the club import, and uploads to R2.

## v0.11.0 (2026-10-16)

- The Elodrop website (Next.js): rankings, players, clubs, head to head, Eliteserien, upsets and tournament draws, with the club content in Sanity.
- The pipeline moved into its own repository, with a data export for the site and a nightly workflow.

## v0.10.5 (2026-10-16)

- Matches link to their tournament's draw-luck page.

## v0.10.4 (2026-10-16)

- Cancelled tournaments.

## v0.10.3 (2026-10-16)

- Single-group events and events with two entries.

## v0.10.2 (2026-10-16)

- Withdrawals in the draw simulations.

## v0.10.1 (2026-10-16)

- How the predictions turned out for played tournaments.

## v0.10.0 (2026-10-16)

- Tournament draws and draw luck: each event's draw simulated with the actual and a fair draw.

## v0.9.0 (2026-10-15)

- The biggest upsets of each week.

## v0.8.2 (2026-10-15)

- Winning margins in head to head and the match lists.

## v0.8.1 (2026-10-15)

- Search for clubs and Eliteserien as well as players.

## v0.8.0 (2026-10-15)

- Player search and head to head.

## v0.7.0 (2026-10-15)

- Eliteserien seasons in review.

## v0.6.0 (2026-10-15)

- Eliteserien team strengths.

## v0.5.3 (2026-10-15)

- Club strength as a weighted average of the best players or pairs.

## v0.5.2 (2026-10-15)

- Club pages with strength and rank by season.

## v0.5.1 (2026-10-15)

- Rating and ranking history with a logarithmic rank scale and tables by season.

## v0.5.0 (2026-10-15)

- Match lists with sorting, and highlights: biggest wins, losses, gains and drops.

## v0.4.3 (2026-10-15)

- Doubles ratings start from the singles rating; a junior weight.

## v0.4.2 (2026-10-15)

- Covid-19 adjustment of the activity window and penalties.

## v0.4.1 (2026-10-15)

- Match corrections, and club history.

## v0.4.0 (2026-10-15)

- Doubles and mixed doubles ratings.

## v0.3.0 (2026-10-14)

- The official ranking, for comparison, and club data.

## v0.2.2 (2026-10-14)

- Rankings and rating history.

## v0.2.1 (2026-10-14)

- Players' clubs in the ratings.

## v0.2.0 (2026-10-14)

- Elo ratings from every tournament and league match on badmintonportalen.no, with the rules written down.

## v0.1.0 (2026-10-13)

- Fetching tournament results.
