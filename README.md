# Daymark

A personal journal for remembering what you did each day. You write (or dictate) entries, and you can find them again later on a calendar, by searching, or on "On This Day".

It's an installable web app (PWA) built from plain HTML, CSS, and JavaScript with no build step. Firebase handles sign-in, sync, and photo storage.

## What's in version 1

| Screen | What it does |
| --- | --- |
| **Calendar** | Month grid. A day with entries shows its first photo, or a dot if there's no photo. A star marks highlighted days. Tap the month name to jump to any month or year, or swipe to change months. Below the grid: an "on this day" note from past years and this month's highlights. |
| **Day** | Every entry for that date, in time order, with time, place, photos, and tags. Swipe left or right to change days. You can add entries to any past date. |
| **New entry** (+ button) | Your notes are split into stacked sections: **Sleep, Work, Personal, Mental, Gym** (fill in only the ones you want; entries from before the change keep their text as a "Notes" box). Tap the 🎤 on the iPhone keyboard to dictate. Each entry has a date and time, photos, tags (people, places, activities), the current location (filled in automatically for today, and editable), and a highlight star. Unsaved writing is kept as a draft if the app closes. |
| **Search** | Ask in plain English: *when did I last see James?*, *what did I do last Sunday?*, *how many times did I work out this month?*, *who did I hang out with last weekend?*, *where was I in June?* It understands dates (weekdays, weekends, seasons, holidays, *3 weeks ago*), typos, built-in word groups (gym = workout = lifted…), and your own People and word groups from Settings → Smart search, and shows a short answer above the matching entries: last/first time, how many times and how often, how long since, streaks, longest gaps, days without, trip length, comparisons (*more this month than last?*), who and where. *James and Sam* needs both, *James or Sam* either. A date without a year (*Christmas*, *in March*) means the most recent one, with chips for other years. Remembers your recent searches on this device. Filters for tags, highlights and date range. |
| **On This Day** | This date in every earlier year. If nothing matches exactly, it shows entries from a few days either side. |
| **Settings** | PIN lock, daily reminder, location on/off, import photos by date, download a backup (with or without photos), restore from a backup. |

**Import photos by date:** pick a batch of photos and each one goes onto the day it was taken, read from the photo's own date information. Photos without a date can be assigned a day by hand. Photos imported before are skipped.

**PIN lock:** a 4-digit PIN is asked for on open and again after the app has been in the background (immediately, or after 1, 5, or 15 minutes). The journal is hidden in the app switcher. If you forget the PIN, sign out and back in with Google to reset it. The PIN only stops someone holding your unlocked phone. Your data is protected by your Google sign-in and the Firebase security rules.

**Voice entries:** tap **+**, then tap the 🎤 on the iPhone keyboard and talk about your day in one big box. Tap **Sort my day** and Claude (Sonnet 5.5 by default; switch to Haiku or Opus in Settings → Voice entries) turns it into the Sleep, Work, Personal, Mental and Gym sections, writes a one-line summary, and adds tags for the people, places and activities you mention (using your People nicknames). You check it and tap Save. Your exact words are kept under "What I said" and are searchable. Talking again on a day that already has an entry adds to it. Offline, or if sorting fails, your words are saved as they are and sorted automatically later. Needs Google sign-in and the one-time setup under "Voice entries" below; until then **+** opens the typing editor.

**Daily reminder:** a notification at a time you pick (8 PM to start) asking how your day was. It's skipped on days you've already written, and tapping it opens a new entry for today. Turn it on in Settings → Daily reminder, from the Home Screen app (iPhone only allows notifications for installed web apps, iOS 16.4 or later). It needs Google sign-in and the one-time setup under "Daily reminder" below.

**This phone only mode:** if `js/config.js` has no Firebase settings, or you choose it on the welcome screen, entries are stored in the browser on that device only. To move them to the cloud later, download a backup, sign in, and restore the backup.

### Coming in later versions
an in-app record button, an AI "ask my journal" chat with links to the source days, daily/weekly/monthly/yearly recaps, and PDF export.

## Setting up Firebase (one time)

