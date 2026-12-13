// A data file read in the browser: straight from the data bucket (NEXT_PUBLIC_DATA_URL; Cloudflare's traffic from R2 is
// free, so it costs the site nothing), or, without its address (local development), from the site's own route
// (`local`). Each file is fetched once per visit; a failed fetch is tried again on the next ask. For the Following
// card's files (components/account/useFollowed.ts) and a tournament's matches for its search (TournamentSearch).
const files = new Map<string, Promise<unknown>>();

export function loadDataFile<T>(path: string, local: string): Promise<T | null> {
  const url = process.env.NEXT_PUBLIC_DATA_URL ? `${process.env.NEXT_PUBLIC_DATA_URL}/${path}` : local;
  if (!files.has(url))
    files.set(
      url,
      fetch(url)
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => {
          // Tried again on the next ask
          files.delete(url);
          return null;
        }),
    );
  return files.get(url) as Promise<T | null>;
}
