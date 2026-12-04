# Archive

One-off analyses of the rating data, kept to work on later: one folder each, named for what it shows
(`most-improved-players-by-year/`), with

- `index.py` (or `index.mjs`): the script that makes it, committed. It reads a local pipeline run
  (`pipeline/data`) and writes its results next to itself;
- `index.txt` to read and `index.json` to work with: its results, **not committed**: the repo is public and the
  results often name young players. Run the script again to make them, or keep your own copy. One that is shared
  outside the project also writes `index.xlsx`, with an About sheet that explains it.

## Analyses

- `most-improved-players-by-year/`: the ten most improved men and women of each year since 2009, by combined
  score (average standard score in singles, doubles and mixed doubles) gained over the year. Mostly juniors, so
  not published.
- `top-juniors-by-age-group/`: the top 20 of U17, U15 and U13 in each discipline (boys' and girls' singles and
  doubles, mixed doubles for boys and for girls) and in the combined score, from all their matches (senior and
  junior), with their rank from junior matches only beside it. Children, so not published; shared with the
  association as `index.xlsx`.
