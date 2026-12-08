"use client";

// Sharing a page: the device's share sheet, or the address copied where there's none (`copied` is true for 2 seconds
// after). `path` is without the language ("/players/1"). Used by ShareButtons and the year in review's last slide.
import { useEffect, useState } from "react";
import { useI18n } from "@/messages/client";

export function useShare(path: string, title: string) {
  const { href } = useI18n();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const share = async () => {
    const url = new URL(href(path), window.location.origin).toString();
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // Closed without sharing
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // No clipboard access: nothing to do
    }
  };
  return { share, copied };
}
