// The pipeline's folder (pipeline/, with a slash at the end), for the scripts in its subfolders: what they read
// and write is under it (data/, export/, inputs/: the hand-kept lists, eliteserien/rosters/)
export const PIPELINE = new URL(".", import.meta.url).pathname;
