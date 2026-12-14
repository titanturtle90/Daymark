/*
 * Daily reminder: a push notification at a set time (8 PM by default),
 * skipped on days that already have an entry. The sending is done by the
 * dailyReminder function in functions/index.js; this file signs the phone
 * up for pushes and stores the choice in users/{uid}/meta/reminder.
 *
 * iPhone only allows web push for apps opened from the Home Screen
 * (iOS 16.4 or later).
 */
(function (App) {
  "use strict";

  const DEFAULT_TIME = "20:00";
  let state = null; // the reminder document, once loaded

  const key = () => window.DAYMARK_PUSH_KEY || null;
  const doc = () => firebase.firestore().collection("users").doc(App.store.user.uid).collection("meta").doc("reminder");
  const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York"; } catch (e) { return "America/New_York"; } };

  // A short id for this phone's push address, so each device is stored once.
  function deviceId(endpoint) {
    let h = 5381;
    for (let i = 0; i < endpoint.length; i++) h = ((h * 33) ^ endpoint.charCodeAt(i)) >>> 0;
    return "d" + h.toString(36);
  }

  function keyBytes(b64) {
    const s = (b64 + "=".repeat((4 - b64.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/");
    return Uint8Array.from(atob(s), c => c.charCodeAt(0));
  }

  const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

  // What Settings should show: "local" | "unconfigured" | "install" | "unsupported" | "blocked" | "ready"
  function availability() {
    if (App.store.mode !== "cloud") return "local";
    if (!key()) return "unconfigured";
    if (!pushSupported()) return App.isIOS() && !App.isStandalone() ? "install" : "unsupported";
    if (Notification.permission === "denied") return "blocked";
    return "ready";
  }

  async function subscription(create) {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub && create) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key()) });
    return sub;
  }

  function deviceRecord(sub) {
    const j = sub.toJSON();
    return { endpoint: j.endpoint, keys: j.keys, label: App.isIOS() ? "iPhone" : (navigator.platform || "browser"), addedAt: new Date().toISOString() };
  }

  const reminder = {
    DEFAULT_TIME,
    availability,
    get state() { return state; },
    // Is this phone signed up and the reminder on?
    get onHere() {
      return !!(state && state.enabled && state.thisDevice && Notification.permission === "granted");
    },

    async load() {
      if (availability() === "local" || availability() === "unconfigured") return (state = null);
      const snap = await doc().get().catch(() => null);
      const data = (snap && snap.exists && snap.data()) || {};
      let thisDevice = false;
      if (pushSupported() && Notification.permission === "granted") {
        const sub = await subscription(false).catch(() => null);
        thisDevice = !!(sub && data.devices && data.devices[deviceId(sub.endpoint)]);
      }
      state = { enabled: !!data.enabled, time: data.time || DEFAULT_TIME, lastSent: data.lastSent || null, thisDevice };
      return state;
    },

    // Must be called straight from a tap: iPhone only shows the permission prompt then.
    async enable(time) {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") throw new Error(perm === "denied" ? "blocked" : "not-allowed");
      const sub = await subscription(true);
      await doc().set({
        enabled: true, time: time || DEFAULT_TIME, tz: tz(),
        devices: { [deviceId(sub.endpoint)]: deviceRecord(sub) }
      }, { merge: true });
      state = { ...(state || {}), enabled: true, time: time || DEFAULT_TIME, thisDevice: true };
    },

    async disable() {
      const update = { enabled: false };
      const sub = pushSupported() ? await subscription(false).catch(() => null) : null;
      if (sub) {
        update.devices = { [deviceId(sub.endpoint)]: firebase.firestore.FieldValue.delete() };
        await sub.unsubscribe().catch(() => {});
      }
      await doc().set(update, { merge: true });
      state = { ...(state || {}), enabled: false, thisDevice: false };
    },

    async setTime(time) {
      // Moving the time later than now allows another reminder today, even if
      // today's was already handled; moving it earlier never repeats one.
      const patch = { time, tz: tz() };
      if (time > App.nowTime()) patch.lastSent = firebase.firestore.FieldValue.delete();
      await doc().set(patch, { merge: true });
      state = { ...(state || {}), time };
    },

    // On each open: keep this phone's push address and time zone up to date
    // (iPhone can replace the address after an update).
    async refresh() {
      try {
        if (availability() !== "ready" || Notification.permission !== "granted") return;
        const snap = await doc().get();
        if (!snap.exists || !snap.data().enabled) return;
        const sub = await subscription(true);
        const id = deviceId(sub.endpoint);
        const known = (snap.data().devices || {})[id];
        const patch = {};
        if (!known || known.keys.auth !== sub.toJSON().keys.auth) patch.devices = { [id]: deviceRecord(sub) };
        if (snap.data().tz !== tz()) patch.tz = tz();
        if (Object.keys(patch).length) await doc().set(patch, { merge: true });
      } catch (e) { console.warn("Reminder refresh failed", e); }
    }
  };

  // Tapping the notification while Daymark is already open.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", ev => {
      if (ev.data && ev.data.type === "daymark-write") reminder.openWriting();
    });
  }
  reminder.openWriting = () => {
    if (document.getElementById("app").hidden || document.querySelector(".sheet-root")) return;
    App.openEditor({ date: App.todayStr() });
  };

  App.reminder = reminder;
})(window.App);
