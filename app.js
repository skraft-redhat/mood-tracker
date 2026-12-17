// Mood Tracker: all data is stored in this browser's localStorage, on the device only.
"use strict";

const STORAGE_KEY = "checkins.v1";
const MOOD_EMOJI = { 1: "😞", 2: "🙁", 3: "😐", 4: "🙂", 5: "😄" };
const HEALTH_LABEL = { healthy: "💪 Healthy", unwell: "🤧 A bit unwell", sick: "🤒 Sick" };

// ---------- storage ----------
function loadEntries() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; }
  catch { return {}; }
}
function saveEntries(entries) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}
let entries = loadEntries();

// ---------- date helpers (local time, "YYYY-MM-DD") ----------
function toKey(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function fromKey(k) { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); }
function addDays(d, n) { const c = new Date(d); c.setDate(c.getDate() + n); return c; }
function todayKey() { return toKey(new Date()); }
function prettyDate(k) {
  return fromKey(k).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
function shortDate(k) {
  return fromKey(k).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

// ---------- navigation ----------
const views = { today: "view-today", stats: "view-stats", history: "view-history" };
function showView(name) {
  for (const [key, id] of Object.entries(views)) document.getElementById(id).classList.toggle("active", key === name);
  document.querySelectorAll(".tabbar button").forEach(b => b.classList.toggle("active", b.dataset.view === name));
  if (name === "stats") renderStats();
  if (name === "history") renderHistory();
  window.scrollTo(0, 0);
}
document.querySelectorAll(".tabbar button").forEach(b => b.addEventListener("click", () => showView(b.dataset.view)));

// ---------- check-in form ----------
const form = { mood: null, health: null, exercise: null, stress: null, sleepQuality: null };
const dateInput = document.getElementById("entry-date");
const hoursInput = document.getElementById("sleep-hours");
const hoursLabel = document.getElementById("sleep-hours-label");
const noteInput = document.getElementById("note");
const saveBtn = document.getElementById("save");
const saveMsg = document.getElementById("save-msg");

document.querySelectorAll(".choices").forEach(group => {
  group.addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn) return;
    form[group.dataset.field] = btn.dataset.value;
    syncChoiceButtons();
    updateSaveState();
  });
});
function syncChoiceButtons() {
  document.querySelectorAll(".choices").forEach(group => {
    group.querySelectorAll("button").forEach(b => b.classList.toggle("selected", b.dataset.value === String(form[group.dataset.field])));
  });
}
hoursInput.addEventListener("input", () => { hoursLabel.textContent = hoursInput.value; });

function updateSaveState() {
  saveBtn.disabled = !(form.mood && form.health && form.exercise && form.stress && form.sleepQuality);
}

function loadFormFor(key) {
  dateInput.value = key;
  const e = entries[key];
  document.getElementById("existing-hint").classList.toggle("hidden", !e);
  form.mood = e ? String(e.mood) : null;
  form.health = e ? e.health : null;
  form.exercise = e && typeof e.exercised === "boolean" ? (e.exercised ? "yes" : "no") : null; // older entries have no value
  form.stress = e && e.stress ? String(e.stress) : null; // older entries have no stress value
  form.sleepQuality = e ? String(e.sleepQuality) : null;
  hoursInput.value = e ? e.sleepHours : 7;
  hoursLabel.textContent = hoursInput.value;
  noteInput.value = e ? e.note || "" : "";
  saveMsg.textContent = "";
  syncChoiceButtons();
  updateSaveState();
}
dateInput.max = todayKey();
dateInput.addEventListener("change", () => { if (dateInput.value) loadFormFor(dateInput.value); });

saveBtn.addEventListener("click", () => {
  const key = dateInput.value;
  if (!key) return;
  entries[key] = {
    date: key,
    mood: Number(form.mood),
    health: form.health,
    exercised: form.exercise === "yes",
    stress: Number(form.stress),
    sleepQuality: Number(form.sleepQuality),
    sleepHours: Number(hoursInput.value),
    note: noteInput.value.trim(),
    updatedAt: new Date().toISOString(),
  };
  saveEntries(entries);
  document.getElementById("existing-hint").classList.remove("hidden");
  saveMsg.textContent = "Saved ✓";
  renderStreak();
});

