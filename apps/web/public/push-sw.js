/* The notifications of rain and snow, in the service worker the build makes (`workbox.importScripts` in vite.config.ts). */

/* A push is `{ title, body?, url }` (the server's message): it is shown at once, as the browser requires of every push. */
self.addEventListener("push", (event) => {
  const message = event.data ? event.data.json() : {};
  const title = typeof message.title === "string" ? message.title : "나봄로그";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof message.body === "string" ? message.body : undefined,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "rain-notice",
      data: { url: typeof message.url === "string" ? message.url : "/day" },
    }),
  );
});

/* A press opens the day the notification names: the app's window when one is open, else a new one. */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url ?? "/day", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((each) => new URL(each.url).origin === self.location.origin);
      return open
        ? open.focus().then(() => open.navigate(target))
        : self.clients.openWindow(target);
    }),
  );
});
