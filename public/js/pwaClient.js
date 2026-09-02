/**
 * Phase 7 PWA client. Handles:
 * - service worker registration (all pages)
 * - install prompt capture + "Install App" button wiring
 * - push notification permission/subscribe/unsubscribe
 * - notification center data helpers (list, unread count, mark read)
 *
 * Safe to include on any page — it only touches DOM elements that
 * actually exist (install button, notification UI), and never
 * auto-requests notification permission on load.
 */
const PwaClient = (() => {
  let deferredInstallPrompt = null;

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i++) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return null;
    try {
      return await navigator.serviceWorker.register('/sw.js');
    } catch (err) {
      console.warn('[PwaClient] service worker registration failed:', err);
      return null;
    }
  }

  function setupInstallPrompt() {
    const installBtn = document.getElementById('install-app-btn');
    if (!installBtn) return;

    installBtn.style.display = 'none';

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      installBtn.style.display = 'inline-block';
    });

    installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      installBtn.style.display = 'none';
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
    });

    window.addEventListener('appinstalled', () => {
      installBtn.style.display = 'none';
      deferredInstallPrompt = null;
    });
  }

  // ---------- Push subscription ----------

  async function getPushSubscriptionState() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return { supported: false, permission: 'unsupported', subscribed: false };
    }
    const registration = await navigator.serviceWorker.ready;
    const existing = await registration.pushManager.getSubscription();
    return {
      supported: true,
      permission: Notification.permission,
      subscribed: !!existing,
    };
  }

  async function enableNotifications() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      throw new Error('Push notifications are not supported on this browser.');
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { permission, subscribed: false };
    }

    const { publicKey } = await window.apiRequest('GET', '/notifications/vapid-public-key');
    if (!publicKey) {
      throw new Error('Push notifications are not configured on the server.');
    }

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    await window.apiRequest('POST', '/notifications/subscribe', {
      subscription: subscription.toJSON ? subscription.toJSON() : subscription,
    });

    return { permission, subscribed: true };
  }

  async function disableNotifications() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return;

    const endpoint = subscription.endpoint;
    await subscription.unsubscribe().catch(() => {});
    await window.apiRequest('POST', '/notifications/unsubscribe', { endpoint }).catch(() => {});
  }

  // ---------- Notification center data ----------

  const Notifications = {
    list: (page, limit) => window.apiRequest('GET', `/notifications?page=${page || 1}&limit=${limit || 20}`),
    unreadCount: () => window.apiRequest('GET', '/notifications/unread-count'),
    markRead: (id) => window.apiRequest('PATCH', `/notifications/${id}/read`),
    markAllRead: () => window.apiRequest('PATCH', '/notifications/read-all'),
  };

  function init() {
    registerServiceWorker();
    setupInstallPrompt();
  }

  return {
    init,
    getPushSubscriptionState,
    enableNotifications,
    disableNotifications,
    Notifications,
  };
})();

document.addEventListener('DOMContentLoaded', () => PwaClient.init());
