self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

self.addEventListener("push", event => {
  let payload = {
    title: "HablaFlow",
    body: "New Spanish study material has been uploaded!",
    url: "/",
    tag: "hablaflow-update"
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch (e) {
    try {
      if (event.data) payload.body = event.data.text();
    } catch (err) {}
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || "HablaFlow", {
      body: payload.body || "New update available on HablaFlow",
      icon: "icon.svg",
      badge: "icon.svg",
      tag: payload.tag || "hablaflow-update",
      renotify: true,
      data: { url: payload.url || "/" }
    })
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(clientsList => {
      for (const client of clientsList) {
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client && targetUrl !== "/") {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