// ---------- streak ----------
function renderStreak() {
  let streak = 0;
  let d = new Date();
  if (!entries[toKey(d)]) d = addDays(d, -1); // today not done yet: count up to yesterday
  while (entries[toKey(d)]) { streak++; d = addDays(d, -1); }
  const done = !!entries[todayKey()];
  document.getElementById("streak").textContent =
    (done ? "✅ Checked in today" : "⏳ Not checked in yet today") + (streak > 1 ? ` · 🔥 ${streak}-day streak` : "");
}

// ---------- stats ----------
let rangeDays = 30;
document.querySelectorAll("#range button").forEach(b => b.addEventListener("click", () => {
  rangeDays = Number(b.dataset.days);
  document.querySelectorAll("#range button").forEach(x => x.classList.toggle("active", x === b));
  renderStats();
}));

function daysInRange() {
  const keys = Object.keys(entries).sort();
  const end = new Date();
  let start;
  if (rangeDays) start = addDays(end, -(rangeDays - 1));
  else start = keys.length ? fromKey(keys[0]) : end;
  const days = [];
  for (let d = start; toKey(d) <= toKey(end); d = addDays(d, 1)) days.push(toKey(d));
  return days;
}
const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
const fmt = (n, digits = 1) => n == null ? "–" : n.toFixed(digits);

function renderStats() {
  const days = daysInRange();
  const list = days.map(k => entries[k]).filter(Boolean);

  document.getElementById("t-mood").textContent = fmt(avg(list.map(e => e.mood)));
  document.getElementById("t-stress").textContent = fmt(avg(list.filter(e => e.stress).map(e => e.stress)));
  document.getElementById("t-sleep").textContent = fmt(avg(list.map(e => e.sleepHours)));
  const healthy = list.filter(e => e.health === "healthy").length;
  document.getElementById("t-healthy").textContent = list.length ? `${Math.round(100 * healthy / list.length)}%` : "–";
  document.getElementById("t-count").textContent = `${list.length}/${days.length}`;

  document.getElementById("chart-mood").innerHTML = list.length ? lineChart(days, "mood", "Mood over time") : emptyMsg();
  const withExercise = list.filter(e => typeof e.exercised === "boolean");
  document.getElementById("t-exercise").textContent = withExercise.length ? `${Math.round(100 * withExercise.filter(e => e.exercised).length / withExercise.length)}%` : "–";
  const withStress = list.filter(e => e.stress).length;
  document.getElementById("chart-stress").innerHTML = withStress ? lineChart(days, "stress", "Stress over time") : emptyMsg();
  document.getElementById("chart-sleep").innerHTML = list.length ? sleepChart(days) : emptyMsg();
  document.getElementById("dist-mood").innerHTML = list.length ? moodDistribution(list) : emptyMsg();
  document.getElementById("insights").innerHTML = insights(list);
}
function emptyMsg() { return `<div class="empty">No check-ins in this period yet.</div>`; }

const W = 320, H = 150, PAD_L = 24, PAD_R = 8, PAD_T = 10, PAD_B = 22;
function xFor(i, n) { return n === 1 ? (PAD_L + W - PAD_R) / 2 : PAD_L + i * (W - PAD_L - PAD_R) / (n - 1); }
function xLabels(days) {
  const n = days.length, idx = n === 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1];
  return [...new Set(idx)].map(i => {
    const anchor = n === 1 ? "middle" : i === 0 ? "start" : i === n - 1 ? "end" : "middle";
    return `<text x="${xFor(i, n)}" y="${H - 6}" text-anchor="${anchor}">${shortDate(days[i])}</text>`;
  }).join("");
}

