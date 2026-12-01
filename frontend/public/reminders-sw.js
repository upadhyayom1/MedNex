self.addEventListener('push', (event) => {
  const { title, body } = event.data?.json() ?? {};
  event.waitUntil(self.registration.showNotification(title || 'MedNex reminder', {
    body,
    data: { url: new URL('notifications', self.registration.scope).href },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data.url));
});
