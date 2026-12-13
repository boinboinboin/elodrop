// One tournament's file (tournaments/<id>.json), for its search (components/tournaments/TournamentSearch.tsx) in local
// development: the site itself reads the file straight from the data bucket (NEXT_PUBLIC_DATA_URL, utils/dataFile.ts),
// so this isn't asked for in production.
import { getTournament } from "@/data/tournaments";
import { parseId } from "@/utils/parse";

export async function GET(_request: Request, { params }: RouteContext<"/api/tournaments/[id]">) {
  const id = parseId((await params).id);
  const tour = id === null ? null : await getTournament(id);
  return tour ? Response.json(tour) : Response.json({ error: "No such tournament" }, { status: 404 });
}