// Line chart of a 1–5 field ("mood" or "stress"); days without a value break the line.
function lineChart(days, field, label) {
  const n = days.length, y = v => PAD_T + (5 - v) * (H - PAD_T - PAD_B) / 4;
  let grid = "";
  for (let v = 1; v <= 5; v++) grid += `<line class="axis" x1="${PAD_L}" x2="${W - PAD_R}" y1="${y(v)}" y2="${y(v)}"/><text x="4" y="${y(v) + 3}">${v}</text>`;
  // Break the line where days are missing.
  const segments = []; let seg = [];
  days.forEach((k, i) => {
    const e = entries[k];
    if (e && e[field]) seg.push(`${xFor(i, n).toFixed(1)},${y(e[field]).toFixed(1)}`);
    else if (seg.length) { segments.push(seg); seg = []; }
  });
  if (seg.length) segments.push(seg);
  const lines = segments.filter(s => s.length > 1).map(s => `<polyline class="${field}-line" points="${s.join(" ")}"/>`).join("");
  const r = n > 60 ? 1.5 : 3;
  const dots = days.map((k, i) => entries[k] && entries[k][field] ? `<circle class="${field}-dot" cx="${xFor(i, n)}" cy="${y(entries[k][field])}" r="${r}"><title>${shortDate(k)}: ${entries[k][field]}</title></circle>` : "").join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${grid}${lines}${dots}${xLabels(days)}</svg>`;
}

function sleepChart(days) {
  const n = days.length, maxH = 12, y = v => PAD_T + (maxH - v) * (H - PAD_T - PAD_B) / maxH;
  let grid = "";
  for (const v of [0, 4, 8, 12]) grid += `<line class="axis" x1="${PAD_L}" x2="${W - PAD_R}" y1="${y(v)}" y2="${y(v)}"/><text x="4" y="${y(v) + 3}">${v}</text>`;
  const slot = (W - PAD_L - PAD_R) / n, bw = Math.max(1, slot * 0.7);
  const bars = days.map((k, i) => {
    const e = entries[k]; if (!e) return "";
    const x = PAD_L + i * slot + (slot - bw) / 2;
    return `<rect class="sleep-bar" x="${x.toFixed(1)}" y="${y(e.sleepHours).toFixed(1)}" width="${bw.toFixed(1)}" height="${(y(0) - y(e.sleepHours)).toFixed(1)}" rx="1"><title>${shortDate(k)}: ${e.sleepHours} h</title></rect>`;
  }).join("");
  // labels aligned to bar centres
  const n1 = days.length, idx = n1 === 1 ? [0] : [0, Math.floor((n1 - 1) / 2), n1 - 1];
  const labels = [...new Set(idx)].map(i => {
    const anchor = n1 === 1 ? "middle" : i === 0 ? "start" : i === n1 - 1 ? "end" : "middle";
    const x = anchor === "start" ? PAD_L : anchor === "end" ? W - PAD_R : PAD_L + (i + 0.5) * slot;
    return `<text x="${x}" y="${H - 6}" text-anchor="${anchor}">${shortDate(days[i])}</text>`;
  }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sleep hours">${grid}${bars}${labels}</svg>`;
}

function moodDistribution(list) {
  const counts = [5, 4, 3, 2, 1].map(v => [v, list.filter(e => e.mood === v).length]);
  const max = Math.max(...counts.map(c => c[1]), 1);
  return counts.map(([v, c]) => `
    <div class="bar-row"><span>${MOOD_EMOJI[v]} ${v}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${100 * c / max}%"></div></div>
      <span class="bar-count">${c}</span></div>`).join("");
}

function insights(list) {
  const groups = [
    ["When healthy", e => e.health === "healthy"],
    ["When a bit unwell", e => e.health === "unwell"],
    ["When sick", e => e.health === "sick"],
    ["After 7 h+ sleep", e => e.sleepHours >= 7],
    ["After less than 7 h sleep", e => e.sleepHours < 7],
    ["On days with exercise", e => e.exercised === true],
    ["On days without exercise", e => e.exercised === false],
    ["When relaxed (stress 1–2)", e => e.stress && e.stress <= 2],
    ["When stressed (stress 4–5)", e => e.stress >= 4],
    ["After good sleep (4–5)", e => e.sleepQuality >= 4],
    ["After poor sleep (1–2)", e => e.sleepQuality <= 2],
  ];
  const rows = groups.map(([label, test]) => {
    const g = list.filter(test);
    return g.length ? `<div class="insight"><span>${label} <span class="muted small">(${g.length} days)</span></span><strong>${fmt(avg(g.map(e => e.mood)))} avg mood</strong></div>` : "";
  }).join("");
  return rows || `<div class="empty">Check in for a few days to see patterns.</div>`;
}