1. **Create the project.** Go to [console.firebase.google.com](https://console.firebase.google.com) → *Add project* → name it (e.g. `daymark`). Google Analytics isn't needed.
2. **Upgrade to the Blaze plan** (bottom-left *Upgrade*). New projects need it to store photos. Personal use should stay within the free allowance. Set a budget alert at Google Cloud → Billing → Budgets & alerts (e.g. $5).
3. **Turn on Google sign-in.** Go to *Build → Authentication → Get started → Sign-in method → Google → Enable*.
4. **Create the database.** Go to *Build → Firestore Database → Create database*: choose the **Standard** edition, keep the database ID `(default)`, pick a US region such as **us-east1**, start in **production mode**, and leave scheduled backups off (they cost extra; use the app's own backup). Then open the *Rules* tab, paste in [`firestore.rules`](firestore.rules), and click *Publish*.
5. **Create photo storage.** Go to *Build → Storage → Get started* and choose **us-east1, us-central1 or us-west1**. Only these three regions get the free 5 GB; anywhere else every GB is charged. Open the *Rules* tab, paste in [`storage.rules`](storage.rules), and click *Publish*.
6. **Register the web app.** Go to *Project settings* (gear icon) → *Your apps* → the `</>` web icon. Name it `Daymark` and tick **"Also set up Firebase Hosting"**. Copy the `firebaseConfig` values into [`js/config.js`](js/config.js).
7. **Let backups include photos.** Open [Google Cloud Shell](https://shell.cloud.google.com) for the project and run this once, replacing the bucket name with your `storageBucket` value:
   ```
   echo '[{"origin":["*"],"method":["GET"],"maxAgeSeconds":3600}]' > cors.json
   gcloud storage buckets update gs://YOUR-PROJECT.firebasestorage.app --cors-file=cors.json
   ```
   If you skip this, backups still work, but photos stay in the cloud only.

### Hosting (where the app lives)

Use **Firebase Hosting** rather than GitHub Pages. Google sign-in in an iPhone home-screen app only works reliably when the app is served from the same domain as the sign-in page.

### Automatic publishing

Every push to `main` publishes the app (`.github/workflows/deploy.yml`). It checks that the code parses, deploys to Firebase Hosting, then confirms the live site is serving the new version. A failed check stops the deploy before anything goes live. Until the setup below is done, the workflow skips the deploy and shows a warning.

One-time setup, in [Cloud Shell](https://shell.cloud.google.com) signed in as the Firebase project owner (replace the project ID and repo):

```
PROJECT=daymark-19a58
SA=github-deployer
gcloud config set project $PROJECT
gcloud services enable firebasehosting.googleapis.com firebase.googleapis.com serviceusage.googleapis.com apikeys.googleapis.com
gcloud iam service-accounts create $SA --display-name="GitHub deploy"
for ROLE in roles/firebasehosting.admin roles/serviceusage.apiKeysViewer roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding $PROJECT --member="serviceAccount:$SA@$PROJECT.iam.gserviceaccount.com" --role="$ROLE" --condition=None --quiet >/dev/null
done
gcloud iam service-accounts keys create key.json --iam-account=$SA@$PROJECT.iam.gserviceaccount.com
gh auth login --hostname github.com --git-protocol https --web
gh secret set FIREBASE_SERVICE_ACCOUNT --repo OWNER/REPO < key.json
gh variable set FIREBASE_PROJECT_ID --repo OWNER/REPO --body $PROJECT
rm key.json
```

The service account can only manage Firebase Hosting. To revoke it later, delete the `FIREBASE_SERVICE_ACCOUNT` secret and the `github-deployer` service account. To undo a bad release, open the Firebase console, go to *Hosting*, and use *Roll back* on the previous version.

The Firestore and Storage rules are not deployed automatically; run `firebase deploy --only firestore:rules,storage` when they change.

Then open **`https://YOUR-PROJECT.firebaseapp.com`** in Safari on your iPhone (use this address, not `.web.app`, so sign-in works). Tap **Share → Add to Home Screen**, then open Daymark from the home screen and sign in.

### Daily reminder (one time)

The reminder is sent by a small scheduled function (`functions/index.js`, named `dailyReminder`). Every 5 minutes it checks whether your reminder time has passed and you haven't written today, and if so sends one push notification. It's deployed by hand, not by the publish workflow, because it rarely changes.

In [Cloud Shell](https://shell.cloud.google.com), signed in as the project owner, run:

```
cd ~ && rm -rf Daymark && git clone https://github.com/titanturtle90/Daymark.git && cd Daymark
gcloud config set project daymark-19a58
npx --yes firebase-tools@latest login --no-localhost
(cd functions && npm install)
npx --yes web-push generate-vapid-keys --json > vapid.json
npx --yes firebase-tools@latest functions:secrets:set VAPID_KEYS --data-file vapid.json --project daymark-19a58
npx --yes firebase-tools@latest deploy --only functions --project daymark-19a58 --force
node -p 'require("./vapid.json").publicKey'
rm vapid.json
```

The last line but one prints the **public** key. Put it in `js/config.js` as `window.DAYMARK_PUSH_KEY` and publish. The private key stays in Google Secret Manager as `VAPID_KEYS`. Run the key steps only once: new keys disconnect every phone, so each would have to turn the reminder off and on again. To redeploy after changing the function, run just the `deploy` line from a fresh clone (after `npm install`).

Cost: Cloud Scheduler includes 3 free jobs, and about 9,000 runs a month is well inside the free function allowance. To stop it, delete the `dailyReminder` function in the Firebase console → Functions.

The reminder's settings are stored in `users/{uid}/meta/reminder`: `{ enabled, time, tz, lastSent, lastResult, devices }`. `lastResult` shows what happened on the last day it acted.

### Voice entries (one time)

Sorting is done by the `sortDay` function in `functions/index.js`, which calls Claude with your Anthropic API key. Only the account in its `OWNERS` list (the same UID as the Firestore rules) can use it. The model is picked in Settings → Voice entries (stored as `sortModel` in your synced settings): Haiku 5.5 costs about 0.04¢ an entry, Sonnet 5.5 (the default) about 1¢, Opus 5.5 about 3¢. Only those three are accepted (`MODELS` in `functions/index.js`).

1. Get an API key: sign up at [console.anthropic.com](https://console.anthropic.com), add credit under *Billing*, then *API Keys → Create Key*.
2. Store it in Google Secret Manager as **`ANTHROPIC_API_KEY`**: open [Secret Manager](https://console.cloud.google.com/security/secret-manager/create?project=daymark-19a58), signed in as the project owner, enter the name `ANTHROPIC_API_KEY`, paste the key as the secret value, and click *Create secret*.
3. Deploy the functions (from a clone, as in "Daily reminder" above): `(cd functions && npm install)` then `npx --yes firebase-tools@latest deploy --only functions --project daymark-19a58 --force`.
4. Set `window.DAYMARK_VOICE = true` in `js/config.js` and publish.

To stop it, set `DAYMARK_VOICE` back to `false`, or delete the key in the Anthropic console.

## Data model

Firestore: `users/{uid}/entries/{entryId}`

```js
{
  id, date: "2026-10-14", time: "14:05" | null,
  text,                                  // older free-form notes
  sections: { sleep, work, personal, mental, gym },
  summary?,                              // one-line summary (voice entries)
  transcript?,                           // your exact dictated words ("What I said")
  pendingWords?,                         // dictated words not sorted yet (sorted later)
  tags: ["Sam", "hiking"], starred: false,
  location: { label: "Oxford Exchange, Tampa", lat, lng } | null,
  photos: [{ id, w, h, url, thumbUrl, takenAt?, sourceKey? }],
  source: "manual" | "voice" | "photo-import", createdAt, updatedAt
}
```

Storage: `users/{uid}/photos/{photoId}.jpg` (up to 1600px) and `{photoId}_thumb.jpg` (360px).

## Project layout

```
index.html          app shell
css/app.css         paper-journal design system
js/config.js        your Firebase settings
js/core.js          helpers, dates, toast, sheet, dialogs, location, routing
js/photos.js        EXIF "date taken" reader + photo resizing
js/store.js         Firestore/Storage (cloud) and IndexedDB (this phone only) storage
js/lock.js          PIN lock
js/editor.js        new/edit entry sheet (also the "Check your day" review)
js/voice.js         "Tell me about your day": dictate, sort with Claude, save
js/calendar.js      month view (home)
js/day.js           day view + shared entry card
js/query.js         reads plain-English searches (dates, "highlights", filler words)
js/search.js        search + filters
js/onthisday.js     On This Day
js/backup.js        zip backup / restore
js/import.js        import photos by date
js/reminder.js      daily reminder sign-up (push notifications)
js/settings.js      settings screen
js/app.js           boot, sign-in, welcome screen
sw.js, manifest.json  PWA bits (sw.js also shows reminder notifications)
functions/          server functions: the daily reminder and sorting voice entries with Claude
firestore.rules, storage.rules, firebase.json, cors.json  Firebase config
```

## Development

```
npx serve .
```

Then open the printed address. Without Firebase settings, the app runs in this phone only mode.

When you ship changes, bump the `?v=` query on the asset tags in `index.html` and `sw.js`, and bump `CACHE_NAME` in `sw.js`, so installed apps pick up the update.
