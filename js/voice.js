/*
 * Voice entries: "Tell me about your day". You dictate (or type) your day
 * in one box; Claude sorts it into the Sleep/Work/Personal/Mental/Gym
 * sections, writes a one-line summary and picks tags (the sortDay function in
 * functions/index.js). You check the result in the editor, then save.
 *
 *  - Your exact words are kept in entry.transcript ("What I said").
 *  - Talking again on a day that already has an entry adds to that entry.
 *  - Offline, or if sorting fails, the words are saved straight away in
 *    entry.pendingWords and sorted automatically later.
 *
 * Needs Google sign-in and window.DAYMARK_VOICE = true (js/config.js).
 */
(function (App) {
  "use strict";

  const DRAFT_KEY = "daymark.voiceDraft";   // { date, words } until the entry is saved
  const RETRY_KEY = "daymark.sortRetryAt";  // when unsorted words were last tried

  const str = v => String(v || "").trim();
  const clone = o => JSON.parse(JSON.stringify(o));

  // The entry new words for a day get added to: the latest one, preferring
  // one that was dictated before.
  function baseFor(date) {
    const list = App.store.forDate(date);
    return [...list].reverse().find(e => e.transcript || e.summary) || list[list.length - 1] || null;
  }

  function payload(date, words, base) {
    return {
      date,
      weekday: App.parseDate(date).toLocaleDateString("en-US", { weekday: "long" }),
      words,
      model: voice.model(),
      existing: base ? {
        summary: str(base.summary),
        notes: str(base.text),
        sections: Object.fromEntries(App.SECTIONS.map(x => [x.key, str((base.sections || {})[x.key])])),
        tags: base.tags || []
      } : null,
      people: ((App.store.settings || {}).people || []).slice(0, 200).map(p => ({ name: p.name, aliases: p.aliases || [] })),
      knownTags: App.store.tags().slice(0, 80).map(t => t.tag)
    };
  }

  // Claude's answer → the entry to review. The words just sorted move from
  // pendingWords (if they were waiting) into the transcript.
  function apply(base, date, words, result, wasPending) {
    const e = base ? clone(base) : { ...App.store.newEntry(date), source: "voice" };
    const prev = e.sections || {};
    e.sections = {};
    App.SECTIONS.forEach(x => {
      // Never lose something already written, even if Claude left it out.
      const v = str((result.sections || {})[x.key]) || str(prev[x.key]);
      if (v) e.sections[x.key] = v;
    });
    if (str(result.summary)) e.summary = str(result.summary);
    // Tags: keep yours, add Claude's, reuse existing spellings ("sam" → "Sam").
    const known = new Map(App.store.tags().map(t => [App.norm(t.tag), t.tag]));
    const tags = new Map((e.tags || []).map(t => [App.norm(t), t]));
    (result.tags || []).map(App.cleanTag).filter(Boolean).forEach(t => {
      const k = App.norm(t);
      if (!tags.has(k)) tags.set(k, known.get(k) || t);
    });
    e.tags = [...tags.values()];
    if (wasPending) {
      delete e.pendingWords;
    } else {
      e.transcript = [str(e.transcript), words].filter(Boolean).join("\n\n");
    }
    return e;
  }

  const voice = {
    available() {
      return !!window.DAYMARK_VOICE && App.store.mode === "cloud" && !!(window.firebase && firebase.functions);
    },

    // One call to the sortDay function. Tests replace this.
    call(data) {
      return firebase.app().functions("us-east1").httpsCallable("sortDay", { timeout: 120000 })(data).then(r => r.data);
    },

    clearDraft() { App.lsSet(DRAFT_KEY, undefined); },

    // Which Claude model sorts your days (Settings → Voice entries).
    MODELS: [
      { key: "haiku", label: "Haiku 5.5", note: "cheapest, about 0.04¢ an entry" },
      { key: "sonnet", label: "Sonnet 5.5", note: "balanced, about 1¢ an entry" },
      { key: "opus", label: "Opus 5.5", note: "most capable, about 3¢ an entry" }
    ],
    model() { const m = (App.store.settings || {}).sortModel; return voice.MODELS.some(x => x.key === m) ? m : "sonnet"; },

    open({ date } = {}) {
      const draft = App.lsGet(DRAFT_KEY, null);
      let day = (draft && draft.date) || date || App.todayStr();
      const sheet = App.sheet({
        title: "Tell me about your day",
        full: true,
        html: `
          <div class="voice">
            <label class="field voice-day"><span>Day</span><input type="date" name="date" required></label>
            <p class="voice-merge" hidden></p>
            <div class="ed-paper voice-paper"><textarea name="words" placeholder="Just talk… How did you sleep? What did you do, who did you see, how did you feel? Did you work out?"></textarea></div>
            <p class="hint">${App.icon("mic")}<span>Tap the microphone on your keyboard and talk. If it stops listening, tap it again to keep going.</span></p>
          </div>
          <div class="ed-footer">
            <button type="button" class="btn primary" data-a="sort">${App.icon("check")} Sort my day</button>
          </div>
          <div class="voice-busy" hidden>
            <div class="spinner"></div>
            <p class="voice-busy-title">Sorting your day…</p>
            <p class="muted small">This takes a few seconds.</p>
          </div>`,
        beforeClose: async () => {
          if (busy) return false;
          return true; // the words stay in the draft
        }
      });
      const body = sheet.body;
      const dateIn = body.querySelector('[name="date"]');
      const ta = body.querySelector('[name="words"]');
      const mergeNote = body.querySelector(".voice-merge");
      const sortBtn = body.querySelector('[data-a="sort"]');
      let busy = false;

      dateIn.value = day;
      ta.value = (draft && draft.words) || "";
      if (draft && draft.words) App.toast("Picked up where you left off");

      const saveDraft = App.debounce(() => {
        if (str(ta.value)) App.lsSet(DRAFT_KEY, { date: day, words: ta.value });
        else App.lsSet(DRAFT_KEY, undefined);
      }, 300);
      const paintMerge = () => {
        const base = baseFor(day);
        mergeNote.hidden = !base;
        mergeNote.innerHTML = base ? `${App.icon("edit")}<span>You already have an entry for ${App.escapeHtml(App.relativeDay(day).toLowerCase() || App.fmtDayMed(day))}. What you say now is added to it.</span>` : "";
      };
      paintMerge();
      dateIn.onchange = () => { if (dateIn.value) { day = dateIn.value; paintMerge(); saveDraft(); fit(); } };
      ta.oninput = () => { saveDraft(); sortBtn.disabled = !str(ta.value); };
      sortBtn.disabled = !str(ta.value);

      // The box fills the space above the keyboard and Save bar, and scrolls
      // inside itself, so the sheet never jumps while you talk.
      const footer = body.querySelector(".ed-footer");
      const hint = body.querySelector(".voice .hint");
      const fit = () => {
        const vv = window.visualViewport;
        const limit = vv ? vv.offsetTop + vv.height : window.innerHeight;
        // With the keyboard up, use everything above it; otherwise leave room
        // for the tip and the Sort button below the box.
        const keyboardUp = vv && vv.height < window.innerHeight - 120;
        const reserve = keyboardUp ? 12 : footer.offsetHeight + hint.offsetHeight + 28;
        ta.style.height = Math.max(150, Math.floor(limit - ta.getBoundingClientRect().top - reserve)) + "px";
      };
      const onViewport = () => requestAnimationFrame(fit);
      if (window.visualViewport) window.visualViewport.addEventListener("resize", onViewport);
      sheet.onClosed = () => { if (window.visualViewport) window.visualViewport.removeEventListener("resize", onViewport); };
      setTimeout(() => { fit(); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 320);

      sortBtn.onclick = async () => {
        const words = str(ta.value);
        if (!words || busy) return;
        busy = true;
        ta.blur();
        body.querySelector(".voice").hidden = true;
        footer.hidden = true;
        body.querySelector(".voice-busy").hidden = false;
        const base = baseFor(day);
        try {
          const result = await voice.call(payload(day, words, base));
          const e = apply(base, day, words, result, false);
          busy = false;
          sheet.close(true);
          App.openEditor({ entry: e, review: { model: result.model } });
        } catch (err) {
          console.warn("Sorting failed", err);
          busy = false;
          await voice.savePending(day, words);
          sheet.close(true);
          const offline = !navigator.onLine || (err && err.code === "functions/unavailable");
          App.toast(offline ? "No connection, so your words are saved as they are. Daymark will sort them when you're back online."
            : "Couldn't sort your day just now, so your words are saved as they are. Daymark will try again later.", { duration: 6000 });
        }
      };
    },

    // Save words without sorting; they're sorted later by sortPending().
    async savePending(date, words) {
      const base = baseFor(date);
      const e = base ? clone(base) : { ...App.store.newEntry(date), source: "voice" };
      e.transcript = [str(e.transcript), words].filter(Boolean).join("\n\n");
      e.pendingWords = [str(e.pendingWords), words].filter(Boolean).join("\n\n");
      await App.store.save(e);
      voice.clearDraft();
      App.emit("saved", e);
      return e;
    },

    // Sort any saved-but-unsorted words, one entry at a time. Runs when the
    // app opens and when the phone comes back online; at most every 10 minutes.
    async sortPending(force) {
      if (!voice.available() || voice.sorting || !navigator.onLine) return;
      const waiting = App.store.all().filter(e => str(e.pendingWords));
      if (!waiting.length) return;
      if (!force && Date.now() - App.lsGet(RETRY_KEY, 0) < 10 * 60 * 1000) return;
      App.lsSet(RETRY_KEY, Date.now());
      voice.sorting = true;
      let done = 0;
      try {
        for (const e of waiting) {
          const words = str(e.pendingWords);
          const result = await voice.call(payload(e.date, words, e));
          const latest = App.store.get(e.id) || e;
          // New words may have been added while sorting: keep those waiting.
          const sorted = apply(latest, e.date, words, result, true);
          const rest = str(latest.pendingWords).slice(words.length).trim();
          if (rest) sorted.pendingWords = rest;
          await App.store.save(sorted);
          done++;
        }
      } catch (err) {
        console.warn("Sorting saved words failed", err);
      } finally {
        voice.sorting = false;
      }
      if (done) App.toast(done === 1 ? "Sorted the words you saved earlier" : `Sorted ${done} entries you saved earlier`, { duration: 4000 });
    }
  };

  window.addEventListener("online", () => voice.sortPending(true));
  App.voice = voice;
})(window.App);