// ---------- history ----------
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function renderHistory() {
  const keys = Object.keys(entries).sort().reverse();
  const el = document.getElementById("history-list");
  if (!keys.length) { el.innerHTML = `<div class="card empty">No check-ins yet.</div>`; return; }
  el.innerHTML = keys.map(k => {
    const e = entries[k];
    return `<div class="card history-item">
      <div class="big">${MOOD_EMOJI[e.mood]}</div>
      <div class="body">
        <div class="date">${prettyDate(k)}</div>
        <div class="meta">Mood ${e.mood}/5 · ${e.stress ? `Stress ${e.stress}/5 · ` : ""}<span class="nowrap">${HEALTH_LABEL[e.health]}</span> · ${e.exercised === true ? `<span class="nowrap">🏃 Exercised</span> · ` : e.exercised === false ? "No exercise · " : ""} Sleep ${e.sleepHours} h (quality ${e.sleepQuality}/5)</div>
        ${e.note ? `<div class="note">${escapeHtml(e.note)}</div>` : ""}
      </div>
      <div class="actions">
        <button type="button" data-edit="${k}">Edit</button>
        <button type="button" class="delete" data-delete="${k}">Delete</button>
      </div></div>`;
  }).join("");
}
document.getElementById("history-list").addEventListener("click", e => {
  const edit = e.target.closest("[data-edit]");
  if (edit) { loadFormFor(edit.dataset.edit); showView("today"); return; }
  const del = e.target.closest("[data-delete]");
  if (del) {
    // Two taps to delete, so a stray tap can't remove an entry.
    if (del.dataset.armed) { delete entries[del.dataset.delete]; saveEntries(entries); renderHistory(); renderStreak(); }
    else { del.dataset.armed = "1"; del.textContent = "Sure?"; setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.textContent = "Delete"; } }, 3000); }
  }
});

// ---------- backup ----------
function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
document.getElementById("export-json").addEventListener("click", () =>
  download(`checkins-${todayKey()}.json`, JSON.stringify(entries, null, 2), "application/json"));
document.getElementById("export-csv").addEventListener("click", () => {
  const q = s => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const rows = [["date", "mood", "stress", "health", "exercised", "sleep_hours", "sleep_quality", "note"].join(",")];
  for (const k of Object.keys(entries).sort()) {
    const e = entries[k];
    rows.push([k, e.mood, e.stress ?? "", e.health, e.exercised === undefined ? "" : (e.exercised ? "yes" : "no"), e.sleepHours, e.sleepQuality, q(e.note)].join(","));
  }
  download(`checkins-${todayKey()}.csv`, rows.join("\n"), "text/csv");
});
document.getElementById("import-file").addEventListener("change", async ev => {
  const file = ev.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    let n = 0;
    for (const [k, e] of Object.entries(data)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && e && e.mood && e.health) { entries[k] = e; n++; }
    }
    saveEntries(entries);
    renderHistory(); renderStreak();
    alert(`Imported ${n} check-ins.`);
  } catch { alert("That file could not be read as a backup."); }
  ev.target.value = "";
});

// ---------- daily reminder (push notifications) ----------
// Public half of the key pair that signs reminders; the private half is a GitHub secret.
const VAPID_PUBLIC_KEY = "BI-B5r1mKjSq2FphHIlT9yYn3gEwdwU5nacwnyL4Bu1HBvNOgXeuoosV-I66DNCKMzl11fFxJq3l5N6DyGVGjmw";
const reminderStatus = document.getElementById("reminder-status");
const reminderEnable = document.getElementById("reminder-enable");
const reminderTest = document.getElementById("reminder-test");
const reminderBox = document.getElementById("reminder-code-box");
const reminderCode = document.getElementById("reminder-code");

