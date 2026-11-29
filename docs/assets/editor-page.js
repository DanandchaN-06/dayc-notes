window.NotesFrame.start((initial, notify) => {
  const { create, retypesetMessage } = window.NoteEditor;
  const { toast } = window.LearnCore;
  const root = document.getElementById("note-blocks");
  const title = document.getElementById("note-title");
  const undo = document.getElementById("note-undo");
  let pending = false;
  const editor = create(root, {
    outline: document.getElementById("note-outline"),
    toast,
    onChange: changed,
  });
  editor.ensureBubble();

  function readValue() {
    return { title: title.value, markdown: editor.getMarkdown(), blocks: editor.getBlocks() };
  }

  function changed() {
    undo.disabled = !editor.undoDepth();
    if (!notify || pending) return;
    pending = true;
    queueMicrotask(() => { pending = false; notify(readValue()); });
  }

  function setValue(value) {
    if (typeof value === "string") value = { markdown: value };
    if (!value || typeof value !== "object") throw new TypeError("请提供 Markdown 字符串或笔记对象。");
    if (JSON.stringify(value).length > 400_000) throw new RangeError("笔记正文过长。");
    title.value = String(value.title ?? "").slice(0, 200);
    if (Array.isArray(value.blocks)) editor.setBlocks(value.blocks);
    else editor.setMarkdown(String(value.markdown ?? ""));
    undo.disabled = true;
  }

  title.addEventListener("input", changed);
  undo.onclick = () => { editor.undo(); undo.disabled = !editor.undoDepth(); };
  document.getElementById("note-retypeset").onclick = () => toast(retypesetMessage(editor.retypeset()));
  if (initial !== undefined) setValue(initial);

  return {
    async getValue() { await editor.waitForMedia(); return readValue(); },
    setValue,
    focus() { editor.focus(); },
    getAttachment: window.NotesStorage.getAttachment,
    addAttachment: window.NotesStorage.addAttachment,
  };
});
