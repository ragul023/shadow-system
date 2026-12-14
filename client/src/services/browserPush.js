import { api } from './apiClient.js';

function applicationServerKeyBytes(base64Key) {
  const padded = `${base64Key}${'='.repeat((4 - base64Key.length % 4) % 4)}`;
  const decoded = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
}

export async function enableBrowserPush() {
  if (!window.isSecureContext) {
    throw new Error('Browser push requires HTTPS (localhost is allowed for development).');
  }
  if (!('Notification' in window)) {
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
    throw new Error(isIos
      ? 'This iPhone or iPad browser does not expose notifications here. Install the app to the Home Screen, open it from there, and enable push from the installed app.'
      : 'This browser does not provide the Notifications API. Try an up-to-date Chrome, Edge, Firefox, or Safari browser.');
  }
  if (!('serviceWorker' in navigator)) {
    throw new Error('This browser does not support service workers, which Web Push requires.');
  }
  const config = await api.get('/notifications/push-config');
  if (!config.configured || !config.publicKey) {
    throw new Error('Web Push is not configured on the server yet. Add the VAPID keys and restart the API.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notification permission was not granted in the browser.');
  const installedWorker = await navigator.serviceWorker.getRegistration();
  if (!installedWorker) {
    throw new Error('The local service worker is not installed yet. On localhost, reload the app once and wait for it to finish loading, then retry.');
  }
  const registration = await navigator.serviceWorker.ready;
  if (!registration.pushManager) {
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
    throw new Error(isIos
      ? 'This Apple browser does not support Web Push in this context. Install and open the app from your Home Screen, then try again.'
      : 'This browser has a service worker but does not support its Push API. Try an up-to-date Chrome, Edge, Firefox, or Safari browser.');
  }
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKeyBytes(config.publicKey),
    });
  }

  try {
    await api.post('/notifications/subscriptions', subscription.toJSON());
    await api.patch('/settings', { notifications_browser: true });
  } catch (error) {
    await api.post('/notifications/subscriptions/remove', { endpoint: subscription.endpoint }).catch(() => {});
    await subscription.unsubscribe().catch(() => {});
    throw error;
  }
  return { permission, subscriptionCount: config.subscriptionCount + 1 };
}

export async function disableBrowserPush() {
  let subscription = null;
  if ('serviceWorker' in navigator) {
    const registration = await navigator.serviceWorker.getRegistration();
    subscription = await registration?.pushManager?.getSubscription();
  }
  if (subscription) {
    await api.post('/notifications/subscriptions/remove', { endpoint: subscription.endpoint });
    await subscription.unsubscribe();
  }
  await api.patch('/settings', { notifications_browser: false });
}

export async function sendBrowserPushTest() {
  return api.post('/notifications/test-push', {});
}
