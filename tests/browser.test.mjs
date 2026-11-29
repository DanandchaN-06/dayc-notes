import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const docs = fileURLToPath(new URL("../docs/", import.meta.url));
const contentTypes = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".woff2": "font/woff2" };
const browser = process.env.NOTES_TEST_BROWSER || [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find(existsSync);

async function serve(handler) {
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  return { server, origin: "http://127.0.0.1:" + server.address().port };
}

async function eventually(read) {
  for (let attempt = 0; attempt < 150; attempt++) {
    const value = await read();
    if (value) return value;
    await pause(50);
  }
  throw new Error("Timed out waiting for browser condition.");
}

test("mount, edit, store, recover and embed across origins", { timeout: 45_000 }, async () => {
  assert.ok(browser, "Set NOTES_TEST_BROWSER to a Chrome, Edge or Chromium executable.");
  const main = await serve(async (req, res) => {
    const route = new URL(req.url, "http://local").pathname;
    const asset = route === "/" ? "index.html" : route.slice(1);
    try {
      const content = await readFile(join(docs, asset));
      res.writeHead(200, { "Content-Type": contentTypes[extname(asset)] || "application/octet-stream",
        "Access-Control-Allow-Origin": "*" });
      res.end(content);
    } catch { res.writeHead(404).end(); }
  });
  const thirdParty = await serve((_req, res) => {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(`<!doctype html><div id="editor"></div><div id="manager"></div><script type="module">
      import { mountEditor, mountManager } from "${main.origin}/notes.js";
      const editor = mountEditor("#editor", { value: "Cross-origin note" });
      const manager = mountManager("#manager");
      window.attachments = editor;
      window.result = Promise.all([editor.ready, manager.ready]).then(() => editor.getValue());
    </script>`);
  });
  const profile = await mkdtemp(join(tmpdir(), "dayc-notes-browser-"));
  const processHandle = spawn(browser, ["--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run",
    "--remote-debugging-port=0", "--window-size=1440,1000", `--user-data-dir=${profile}`, main.origin],
  { stdio: "ignore" });
  let ws;
  try {
    const port = await eventually(async () => {
      try { return (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]; }
      catch { return null; }
    });
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    ws = new WebSocket(targets.find(item => item.type === "page").webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let sequence = 0;
    const pending = new Map();
    ws.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      if (message.error) entry.reject(new Error(message.error.message));
      else entry.resolve(message.result);
    };
    function command(method, params) {
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }
    async function evaluate(expression) {
      const result = await command("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    }
    await eventually(() => evaluate('!!document.querySelector("#manager iframe")'));
    assert.equal(await evaluate(`(async () => {
      const { mountEditor, mountManager } = await import("/notes.js");
      document.body.insertAdjacentHTML("afterbegin", "<div id='test-editor'></div><div id='test-manager'></div>");
      window.testEditor = mountEditor("#test-editor", { workspace: "test", value: {title: "Original", markdown: "## Heading\\n\\nEnergy $E=mc^2$"} });
      window.manager = mountManager("#test-manager", { workspace: "test", height: 700 });
      await Promise.all([testEditor.ready, manager.ready]);
      return testEditor.frame.contentDocument.querySelectorAll(".katex").length;
    })()`), 1);
    assert.equal(await evaluate(`(async () => {
      const change = new Promise(resolve => {
        const off = testEditor.onChange(value => { off(); resolve(value.title); });
      });
      const input = testEditor.frame.contentDocument.querySelector("#note-title");
      input.value = "Changed";
      input.dispatchEvent(new Event("input"));
      return await change;
    })()`), "Changed");
    assert.deepEqual(await evaluate(`(async () => {
      const fileRel = await testEditor.addAttachment(new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }), "image");
      await testEditor.setValue({ title: "Blocks", blocks: [{ t: "h2", x: "Heading" }, { t: "image", x: "Caption", fileRel }] });
      const { title, blocks, markdown } = await testEditor.getValue();
      return [title, blocks.length, markdown.includes(fileRel), (await testEditor.getAttachment(fileRel)).size];
    })()`), ["Blocks", 2, true, 3]);

    assert.deepEqual(await evaluate(`(async () => {
      const frame = document.createElement("iframe");
      const ready = new Promise(resolve => frame.addEventListener("load", resolve, { once: true }));
      frame.srcdoc = '<div id="host"></div><script src="/assets/learn-core.js"></script>' +
        '<script>Object.assign(LearnCore, { noteMediaBase: "/host-files/", noteDraftNamespace: "host" });</script>' +
        '<script src="/assets/learn-editor.js"></script><script src="/assets/learn-note-safety.js"></script>';
      document.body.append(frame);
      await ready;
      const w = frame.contentWindow;
      const host = frame.contentDocument.getElementById("host");
      const embedded = w.NoteEditor.create(host);
      embedded.setBlocks([{ t: "image", x: "Caption", fileRel: "media/example.png" }]);
      const journal = w.NoteSafety.journal("fixture-account", "fixture");
      journal.write({ title: "Draft" });
      const result = [host.querySelector("img").getAttribute("src"), embedded.getMarkdown(),
        journal.list().some(draft => draft.key.startsWith("host.notes.draft."))];
      journal.clear();
      frame.remove();
      return result;
    })()`), ["/host-files/media/example.png", "![Caption](/host-files/media/example.png)", true]);

    assert.deepEqual(await evaluate(`(async () => {
      const doc = testEditor.frame.contentDocument;
      const rows = () => [...doc.querySelectorAll(".ne-blk")];
      await testEditor.setValue({ blocks: [{ t: "p", x: "Before" }, { t: "p", x: "Stay visible" }] });
      rows()[0].querySelector("[data-add-block]").click();
      doc.querySelector('[data-pick="toggle:2"]').click();
      const blank = rows()[2].querySelector(".ne-body");
      const placeholder = blank.textContent === "" && rows()[2].hasAttribute("data-fold-child");
      const foldTitle = rows()[1].querySelector(".ne-body");
      foldTitle.focus(); foldTitle.textContent = "Details";
      doc.getSelection().collapse(foldTitle.firstChild, foldTitle.textContent.length);
      foldTitle.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
      foldTitle.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      const focusedChild = doc.activeElement === blank;
      blank.textContent = "Owned paragraph";
      blank.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
      rows()[1].querySelector("[data-collapse]").click();
      const hidden = rows().map(row => row.hidden);
      await testEditor.setValue(await testEditor.getValue());
      return [placeholder, focusedChild, hidden, rows().map(row => row.hidden)];
    })()`), [true, true, [false, false, true, false], [false, false, true, false]]);
    assert.deepEqual(await evaluate(`(async () => {
      const doc = testEditor.frame.contentDocument;
      const rows = () => [...doc.querySelectorAll(".ne-blk")];
      await testEditor.setValue({ blocks: [
        { t: "h2", x: "Section" }, { t: "p", x: "Within" }, { t: "h3", x: "Nested" }, { t: "h2", x: "Peer" },
      ] });
      const heading = rows()[0].querySelector(".ne-body");
      heading.focus();
      heading.dispatchEvent(new KeyboardEvent("keydown", { key: "@", code: "Digit2", shiftKey: true, ctrlKey: true, bubbles: true }));
      rows()[0].querySelector("[data-collapse]").click();
      return rows().map(row => row.hidden);
    })()`), [false, true, true, false]);
    assert.deepEqual(await evaluate(`(async () => {
      const doc = testEditor.frame.contentDocument;
      const rows = () => [...doc.querySelectorAll(".ne-blk")];
      await testEditor.setValue({ blocks: [
        { t: "p", x: "Before" }, { t: "bullet", x: "Indented peer", ind: 1 }, { t: "bullet", x: "Other" },
      ] });
      rows()[0].querySelector("[data-add-block]").click();
      doc.querySelector('[data-pick="toggleItem"]').click();
      rows()[1].querySelector("[data-collapse]").click();
      const inserted = rows().map(row => row.hidden);
      await testEditor.setValue({ blocks: [
        { t: "bullet", x: "Parent" }, { t: "bullet", x: "Child", ind: 1 }, { t: "bullet", x: "Peer" },
      ] });
      rows()[0].querySelector("[data-handle]").click();
      doc.querySelector('[data-act="convert"]').click();
      doc.querySelector('.ne-convert-menu [data-pick="toggleItem"]').click();
      rows()[0].querySelector("[data-collapse]").click();
      return [inserted, rows().map(row => row.hidden)];
    })()`), [[false, false, true, false, false], [false, true, false]]);

    // Exercise the add menu and the same native keystroke used while editing.
    for (const [fold, type, key] of [
      [{ t: "toggle", x: "Section", lvl: 2, foldId: "section" }, "h1", "Delete"],
      [{ t: "toggleItem", x: "List", foldId: "section" }, "p", "Backspace"],
      [{ t: "toggle", x: "Converted section", lvl: 2 }, "h1", "Delete"],
    ]) {
      const tail = fold.foldId
        ? [{ t: "p", x: "Keep inside", foldParent: fold.foldId }, { t: "h2", x: "Outside" }]
        : [{ t: "p", x: "Keep inside" }, { t: "h2", x: "Outside" }];
      const before = await evaluate(`(async () => {
        await testEditor.setValue({ blocks: ${JSON.stringify([fold, ...tail])} });
        const doc = testEditor.frame.contentDocument;
        doc.querySelector("[data-add-block]").click();
        doc.querySelector('[data-pick="${type}"]').click();
        const row = doc.activeElement.closest(".ne-blk");
        return [row.dataset.id, row.dataset.t, row.hasAttribute("data-fold-child")];
      })()`);
      assert.deepEqual(before.slice(1), [type, true]);
      const keyCode = key === "Delete" ? 46 : 8;
      await command("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code: key, windowsVirtualKeyCode: keyCode });
      await command("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: keyCode });
      assert.deepEqual(await evaluate(`(() => {
        const doc = testEditor.frame.contentDocument;
        const row = doc.activeElement.closest(".ne-blk");
        doc.querySelector("[data-collapse]").click();
        return [row?.dataset.id, row?.dataset.t, row?.hasAttribute("data-fold-child"),
          [...doc.querySelectorAll(".ne-blk")].map(item => item.hidden)];
      })()`), [before[0], type, false, [false, true, false, false]]);
    }

    assert.deepEqual(await evaluate(`(async () => {
      const doc = testEditor.frame.contentDocument;
      await testEditor.setValue({ blocks: [
        { t: "toggleItem", x: "Converted list" },
        { t: "bullet", x: "", ind: 1 },
        { t: "bullet", x: "Keep inside", ind: 1 },
        { t: "bullet", x: "Outside" },
      ] });
      const row = doc.querySelectorAll(".ne-blk")[1];
      const body = row.querySelector(".ne-body");
      body.focus();
      body.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
      const { blocks } = await testEditor.getValue();
      return blocks.map(block => [block.t, block.x, block.ind || 0, Boolean(block.foldParent)]);
    })()`), [
      ["toggleItem", "Converted list", 0, false], ["bullet", "Keep inside", 1, true],
      ["bullet", "", 0, false], ["bullet", "Outside", 0, false],
    ]);

    assert.deepEqual(await evaluate(`(async () => {
      const doc = testEditor.frame.contentDocument;
      await testEditor.setValue({ blocks: [
        { t: "toggle", x: "Outer", lvl: 1, foldId: "outer" },
        { t: "toggleItem", x: "Inner", foldId: "inner", foldParent: "outer" },
        { t: "h1", x: "", foldParent: "inner" },
        { t: "p", x: "Keep inside", foldParent: "inner" },
        { t: "p", x: "Outer sibling", foldParent: "outer" },
        { t: "p", x: "Outside" },
      ] });
      const body = doc.querySelectorAll(".ne-blk")[2].querySelector(".ne-body");
      const erase = () => doc.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
      const placement = async () => (await testEditor.getValue()).blocks.find(block => block.t === "h1")?.foldParent || null;
      body.focus();
      erase();
      const first = await placement();
      erase();
      const second = await placement();
      doc.querySelector("#note-undo").click();
      return [first, second, await placement()];
    })()`), ["outer", null, "outer"]);

    await evaluate(`testEditor.setValue({ blocks: [
      { t: "p", x: "Alpha" }, { t: "toggle", x: "Bravo", lvl: 2, open: false, foldId: "bravo" },
      { t: "p", x: "Hidden child", foldParent: "bravo" }, { t: "p", x: "Charlie" }, { t: "p", x: "Delta" },
    ] })`);
    const points = await evaluate(`(() => {
      const frame = testEditor.frame;
      const rect = frame.getBoundingClientRect();
      const rows = [...frame.contentDocument.querySelectorAll(".ne-blk")];
      const point = (r, x, y) => ({ x: rect.left + r.left + x, y: rect.top + r.top + y });
      const text = (row, offset) => {
        const node = row.querySelector(".ne-body").firstChild;
        const range = frame.contentDocument.createRange();
        range.setStart(node, offset); range.setEnd(node, offset + 1);
        const r = range.getBoundingClientRect();
        return point(r, 1, r.height / 2);
      };
      const handle = rows[0].querySelector("[data-handle]").getBoundingClientRect();
      const last = rows[4].getBoundingClientRect();
      return { selectStart: text(rows[0], 1), selectEnd: text(rows[1], 3),
        handle: point(handle, 10, 10), drop: point(last, handle.left - last.left + 10, last.height + 12) };
    })()`);
    async function mouse(type, point, buttons = 0) {
      await command("Input.dispatchMouseEvent", { type, ...point, button: type === "mouseMoved" ? "none" : "left",
        buttons, clickCount: type === "mouseMoved" ? 0 : 1 });
    }
    await mouse("mousePressed", points.selectStart, 1);
    await mouse("mouseMoved", points.selectEnd, 1);
    await mouse("mouseReleased", points.selectEnd);
    await eventually(() => evaluate('Boolean(testEditor.frame.contentDocument.querySelector(".is-range-start [data-handle]"))'));
    await mouse("mouseMoved", points.handle);
    await mouse("mousePressed", points.handle, 1);
    await mouse("mouseMoved", points.drop, 1);
    await mouse("mouseReleased", points.drop);
    assert.deepEqual(await evaluate("(async () => (await testEditor.getValue()).blocks.map(block => block.x))()"),
      ["Charlie", "Delta", "Alpha", "Bravo", "Hidden child"]);
    assert.equal(await evaluate('testEditor.frame.contentDocument.querySelectorAll(".ne-blk[hidden]").length'), 1);
    await evaluate('testEditor.frame.contentDocument.querySelector("#note-undo").click()');
    assert.deepEqual(await evaluate("(async () => (await testEditor.getValue()).blocks.map(block => block.x))()"),
      ["Alpha", "Bravo", "Hidden child", "Charlie", "Delta"]);

    await evaluate(`window.m = () => manager.frame.contentDocument;
      m().querySelector("#btn-new-note").click();`);
    await eventually(() => evaluate('!m().querySelector("#editor-body").hidden'));
    await evaluate(`const title = m().querySelector("#ed-title");
      title.value = "Persistence check"; title.dispatchEvent(new Event("input"));
      const body = m().querySelector("#ed-blocks .ne-body");
      body.focus(); body.textContent = "Browser round trip";
      body.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));`);
    await eventually(() => evaluate('m().querySelector("#ed-hint").dataset.saveStatus === "saved"'));
    assert.equal(await evaluate(`(async () => {
      const { mountManager } = await import("/notes.js");
      manager.destroy(); manager = mountManager("#test-manager", { workspace: "test" });
      await manager.ready; return m().querySelector(".note-item-title")?.textContent;
    })()`), "Persistence check");
    await evaluate(`m().querySelector("[data-open-note]").click();`);
    await eventually(() => evaluate('m().querySelector("#ed-title").value === "Persistence check"'));
    assert.match(await evaluate('m().querySelector("#ed-blocks").textContent'), /Browser round trip/);
    await evaluate('m().querySelector("#ed-delete").click()');
    await eventually(() => evaluate('!!m().querySelector("dialog[open] button[value=confirm]")'));
    await evaluate('m().querySelector("dialog[open] button[value=confirm]").click()');
    await eventually(() => evaluate('!m().querySelector("[data-open-note]")'));
    await evaluate('m().querySelector("#btn-note-recovery").click()');
    await eventually(() => evaluate('[...m().querySelectorAll("dialog[open] button")].some(button => button.textContent === "恢复")'));
    await evaluate('[...m().querySelectorAll("dialog[open] button")].find(button => button.textContent === "恢复").click()');
    await evaluate('m().querySelector("dialog[open] button[value=confirm]").click()');
    await eventually(() => evaluate('m().querySelector(".note-item-title")?.textContent === "Persistence check"'));

    await command("Page.navigate", { url: thirdParty.origin });
    await eventually(async () => {
      try { return await evaluate("Boolean(window.result)"); } catch { return false; }
    });
    assert.equal(await evaluate("(async () => (await window.result).markdown)()"), "Cross-origin note");
  } finally {
    ws?.close();
    if (processHandle.exitCode === null) {
      const exited = new Promise(resolve => processHandle.once("exit", resolve));
      processHandle.kill();
      await exited;
    }
    main.server.closeAllConnections();
    thirdParty.server.closeAllConnections();
    main.server.close();
    thirdParty.server.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  }
});
