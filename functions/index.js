/*
 * Daymark's daily writing reminder.
 *
 * Every 5 minutes this checks each users/{uid}/meta/reminder document:
 *   { enabled, time: "20:00", tz: "America/New_York", lastSent: "YYYY-MM-DD",
 *     devices: { <id>: { endpoint, keys: { p256dh, auth }, label, addedAt } } }
 * Once the reminder time has passed in that time zone, it sends one web push
 * to every device, unless there's already an entry for today. Either way it
 * records today in lastSent so it only acts once a day.
 *
 * The push keys live in the VAPID_KEYS secret (the JSON that
 * `npx web-push generate-vapid-keys --json` prints). See README.
 */
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");
const webpush = require("web-push");

admin.initializeApp();
const VAPID_KEYS = defineSecret("VAPID_KEYS");

// "YYYY-MM-DD" and "HH:MM" for a moment in a time zone.
function localNow(tz, now = new Date()) {
  const parts = {};
  new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(now).forEach(p => { parts[p.type] = p.value; });
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function validTz(tz) {
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch (e) { return false; }
}

exports.dailyReminder = onSchedule({
  schedule: "every 5 minutes",
  region: "us-east1",
  memory: "256MiB",
  maxInstances: 1,
  timeoutSeconds: 60,
  secrets: [VAPID_KEYS]
}, async () => {
  const keys = JSON.parse(VAPID_KEYS.value());
  webpush.setVapidDetails("https://daymark-19a58.firebaseapp.com", keys.publicKey, keys.privateKey);

  const db = admin.firestore();
  // Each user has only a couple of meta documents, so reading them all is cheap.
  const metas = await db.collectionGroup("meta").get();
  for (const doc of metas.docs) {
    if (doc.id !== "reminder") continue;
    const r = doc.data();
    const devices = Object.entries(r.devices || {});
    if (!r.enabled || !devices.length) continue;

    const tz = validTz(r.tz) ? r.tz : "America/New_York";
    const now = localNow(tz);
    if (r.lastSent === now.date || now.time < (r.time || "20:00")) continue;

    const userRef = doc.ref.parent.parent;
    const written = await userRef.collection("entries").where("date", "==", now.date).limit(1).get();
    if (!written.empty) {
      await doc.ref.update({ lastSent: now.date, lastResult: "skipped: already wrote today" });
      continue;
    }

    const payload = JSON.stringify({
      title: "Daymark",
      body: "How was your day? Tap to write today's entry.",
      url: "./?write=1#/calendar"
    });
    let sent = 0;
    const gone = {};
    for (const [id, d] of devices) {
      try {
        await webpush.sendNotification({ endpoint: d.endpoint, keys: d.keys }, payload, { TTL: 3 * 3600, urgency: "normal" });
        sent++;
      } catch (e) {
        // 404/410: the phone dropped this subscription (app deleted, notifications reset).
        if (e.statusCode === 404 || e.statusCode === 410) gone[`devices.${id}`] = admin.firestore.FieldValue.delete();
        logger.warn("Push failed", { uid: userRef.id, device: id, status: e.statusCode, body: e.body });
      }
    }
    await doc.ref.update({ ...gone, lastSent: now.date, lastResult: `sent to ${sent} of ${devices.length} device(s)` });
    logger.info("Reminder", { uid: userRef.id, sent, devices: devices.length });
  }
});
