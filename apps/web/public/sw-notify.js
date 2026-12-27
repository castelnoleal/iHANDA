// Opens the Alerts tab when a notification is tapped.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((w) => {
    const url = new URL('./#/alerts', self.registration.scope).href;
    return w[0] ? w[0].navigate(url).then((c) => (c ?? w[0]).focus()) : self.clients.openWindow(url);
  }));
});
