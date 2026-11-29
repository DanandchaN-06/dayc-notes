(function () {
  "use strict";

  function start(boot) {
    if (window.parent === window) {
      return Promise.resolve().then(() => {
        const requested = new URLSearchParams(location.search).get("workspace");
        const workspace = requested?.trim() && requested.length <= 128 ? requested : "default";
        window.NotesStorage.setup(location.origin, workspace);
        return boot();
      }).catch(error => window.LearnCore.toast(error.message, 6000));
    }

    document.documentElement.classList.add("embedded");
    function connect(event) {
      const { data, origin, source, ports } = event;
      if (source !== window.parent || !/^https?:\/\//.test(origin) || data?.protocol !== "dayc-notes/1" || !ports[0]) return;
      window.removeEventListener("message", connect);
      const port = ports[0];
      Promise.resolve().then(async () => {
        const workspace = data.workspace;
        if (typeof workspace !== "string" || !workspace.trim() || workspace.length > 128) throw new Error("笔记空间无效。");
        window.NotesStorage.setup(origin, workspace);
        const methods = await boot(data.value, value => port.postMessage({ type: "change", value })) || {};
        port.onmessage = async ({ data: request }) => {
          if (request?.type !== "call" || !Array.isArray(request.args)) return;
          try {
            if (!Object.hasOwn(methods, request.method)) throw new Error("不支持的操作。");
            const value = await methods[request.method](...request.args);
            port.postMessage({ type: "result", id: request.id, value });
          } catch (error) {
            port.postMessage({ type: "result", id: request.id, error: error.message || "笔记操作失败。" });
          }
        };
        port.postMessage({ type: "ready" });
      }).catch(error => {
        port.postMessage({ type: "boot-error", error: error.message || "笔记组件启动失败。" });
        window.LearnCore.toast(error.message, 6000);
      });
    }
    window.addEventListener("message", connect);
  }

  function ask(message, initial) {
    return new Promise(resolve => {
      const dialog = document.createElement("dialog");
      dialog.className = "learn-modal";
      const form = document.createElement("form");
      form.method = "dialog";
      form.className = "modal-body";
      const label = document.createElement("label");
      label.className = "field";
      label.textContent = message;
      const input = document.createElement("input");
      input.type = "text";
      input.maxLength = 60;
      input.value = initial ?? "";
      const hasInput = initial !== undefined;
      if (hasInput) label.append(input);
      form.append(label);
      const actions = document.createElement("div");
      actions.className = "modal-actions";
      for (const [value, text] of [["cancel", "取消"], ["confirm", "确定"]]) {
        const button = document.createElement("button");
        button.type = "submit";
        button.value = value;
        button.className = value === "confirm" ? "btn primary" : "btn";
        button.textContent = text;
        actions.append(button);
      }
      input.addEventListener("keydown", event => {
        if (event.key !== "Enter" || event.isComposing) return;
        event.preventDefault();
        form.requestSubmit(actions.lastElementChild);
      });
      form.append(actions);
      dialog.append(form);
      dialog.addEventListener("close", () => {
        const accepted = dialog.returnValue === "confirm";
        dialog.remove();
        resolve(hasInput ? (accepted ? input.value : null) : accepted);
      }, { once: true });
      document.body.append(dialog);
      dialog.showModal();
      if (hasInput) { input.focus(); input.select(); }
    });
  }

  window.NotesFrame = { ask, start };
})();
