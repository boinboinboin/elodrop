"use client";

// A group's matches under its standings (GroupResults), sliding open (SlideDisclosure), and opening by themselves when
// the page's address points at the group (groupHref: from the Following card's draws, the account's next tournament)
// or, for a signed-in member, when the group has their own player or one they follow. Known only in the browser, so the
// page stays the same for everyone.
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useAccount } from "@/components/account/AccountProvider";
import { SlideDisclosure } from "@/components/ui/Motion";

export default function GroupMatches({ summary, anchor, players, children }: { summary: string; anchor: string; players: number[]; children: ReactNode }) {
  const { status, profile, follows } = useAccount();
  const [linked, setLinked] = useState(false);
  // The address's anchor, on arriving and when it changes on the page
  useEffect(() => {
    const check = () => setLinked(window.location.hash === `#${anchor}`);
    check();
    // Again a moment later: arriving by the site's own navigation, the address may change after this mounts
    const later = window.setTimeout(check, 100);
    window.addEventListener("hashchange", check);
    return () => {
      window.clearTimeout(later);
      window.removeEventListener("hashchange", check);
    };
  }, [anchor]);
  const mine = status === "ready" && players.some((id) => id === profile?.player_id || follows.has(`player:${id}`));
  return (
    <SlideDisclosure summary={summary} autoOpen={linked || mine} className="border-t border-gray-100 px-3 py-2" contentClassName="pt-2">
      {children}
    </SlideDisclosure>
  );
}
