const webpush = require('web-push');
const PushSubscription = require('../models/PushSubscription');

let configured = false;

/**
 * Lazily configures web-push with VAPID keys from the environment.
 * Never hardcode keys here — VAPID_PRIVATE_KEY must stay server-side
 * only (it is never sent to the frontend).
 */
function ensureConfigured() {
  if (configured) return true;

  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) {
    // Push isn't configured in this environment — callers should
    // degrade gracefully (in-app notifications still work).
    return false;
  }

  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  configured = true;
  return true;
}

function getPublicKey() {
  return process.env.VAPID_PUBLIC_KEY || null;
}

async function saveSubscription(userId, subscription) {
  const { endpoint, keys } = subscription || {};
  if (!endpoint || !keys || !keys.p256dh || !keys.auth) {
    throw new Error('Invalid push subscription payload.');
  }

  return PushSubscription.findOneAndUpdate(
    { endpoint },
    {
      user: userId,
      endpoint,
      keys: { p256dh: keys.p256dh, auth: keys.auth },
      userAgent: subscription.userAgent || null,
      lastSeenAt: new Date(),
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

async function removeSubscription(userId, endpoint) {
  if (!endpoint) return null;
  return PushSubscription.findOneAndDelete({ user: userId, endpoint });
}

/**
 * Sends a Web Push payload to every subscription belonging to a user.
 * Silently removes subscriptions the push service reports as gone
 * (404/410). Never throws — a failed push must not break the caller's
 * primary action (e.g. checking in).
 */
async function sendToUser(userId, payload) {
  if (!ensureConfigured()) return;

  const subscriptions = await PushSubscription.find({ user: userId });
  if (!subscriptions.length) return;

  const body = JSON.stringify(payload);

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
          body
        );
      } catch (err) {
        if (err && (err.statusCode === 404 || err.statusCode === 410)) {
          await PushSubscription.deleteOne({ _id: sub._id }).catch(() => {});
        } else {
          console.error('[pushService] delivery failed:', err && err.message);
        }
      }
    })
  );
}

module.exports = {
  ensureConfigured,
  getPublicKey,
  saveSubscription,
  removeSubscription,
  sendToUser,
};
