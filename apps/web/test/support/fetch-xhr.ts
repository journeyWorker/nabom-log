/** Uppy runs unchanged; Node tests route its XMLHttpRequest through their existing HTTP harness. */
export const installFetchXhr = (): (() => void) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "XMLHttpRequest");
  class FetchXhr {
    status = 0;
    statusText = "";
    readyState = 0;
    responseText = "";
    timeout = 0;
    upload = { onprogress: undefined };
    onload: (() => void) | undefined;
    onerror: (() => void) | undefined;
    ontimeout: (() => void) | undefined;
    #headers = new Headers();
    #controller = new AbortController();
    #method = "GET";
    #url = "";

    open(method: string, url: string): void {
      this.#method = method;
      this.#url = url;
    }
    setRequestHeader(name: string, value: string): void {
      this.#headers.append(name, value);
    }
    abort(): void {
      this.#controller.abort();
    }
    send(body: FormData): void {
      let timedOut = false;
      const timer =
        this.timeout === 0
          ? undefined
          : setTimeout(() => {
              timedOut = true;
              this.abort();
              this.ontimeout?.();
            }, this.timeout);
      void (async () => {
        try {
          const response = await fetch(this.#url, {
            method: this.#method,
            headers: this.#headers,
            signal: this.#controller.signal,
            body,
          });
          this.status = response.status;
          this.statusText = response.statusText;
          this.responseText = await response.text();
          this.readyState = 4;
          this.onload?.();
        } catch {
          if (timedOut || this.#controller.signal.aborted) return;
          this.readyState = 4;
          this.onerror?.();
        } finally {
          clearTimeout(timer);
        }
      })();
    }
  }
  Object.defineProperty(globalThis, "XMLHttpRequest", {
    configurable: true,
    writable: true,
    value: FetchXhr,
  });
  return () => {
    if (original === undefined) Reflect.deleteProperty(globalThis, "XMLHttpRequest");
    else Object.defineProperty(globalThis, "XMLHttpRequest", original);
  };
};
