import { apiClient, IS_DEMO_MODE } from './client';

const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim();

export const pushService = {
  async requestPermission() {
    if (IS_DEMO_MODE || !publicKey || !('Notification' in window) ||
      !('serviceWorker' in navigator) || !('PushManager' in window)) return false;
    return await Notification.requestPermission() === 'granted';
  },

  async subscribe() {
    if (!publicKey) return;
    await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}reminders-sw.js`);
    const worker = await navigator.serviceWorker.ready;
    const binary = atob(publicKey.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(publicKey.length / 4) * 4, '='));
    const subscription = await worker.pushManager.getSubscription() ?? await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: Uint8Array.from(binary, (character) => character.charCodeAt(0)),
    });
    const { endpoint, keys } = subscription.toJSON();
    await apiClient.post('/push-subscriptions', { endpoint, keys });
  },
};
