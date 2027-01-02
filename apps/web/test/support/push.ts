/** A browser that takes notifications, for the tests of turning them on and of giving the address again. */

const KEYS = {
  p256dh: "BJnP977IHoXkuG1dDyTS7_wAjLoQblLikhgfsaNpso9KMVauS68_Lcbmx97SdSUnrmibhdnyRYCNRJyHBTOWgeE",
  auth: "abcdefghijklmnopqrstuv",
};

export const ENDPOINT = "https://push.example.test/device-1";

/**
 * Runs `body` in a browser with a worker that has a push manager, and a permission that is `answer` when asked.
 * `subscribed`: they were allowed and turned on here before; `staysSubscribed`: the browser does not let go of the
 * subscription when it is asked to.
 */
export const withPush = async (
  answer: NotificationPermission,
  body: () => Promise<void>,
  options: { readonly subscribed?: boolean; readonly staysSubscribed?: boolean } = {},
): Promise<void> => {
  const subscription = {
    endpoint: ENDPOINT,
    toJSON: () => ({ endpoint: ENDPOINT, keys: KEYS }),
    unsubscribe: async () => {
      if (options.staysSubscribed === true) throw new DOMException("no answer", "AbortError");
      current = null;
      return true;
    },
  };
  let current: object | null = options.subscribed === true ? subscription : null;
  const registration = {
    pushManager: {
      getSubscription: async () => current,
      subscribe: async () => (current = subscription),
    },
  };
  const notification = {
    permission: options.subscribed === true ? answer : "default",
    requestPermission: async () => (notification.permission = answer),
  };
  Object.defineProperty(navigator, "serviceWorker", {
    value: { ready: Promise.resolve(registration) },
    configurable: true,
  });
  Object.defineProperty(window, "PushManager", { value: class {}, configurable: true });
  Object.defineProperty(window, "Notification", { value: notification, configurable: true });
  try {
    await body();
  } finally {
    Reflect.deleteProperty(navigator, "serviceWorker");
    Reflect.deleteProperty(window, "PushManager");
    Reflect.deleteProperty(window, "Notification");
  }
};
