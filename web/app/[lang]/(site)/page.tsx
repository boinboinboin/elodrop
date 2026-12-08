// The front page: what Elodrop is, and a card for each of the site's pages with a live glimpse of it
// (components/home). The rankings, the front page until this one, are at /rankings.
// Fully static: rendered once per data update.
import type { Metadata } from "next";
import { ArrowRight, Instagram } from "@/components/SVG";
import FollowingCard from "@/components/account/FollowingCard";
import SignUpCard from "@/components/account/SignUpCard";
import { HowItWorksGlimpse, WhatsNewGlimpse } from "@/components/home/AboutGlimpses";
import { ClubsGlimpse, EliteserienGlimpse, EloStonkGlimpse, HeadToHeadGlimpse, RankingsGlimpse, TournamentsGlimpse, UpsetsGlimpse } from "@/components/home/Glimpses";
import HomeCard from "@/components/home/HomeCard";
import YearReviewCard from "@/components/home/YearReviewCard";
import JsonLd from "@/components/seo/JsonLd";
import Link from "@/components/ui/Link";
import Section from "@/components/ui/Section";
import ShareButtons from "@/components/ui/ShareButtons";
import { BUTTON, ICON_BUTTON, TEXT_LINK } from "@/components/ui/styles";
import SiteStats from "@/components/content/SiteStats";
import { getSiteNumbers, SITE_NUMBERS } from "@/data/siteNumbers";
import { getYearWaiting } from "@/data/yearInReview";
import { getI18n } from "@/messages/server";
import { ACCOUNTS } from "@/utils/account";
import { PALETTE, SIDE_COLORS } from "@/utils/chart";
import { LAUNCH_YEAR } from "@/utils/changelog";
import { absoluteUrl, pageMetadata } from "@/utils/metadata";
import { INSTAGRAM_URL } from "@/utils/hrefs";
import { hyphenate } from "@/utils/hyphenate";
import { YEAR_REVIEW } from "@/utils/yearInReview";

// Each card's colour: the first five chart colours, which are apart in every pair, and head to head
// its two sides' (the first two), so no card shares a colour with one next to it, in two columns or three. EloStonk,
// last and only where the site has accounts (its page is), the sixth.
const CARDS = [
  { key: "rankings", href: "/rankings", Glimpse: RankingsGlimpse, colors: [PALETTE[0]] },
  { key: "clubs", href: "/clubs", Glimpse: ClubsGlimpse, colors: [PALETTE[1]] },
  { key: "eliteserien", href: "/eliteserien", Glimpse: EliteserienGlimpse, colors: [PALETTE[2]] },
  { key: "upsets", href: "/upsets", Glimpse: UpsetsGlimpse, colors: [PALETTE[3]] },
  { key: "tournaments", href: "/tournaments", Glimpse: TournamentsGlimpse, colors: [PALETTE[4]] },
  { key: "headToHead", href: "/head-to-head", Glimpse: HeadToHeadGlimpse, colors: SIDE_COLORS },
  ...(ACCOUNTS ? ([{ key: "elostonk", href: "/elostonk", Glimpse: EloStonkGlimpse, colors: [PALETTE[5]] }] as const) : []),
] as const;
// The pages about the site, below: colours apart from the cards above them in two columns
const ABOUT_CARDS = [
  { key: "howItWorks", href: "/how-it-works", Glimpse: HowItWorksGlimpse, colors: [PALETTE[2]] },
  { key: "whatsNew", href: "/whats-new", Glimpse: WhatsNewGlimpse, colors: ["var(--color-accent)"] },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await getI18n();
  return pageMetadata(i18n, { title: i18n.t("seo.homeTitle"), description: i18n.t("layout.description"), path: "/", absolute: true });
}

export default async function Home() {
  const i18n = await getI18n();
  const { t, lang, href } = i18n;
  // The year in review's waiting list: its own small file, changed only when the list does
  const [numbers, waiting] = await Promise.all([getSiteNumbers(), getYearWaiting(YEAR_REVIEW.year)]);
  return (
    <>
      <JsonLd
        data={{
          "@type": "WebSite",
          name: t("layout.siteName"),
          url: absoluteUrl(href("/")),
          description: t("layout.description"),
          inLanguage: lang,
          publisher: { "@type": "Organization", name: t("layout.siteName"), url: absoluteUrl(href("/")), logo: absoluteUrl("/apple-icon.png") },
          copyrightHolder: { "@type": "Organization", name: t("layout.siteName") },
          copyrightYear: LAUNCH_YEAR,
        }}
      />
      <Section>
        <h1 className="h1">{hyphenate(t("home.title"))}</h1>
        <p className="text-2xl max-w-3xl mt-2">{t("home.intro")}</p>
        {/* The site's numbers, as on the About page, but still (no count-up: the front page doesn't load the motion
            library) */}
        <SiteStats items={SITE_NUMBERS} numbers={numbers} i18n={i18n} wide className="mt-6" />
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/rankings" className={`${BUTTON} inline-flex items-center gap-2 px-5 py-3 text-lg`}>
            {t("home.toRankings")} <ArrowRight />
          </Link>
          <Link href="/how-it-works" className={TEXT_LINK}>{t("home.howItWorksLink")}</Link>
          {/* The site's preview image and sharing, then its Instagram (an icon button like them), at the end of the row */}
          <div className="ml-auto flex gap-2">
            <ShareButtons path="/" image="/opengraph-image" title={t("seo.homeTitle")} kind="site" />
            <a href={INSTAGRAM_URL} target="_blank" rel="noopener" aria-label={t("common.share.instagram")} title={t("common.share.instagram")} className={ICON_BUTTON}>
              <Instagram className="text-xl" />
            </a>
          </div>
        </div>
      </Section>
      <Section title={t("home.pages")} titleClassName="sr-only">
        {/* The year in review: a countdown until it opens, then a way in (until its card's last day) */}
        <div className="mb-4">
          <YearReviewCard waiting={waiting} />
        </div>
        {/* A signed-in user's players and clubs, filled in the browser (nothing for anyone else) */}
        <FollowingCard />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {CARDS.map(({ key, href, Glimpse, colors }) => (
            <HomeCard key={key} href={href} title={t(`home.${key}.title`)} description={t(`home.${key}.description`)} link={t(`home.${key}.link`)} colors={colors}>
              <Glimpse />
            </HomeCard>
          ))}
        </div>
      </Section>
      <Section title={t("home.about")}>
        <div className="grid gap-4 md:grid-cols-2">
          {ABOUT_CARDS.map(({ key, href, Glimpse, colors }) => (
            <HomeCard key={key} href={href} title={t(`home.${key}.title`)} description={t(`home.${key}.description`)} link={t(`home.${key}.link`)} colors={colors}>
              <Glimpse />
            </HomeCard>
          ))}
        </div>
        {/* For a signed-out visitor: what an account gives you. Last on the page, since it appears only once the
            browser knows, and so moves nothing in view (the signed-in's Following card is at the top) */}
        <SignUpCard />
      </Section>
    </>
  );
}
