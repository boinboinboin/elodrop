"use client";

// The rankings' "U19 only" switch: the juniors (under 19 in the season, marked in the rankings by the pipeline) with
// their rating from every match, in the list of everyone. Filtered in the browser, so it adds no pages. The switch is
// in the URL (?u19=true, via nuqs, as the club page's inactive switch), so a link can open it, and the page's links to
// the other lists (U19LinkTabs, U19Link) carry it: it stays on when switching discipline, gender or inactive players,
// as "show inactive players" does by its own link. The pages stay static: only the browser reads the query.
//
// U19Filter holds it for the page (the box sits beside "show inactive players", the table below it), U19Toggle is the
// box, useU19Only what the table filters by. Reading the URL (useSearchParams, under nuqs) can't happen when a page is
// prerendered, so it reads it under its own Suspense boundary: the prerendered HTML shows everyone, and the browser
// then follows the URL.
import { parseAsBoolean, useQueryState } from "nuqs";
import { type ComponentProps, type ReactNode, createContext, Suspense, useContext } from "react";
import CheckToggle from "@/components/ui/CheckToggle";
import Link from "@/components/ui/Link";
import LinkTabs from "@/components/ui/LinkTabs";
import { useI18n } from "@/messages/client";

const PARAM = "u19";
const U19 = createContext<[boolean, (on: boolean) => void]>([false, () => {}]);

export function U19Filter({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={children}>
      <FromUrl>{children}</FromUrl>
    </Suspense>
  );
}

function FromUrl({ children }: { children: ReactNode }) {
  const [on, setOn] = useQueryState(PARAM, parseAsBoolean.withDefault(false).withOptions({ history: "replace", scroll: false, clearOnDefault: true }));
  return <U19.Provider value={[on, (value) => void setOn(value)]}>{children}</U19.Provider>;
}

export function U19Toggle() {
  const { t } = useI18n();
  const [on, setOn] = useContext(U19);
  return (
    <CheckToggle checked={on} onChange={setOn}>
      {t("rankings.u19.only")}
    </CheckToggle>
  );
}

/** Whether only the juniors are shown (false outside a U19Filter) */
export const useU19Only = () => useContext(U19)[0];

/** A link to another list, with the switch kept (?u19=true while it's on) */
const withU19 = (href: string, on: boolean) => (on ? `${href}?${PARAM}=true` : href);

/** LinkTabs between the lists, keeping the switch */
export function U19LinkTabs(props: ComponentProps<typeof LinkTabs>) {
  const [on] = useContext(U19);
  return <LinkTabs {...props} tabs={props.tabs.map((tab) => ({ ...tab, href: withU19(tab.href, on) }))} />;
}

/** A Link to another list, keeping the switch */
export function U19Link({ href, ...props }: ComponentProps<typeof Link> & { href: string }) {
  const [on] = useContext(U19);
  return <Link {...props} href={withU19(href, on)} />;
}
