# Elodrop racing chart videos

Bar chart race videos of the top 10 in each ranking list, the combined rankings, the juniors (U19) and the
strongest clubs over the whole history (2008 onwards), made with
[Remotion](https://www.remotion.dev) (React rendered to MP4, frame by frame). Not part of the site: nothing here is deployed.

## Once

```sh
npm install
sudo apt install libnss3 libnspr4 libasound2t64   # the libraries Remotion's headless Chrome needs (WSL/Ubuntu)
```

## Making the videos

```sh
(cd ../pipeline && node rating/rate.mjs > /dev/null)   # ratings from the saved data, with the current rules
node export-top10.mjs ../pipeline               # the top-10 CSVs in pipeline/data/racing
node --max-old-space-size=12000 export-races.mjs  # combined, U19 and clubs, week by week (about 2 minutes)
node prepare.mjs                                # those as JSON in public/data, plus club logos and font
npx remotion studio                             # preview and adjust in the browser
npx remotion render men-portrait out/men-portrait.mp4
npx remotion render u19-v2-lines-men-portrait out/u19-v2/u19-v2-lines-men-portrait.mp4
```

`export-races.mjs` makes the races whose lists the pipeline saves for the current week only: it rates every match
again with the pipeline's own functions and ranks each week as `rate.mjs` does (the players active at the end of the
week, by gender), then the combined, U19 and club lists from those. It checks itself against what `rate.mjs` saved
(every player's weekly ranks and every club's weekly strength must be the same), so run it on the data `rate.mjs` just
used. The week shown last is the current lists on the site.

Compositions: `<race>-portrait` (1080×1920, Reels/TikTok/Shorts) and `<race>-landscape` (1920×1080), for the races
(`src/Race.tsx`, `RACES`):
- the ranking lists `men`, `women`, `mensDoubles`, `womensDoubles`, `mixedDoubles-men` and `mixedDoubles-women`
- `combined-men` and `combined-women`: the combined ranking (single, double and mixed doubles), its score with two
  decimals; only changes of 0,05 or more show beside it, as the scores move a little every week with the field
- `u19-<list>` and `u19-combined-men`/`-women`: the juniors (U19), as the site's "U19 only" box: the ranking lists and
  the combined ranking of everyone (every match rated), with only those under 19 in the season. The header shows the
  birth years ranked: from July each year the oldest drop out, and fade where they stood
- `clubs-<pool>` (`men`, `women`, `mensDoubles`, `womensDoubles`, `mixedDoubles`) and `clubs-combined`: the strongest
  clubs, by club strength (combined: the average standard score in all five pools), every club, also those since
  closed

The club races also come as **v2**, portrait only, with who makes up each club's strength:
- `clubs-v2-lines-<pool>-portrait` (`src/LineRace.tsx`): a line race. The clubs' strength over the last three years (the
  window scrolls with the week shown, fixed while the first three years fill it), each line ending in its club's logo,
  and under it the top 10 as a list with the players or pairs counted in each club's strength that week (surnames, a
  pair joined by "/": "Flåtten/J. Østhassel · Bøhn/Marum · S. Østhassel/Smith"). `clubs-v2-lines-combined-portrait`
  shows each club's rank in the five pools instead ("HS 2 · DS 1 · HD 1 · DD 1 · MD 1").
- `clubs-v2-bars-<pool>-portrait`: the bar race with the players counted on a second line in each bar, cut short with
  … on the shorter bars.

The U19 races come as line races too, portrait only (`u19-v2-lines-<list>-portrait`), each line ending in the player's
first initial and surname in its colour ("M. Barth"), the list with each player's club, and the birth years ranked under
the title, with `<list>` one of `men`, `women`, `mensDoubles`, `womensDoubles`, `mixedDoubles-men`, `mixedDoubles-women`,
`combined-men` and `combined-women`. Beside each player's rating, the seasons they have left as a junior ("2 år igjen", and
"siste år" in red in the season starting the year they turn 18), styled as the site's tags (`Badge`, in the site's
monospace font, Geist Mono: `fonts/GeistMono-latin.woff2`, copied in by `prepare.mjs`). In the doubles races the list also shows each
player's most common partner in the discipline in the 12 months up to the week shown, with their matches together
("Sotra · med B. Hus (15)"), and in the combined races each player's place among the race's players in their three disciplines ("DS 1 · DD 1 ·
MD 3", – where not ranked), as the combined club race shows the clubs'. `export-races.mjs` saves them in the races'
JSON as `partners` and `poolRanks` (with `poolLabels`), and each player's birth year as `born`.

`export-races.mjs` saves what they need in the club races' JSON: `contributors` (each club's players or pairs counted,
as periods `[firstWeek, [[id], [id, id], ...]]`, from the same `clubStrength` result as its strength) with `names`, and
for the combined race `poolRanks` (its rank in men's, women's singles, men's, women's doubles and mixed doubles, as
periods `[firstWeek, ranks]`). Rendering them:

```sh
for pool in men women mensDoubles womensDoubles mixedDoubles combined; do
  npx remotion render clubs-v2-lines-$pool-portrait out/clubs-v2/clubs-v2-lines-$pool-portrait.mp4
done
```

```sh
for list in men women mensDoubles womensDoubles mixedDoubles-men mixedDoubles-women combined-men combined-women; do
  npx remotion render u19-v2-lines-$list-portrait out/u19-v2/u19-v2-lines-$list-portrait.mp4
done
```

A player who leaves a list altogether (aged out, or not played for 12 months) fades out where they stood; one who
drops below 10th slides down out of view.

Props (in the studio, or `--props='{"from":"2015-07-01","framesPerWeek":4}'` on render):
- `from`: the first week shown (default 2009-09-01, autumn 2009; the months before 2008-09 are chaotic as players get their first ratings)
- `framesPerWeek`: speed, at 30 fps (default 5: a week in about 0.17 s, about 2¾ minutes in all)

It opens with a title card (`src/TitleCard.tsx`, about 3 seconds): the installed app's logo animation
(`web/components/layout/AppSplash.tsx`, rebuilt frame by frame in `src/Logo.tsx`), the list's name, what it shows and the
years, before the card slides up and away, uncovering the race's first week. Places and ratings glide from week to week,
and each gain or loss shows beside the rating for a moment. At the end the race settles, the final standings hold for 5
seconds, and it fades into the logo animation again with the site's name and address (`src/Outro.tsx`). A video at
the defaults renders in about 1½ minutes.

The GPU doesn't help: the default (software) renderer is the fastest. The frames are flat shapes and text, cheap to draw
without a GPU, and with one every frame has to be copied back from it for the screenshot. Measured on 600 frames:
- Windows, Chrome for Testing with `--gl=angle` on the RTX 4050 (Chrome needs "High performance" in Windows' graphics
  settings, or it takes the integrated Intel GPU): 88 s, against 31 s with the default renderer.
- WSL: Ubuntu's Mesa has no Vulkan driver for WSL's GPU (`--gl=vulkan` falls back to software: 66 s against 20 s), and
  headless Chrome can't use its OpenGL driver (`--gl=angle-egl`: no EGL display).

The CSVs: `top10-long.csv` (one row per player per week), `top10-<list>-wide.csv` (one row per player, a column per
week, blank while inactive) and `top10-players.csv` (everyone who has been in a top 10).
