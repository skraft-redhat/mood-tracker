// Sends the daily "please check in" push notification. Run by .github/workflows/reminder.yml.
// Needs: VAPID_PRIVATE_KEY and PUSH_SUBSCRIPTION (one subscription as JSON, or a JSON array of them).
import { setVapidDetails, sendNotification } from "web-push";

const VAPID_PUBLIC_KEY = "BI-B5r1mKjSq2FphHIlT9yYn3gEwdwU5nacwnyL4Bu1HBvNOgXeuoosV-I66DNCKMzl11fFxJq3l5N6DyGVGjmw";
const APP_URL = "https://skraft-redhat.github.io/mood-tracker/";

const { VAPID_PRIVATE_KEY, PUSH_SUBSCRIPTION } = process.env;
if (!VAPID_PRIVATE_KEY || !PUSH_SUBSCRIPTION) {
  console.error("Missing VAPID_PRIVATE_KEY or PUSH_SUBSCRIPTION secret.");
  process.exit(1);
}
setVapidDetails(APP_URL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

const parsed = JSON.parse(PUSH_SUBSCRIPTION);
const subscriptions = Array.isArray(parsed) ? parsed : [parsed];
const payload = JSON.stringify({ title: "Mood Tracker", body: "How was your day? Take a moment to check in. 📝" });

let failed = 0;
for (const [i, sub] of subscriptions.entries()) {
  try {
    const res = await sendNotification(sub, payload, { TTL: 4 * 60 * 60, urgency: "normal" });
    console.log(`Device ${i + 1}: sent (status ${res.statusCode}).`);
  } catch (err) {
    failed++;
    if (err.statusCode === 404 || err.statusCode === 410) {
      console.error(`Device ${i + 1}: this subscription has expired. Open the app, enable the reminder again and update the PUSH_SUBSCRIPTION secret.`);
    } else {
      console.error(`Device ${i + 1}: failed (${err.statusCode ?? ""}) ${err.body || err.message}`);
    }
  }
}
// A failed run makes GitHub email you, so a broken reminder doesn't go unnoticed.
if (failed) process.exit(1);
