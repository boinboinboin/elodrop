"use client";

// The account page's content (app/[lang]/(site)/account): by the account's state, signing in, creating the account,
// a new account's first steps (Welcome, right after it's made), or the account in two tabs: Overview (the member's own numbers) and Settings (?tab=settings). Loads the Supabase code on opening (the provider has it already for a signed-in visitor),
// which also finishes a Google sign-in returning here.
// Come from the year in review's prompt (?next=/year/2026/me): once signed in, through a new account's first steps,
// and with a player chosen ("This is me", asked for above the tabs until then), the member is taken back there.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAccount } from "@/components/account/AccountProvider";
import AccountSettings from "@/components/account/AccountSettings";
import CreateProfile from "@/components/account/CreateProfile";
import MeSettings from "@/components/account/MeSettings";
import Overview from "@/components/account/Overview";
import SignIn from "@/components/account/SignIn";
import Welcome from "@/components/account/Welcome";
import Tabs from "@/components/ui/Tabs";
import { useI18n } from "@/messages/client";
import { forgetReturnPath, returnPath } from "@/utils/account";

export default function AccountPage() {
  const { t, href } = useI18n();
  const router = useRouter();
  const { status, profile, load } = useAccount();
  // The account was made on this page just now: its first steps before the tabs
  const [welcome, setWelcome] = useState(false);
  // Where to go back to when done (?next=), read in the browser (the page shows only "Loading" until the account is
  // known there, so the prerendered HTML doesn't depend on it)
  const [next] = useState(() => (typeof window === "undefined" ? null : returnPath()));
  useEffect(() => {
    void load();
  }, [load]);
  const done = status === "ready" && !welcome && profile?.player_id != null;
  useEffect(() => {
    if (!next || !done) return;
    forgetReturnPath();
    router.replace(href(next));
  }, [next, done, router, href]);
  if (status === "off") return <p className="text-gray-700">{t("account.errors.unknown")}</p>;
  if (status === "loading" || (next && done)) return <p className="text-gray-600">{t("common.loading")}</p>;
  if (status === "signedOut") return <SignIn />;
  if (status === "noProfile") return <CreateProfile onCreated={() => setWelcome(true)} />;
  if (welcome) return <Welcome onDone={() => setWelcome(false)} finish={next ? t("account.next.finish") : undefined} />;
  return (
    <>
      {next && (
        <div className="mb-12">
          <p className="text-lg border-l-4 border-black pl-4 mb-6 max-w-3xl">{t("account.next.choose")}</p>
          <MeSettings />
        </div>
      )}
      <AccountTabs />
    </>
  );
}

function AccountTabs() {
  const { t } = useI18n();
  return (
    <Tabs
      label={t("account.tabs.label")}
      param="tab"
      tabs={[
        { id: "overview", label: t("account.tabs.overview"), content: <Overview /> },
        { id: "settings", label: t("account.tabs.settings"), content: <AccountSettings /> },
      ]}
    />
  );
}
