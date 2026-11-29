const protocol = "dayc-notes/1";

function mount(target, view, options) {
  const container = typeof target === "string" ? document.querySelector(target) : target;
  if (!(container instanceof Element)) throw new TypeError("A mount element is required.");
  const base = options.baseUrl ? new URL(options.baseUrl, document.baseURI) : new URL(".", import.meta.url);
  const url = new URL(view + ".html", base);
  if (!["https:", "http:"].includes(url.protocol)) throw new TypeError("Serve the notes project over HTTP(S).");
  const workspace = options.workspace ?? "default";
  if (typeof workspace !== "string" || !workspace.trim() || workspace.length > 128) {
    throw new TypeError("workspace must be a nonempty string of up to 128 characters.");
  }

  const frame = document.createElement("iframe");
  frame.title = options.title || (view === "editor" ? "笔记编辑器" : "笔记管理器");
  frame.style.cssText = "display:block;width:100%;border:0;border-radius:12px";
  frame.style.height = typeof options.height === "number" ? options.height + "px" : options.height || "640px";
  frame.allow = options.microphone ? "clipboard-write; microphone" : "clipboard-write";
  frame.src = url.href;

  const channel = new MessageChannel();
  const pending = new Map();
  const listeners = new Set();
  let sequence = 0, closed = false;
  let resolveReady, rejectReady;
  const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  // Callers can mount without observing readiness, then use an operation later.
  ready.catch(() => {});
  const bootTimer = setTimeout(() => close(new Error("The notes iframe did not start.")), 15_000);

  function close(error) {
    if (closed) return;
    closed = true;
    clearTimeout(bootTimer);
    rejectReady(error);
    for (const entry of pending.values()) { clearTimeout(entry.timer); entry.reject(error); }
    pending.clear();
    listeners.clear();
    channel.port1.close();
    frame.remove();
  }

  channel.port1.onmessage = ({ data }) => {
    if (data.type === "ready") {
      clearTimeout(bootTimer);
      resolveReady();
    } else if (data.type === "boot-error") {
      close(new Error(data.error));
    } else if (data.type === "change") {
      for (const listener of listeners) listener(data.value);
    } else if (data.type === "result") {
      const entry = pending.get(data.id);
      if (!entry) return;
      pending.delete(data.id);
      clearTimeout(entry.timer);
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.value);
    }
  };
  frame.addEventListener("load", () => {
    if (!closed) frame.contentWindow.postMessage({
      protocol, workspace, value: options.value,
    }, url.origin, [channel.port2]);
  }, { once: true });
  container.append(frame);

  async function call(method, ...args) {
    await ready;
    if (closed) throw new Error("The notes iframe was closed.");
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("The notes iframe did not respond."));
      }, 20_000);
      pending.set(id, { resolve, reject, timer });
      try {
        channel.port1.postMessage({ type: "call", id, method, args });
      } catch (error) {
        clearTimeout(timer);
        pending.delete(id);
        reject(error);
      }
    });
  }

  return {
    frame, ready, call,
    destroy: () => close(new Error("The notes iframe was closed.")),
    onChange(listener) {
      if (typeof listener !== "function") throw new TypeError("A change listener must be a function.");
      if (closed) throw new Error("The notes iframe was closed.");
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function mountEditor(target, options = {}) {
  const { frame, ready, destroy, onChange, call } = mount(target, "editor", options);
  return {
    frame, ready, destroy, onChange,
    getValue: () => call("getValue"),
    setValue: (value) => call("setValue", value),
    focus: () => call("focus"),
    getAttachment: (fileRel) => call("getAttachment", fileRel),
    addAttachment: (blob, kind) => call("addAttachment", blob, kind),
  };
}

export function mountManager(target, options = {}) {
  const { frame, ready, destroy } = mount(target, "manager", options);
  return { frame, ready, destroy };
}