function base64UrlToBytes(s) {
  const b64 = (s + "=".repeat((4 - s.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
}
function showReminderEnabled(sub) {
  reminderStatus.textContent = "✅ Reminders are enabled on this device (every evening at 9 pm).";
  reminderEnable.classList.add("hidden");
  reminderTest.classList.remove("hidden");
  reminderCode.value = JSON.stringify(sub);
  reminderBox.classList.remove("hidden");
}
async function initReminder() {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    reminderStatus.textContent = ios
      ? "On iPhone, reminders only work in the installed app: add Mood Tracker to your Home Screen and open it from there."
      : "This browser doesn't support notifications.";
    reminderEnable.classList.add("hidden");
    return;
  }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub && Notification.permission === "granted") showReminderEnabled(sub);
}
// Fails with a clear message instead of waiting forever when a step hangs.
function withTimeout(promise, step) {
  return Promise.race([promise, new Promise((_, reject) =>
    setTimeout(() => reject(new Error(`no answer after 20 seconds at step "${step}"`)), 20000))]);
}
function reminderDetails(extra) {
  const mode = matchMedia("(display-mode: standalone)").matches ? "installed app" : "browser tab";
  const browser = /SamsungBrowser/.test(navigator.userAgent) ? "Samsung Internet" : /Chrome/.test(navigator.userAgent) ? "Chrome" : "other browser";
  return ` [Details: ${extra}permission=${Notification.permission}, ${mode}, ${browser}, worker=${navigator.serviceWorker.controller ? "active" : "none"}]`;
}
reminderEnable.addEventListener("click", async () => {
  let step = "1/3 asking for permission";
  try {
    reminderStatus.textContent = `⏳ ${step}…`;
    // Some browsers (seen on Samsung phones) never answer requestPermission(). Then we go on anyway:
    // subscribing below asks for permission itself, and fails clearly if notifications are blocked.
    let permission = Notification.permission;
    if (permission !== "granted") {
      permission = await Promise.race([
        Notification.requestPermission(),
        new Promise(resolve => setTimeout(() => resolve("no-answer"), 6000)),
      ]);
    }
    if (permission !== "granted" && permission !== "no-answer") {
      reminderStatus.textContent = (permission === "denied"
        ? "Notifications are blocked for this website. Allow them in the browser's site settings for skraft-redhat.github.io (and in the phone's settings), then try again."
        : "The permission request was dismissed or hidden by the browser. Tap the button again and choose Allow.") + reminderDetails("");
      return;
    }
    if (permission === "no-answer") reminderStatus.textContent = "⏳ Browser didn't answer the permission request, trying another way…";
    step = "2/3 starting background script";
    reminderStatus.textContent = `⏳ ${step}…`;
    const reg = await withTimeout(navigator.serviceWorker.ready, step);
    step = "3/3 registering with the push service";
    reminderStatus.textContent = `⏳ ${step}…`;
    const sub = await withTimeout((async () => await reg.pushManager.getSubscription() ||
      await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(VAPID_PUBLIC_KEY) }))(), step);
    showReminderEnabled(sub);
  } catch (err) {
    reminderStatus.textContent = `❌ Couldn't enable reminders (${step}): ${err.name ? err.name + ": " : ""}${err.message}` + reminderDetails("");
  }
});
reminderTest.addEventListener("click", async () => {
  try {
    const reg = await withTimeout(navigator.serviceWorker.ready, "starting background script");
    await reg.showNotification("Mood Tracker", { body: "This is a test. Your 9 pm reminder will look like this. 📝", icon: "icon-192.png", tag: "test" });
    reminderStatus.textContent = "✅ Test notification sent. If you don't see it, notifications are still switched off somewhere on the phone." + reminderDetails("");
  } catch (err) {
    reminderStatus.textContent = `❌ Test notification failed: ${err.name ? err.name + ": " : ""}${err.message}` + reminderDetails("");
  }
});
document.getElementById("reminder-copy").addEventListener("click", async () => {
  const btn = document.getElementById("reminder-copy");
  try { await navigator.clipboard.writeText(reminderCode.value); }
  catch { reminderCode.select(); document.execCommand("copy"); }
  btn.textContent = "Copied ✓";
  setTimeout(() => { btn.textContent = "Copy code"; }, 2000);
});

// ---------- start ----------
loadFormFor(todayKey());
renderStreak();
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}
initReminder().catch(() => {});
