// An entry's players on the server, in the page's language: EntryNamesView (which the browser uses too) with the text
// read here.
import { getI18n } from "@/messages/server";
import EntryNamesView, { type EntryNamesProps } from "./EntryNamesView";

export default async function EntryNames(props: EntryNamesProps) {
  return <EntryNamesView {...props} i18n={await getI18n()} />;
}
