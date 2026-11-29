/* The notifications of rain and snow, in the service worker the build makes (`workbox.importScripts` in vite.config.ts). */

const DAY = "/day";

/* What a push says when its body is not the server's `{ title, body?, url }` (empty, or not JSON): a notification is still shown, as the browser requires of every push. */
const messageOf = (event) => {
  try {
    const message = event.data ? event.data.json() : null;
    return message !== null && typeof message === "object" ? message : {};
  } catch {
    return {};
  }
};

self.addEventListener("push", (event) => {
  const message = messageOf(event);
  const title = typeof message.title === "string" ? message.title : "나봄로그";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof message.body === "string" ? message.body : undefined,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "rain-notice",
      data: { url: typeof message.url === "string" ? message.url : DAY },
    }),
  );
});

/* Only an address of the app's own origin is opened; any other is the day. */
const targetOf = (url) => {
  try {
    const target = new URL(url, self.location.origin);
    return target.origin === self.location.origin
      ? target.href
      : new URL(DAY, self.location.origin).href;
  } catch {
    return new URL(DAY, self.location.origin).href;
  }
};

/* A press opens the day the notification names: the app's window when one is open, else a new one. */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = targetOf(event.notification.data?.url ?? DAY);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((each) => new URL(each.url).origin === self.location.origin);
      return open
        ? open.focus().then(() => open.navigate(target))
        : self.clients.openWindow(target);
    }),
  );
});
