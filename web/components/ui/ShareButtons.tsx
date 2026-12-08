"use client";

// Two icon buttons by a page's title (the front page, players, clubs, tournaments, team matches, head to head): open
// the page's link preview image in a new tab, and share the page (the device's share sheet, or the
// address copied where there's none). `path` and `image` are without the language ("/players/1").
import { Check, Picture, Share } from "@/components/SVG";
import { ICON_BUTTON } from "@/components/ui/styles";
import { useShare } from "@/components/ui/useShare";
import { useI18n } from "@/messages/client";

export type ShareKind = "site" | "player" | "club" | "tournament" | "teamMatch" | "headToHead";

export default function ShareButtons({ path, image, title, kind }: { path: string; image: string; title: string; kind: ShareKind }) {
  const { t, href } = useI18n();
  const { share, copied } = useShare(path, title);

  return (
    <div className="flex gap-2 shrink-0">
      <a href={href(image)} target="_blank" rel="noopener" aria-label={t("common.share.preview")} title={t("common.share.preview")} className={ICON_BUTTON}>
        <Picture className="text-xl" />
      </a>
      <button type="button" onClick={share} aria-label={t(copied ? "common.share.copied" : `common.share.${kind}`)} title={t(copied ? "common.share.copied" : `common.share.${kind}`)} className={ICON_BUTTON}>
        {copied ? <Check className="text-xl" /> : <Share className="text-xl" />}
      </button>
      <span role="status" className="sr-only">{copied ? t("common.share.copied") : ""}</span>
    </div>
  );
}
