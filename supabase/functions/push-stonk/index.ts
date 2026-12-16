// push-stonk: EloStonk's reminder (README: "Notifications"). On Thursday at 17:00 in Norway, the day before the round
// locks (Friday 14:00), a member with notifications on gets one if they haven't saved a squad for that round yet but
// saved one for either of the two rounds before it, unless they've turned the reminder off; not before a round without
// play (no tournament or team match: *_stonk_quiet_rounds.sql). Called by the database's
// cron job (push-stonk, in supabase/migrations/*_push_stonk_reminder.sql) at 15:00 and 16:00 UTC on Thursdays, and
// sends only in the one that is 17:00 in Norway; open to anyone (verify_jwt = false), as a call at any other time does
// nothing and a member is reminded once per round.
//
//   1. The members to remind (stonk_reminder_users(), in the database: the rules are there) and their devices.
//   2. One notification on each device, in its language. A device whose subscription is gone (404 or 410) is forgotten.
//   3. A member is marked reminded once a device took it, or when none could (gone); a push service failing (5xx)
//      leaves them for a call later in the same hour (by hand: see the README).
//
// Env: as push-draws (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT; SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).
import { sendPush, type Vapid } from "../_shared/webpush.ts";

const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Set ${name}`);
  return value;
};

/** The day and hour in Norway now: Thursday 17:00 is the reminder's hour */
function osloNow() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  return { weekday: parts.find((p) => p.type === "weekday")?.value, hour: Number(parts.find((p) => p.type === "hour")?.value) };
}

/** The notification: the round locks tomorrow, and last round's squad carries over unless it's changed */
function message(round: string, lang: "nb" | "en") {
  return {
    title: lang === "nb" ? "EloStonk låses i morgen kl. 14" : "EloStonk locks tomorrow at 14:00",
    body: lang === "nb"
      ? "Du har ikke endret laget ditt for neste runde. Gjør du ingenting, følger forrige rundes lag med."
      : "You haven't changed your squad for the next round. If you do nothing, last round's squad carries over.",
    url: lang === "nb" ? "/elostonk" : "/en/elostonk",
    // One per round on a device
    tag: `stonk-${round}`,
  };
}

Deno.serve(async () => {
  const now = osloNow();
  if (now.weekday !== "Thu" || now.hour !== 17) return Response.json({ skipped: "not Thursday 17:00 in Norway" });

  const url = env("SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const vapid: Vapid = { publicKey: env("VAPID_PUBLIC_KEY"), privateKey: env("VAPID_PRIVATE_KEY"), subject: env("VAPID_SUBJECT") };
  const db = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...init.headers } });
    const text = await res.text();
    if (!res.ok) throw new Error(`${path}: ${res.status} ${text}`);
    // Writes answer with an empty body
    return text ? JSON.parse(text) : null;
  };

  // 1. Who, and their devices
  const members: { user_id: string; round: string }[] = await db("rpc/stonk_reminder_users", { method: "POST", body: "{}" });
  if (!members.length) return Response.json({ members: 0 });
  const devices: { id: number; user_id: string; endpoint: string; p256dh: string; auth: string; lang: "nb" | "en" }[] = await db(
    `push_subscriptions?user_id=in.(${members.map((m) => m.user_id).join(",")})&select=id,user_id,endpoint,p256dh,auth,lang`,
  );

  // 2. and 3.
  let sent = 0;
  for (const m of members) {
    let done = false;
    let left = 0;
    for (const d of devices.filter((x) => x.user_id === m.user_id)) {
      const status = await sendPush(d, message(m.round, d.lang), vapid).catch(() => 0);
      if (status >= 200 && status < 300) {
        done = true;
        sent++;
        await db(`push_subscriptions?id=eq.${d.id}`, { method: "PATCH", body: JSON.stringify({ last_sent_at: new Date().toISOString() }) });
      } else if (status === 404 || status === 410) {
        await db(`push_subscriptions?id=eq.${d.id}`, { method: "DELETE" });
      } else left++;
    }
    if (done || left === 0) await db("push_stonk_sent", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ user_id: m.user_id, round: m.round }) });
  }
  return Response.json({ members: members.length, sent });
});
