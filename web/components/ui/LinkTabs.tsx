// A row of links between related pages (disciplines, views, weeks), as outlined buttons, the
// current one filled black (aria-current="page"). The next page opens where the visitor is, not at
// its top (scroll={false}): it's the same page in another version, and the buttons stay under the pointer. With
// `replace`, it takes the place of this page in the history, so the browser's back button skips the versions seen.
import type { ReactNode } from "react";
import Link from "@/components/ui/Link";
import { toggleClass } from "./styles";

export interface LinkTab {
  key: string;
  href: string;
  label: ReactNode;
}

export default function LinkTabs({
  tabs,
  current,
  label,
  size = "md",
  className = "flex flex-wrap gap-2",
  prefetch,
  replace = false,
}: {
  tabs: LinkTab[];
  current: string | null;
  /** What the links choose, for screen readers ("Discipline") */
  label: string;
  size?: "md" | "sm";
  /** The row's classes (layout and spacing) */
  className?: string;
  prefetch?: boolean;
  replace?: boolean;
}) {
  return (
    <nav className={className} aria-label={label}>
      {tabs.map((tab) => (
        <Link key={tab.key} href={tab.href} prefetch={prefetch} scroll={false} replace={replace} className={toggleClass(tab.key === current, size)} aria-current={tab.key === current ? "page" : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
