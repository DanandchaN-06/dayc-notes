(function () {
  "use strict";

  const notePath = "/api/notes";
  const filePattern = /^[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9_.-]{1,96}$/;
  const imageTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
  const audioTypes = new Set(["audio/mpeg", "audio/mp3", "audio/ogg", "audio/webm", "audio/wav",
    "audio/x-wav", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/flac", "audio/opus", "audio/m4a", "video/webm"]);
  const id = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
  const now = () => Math.floor(Date.now() / 1000);
  let scope;
  let database;

  function fail(message, status = 400) {
    throw Object.assign(new Error(message), { status });
  }

  function openDatabase() {
    return database ||= new Promise((resolve, reject) => {
      const request = indexedDB.open("dayc-notes", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("workspaces");
        request.result.createObjectStore("attachments");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function transaction(storeName, key, change, write = false) {
    if (scope === undefined) fail("笔记空间尚未初始化。");
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, write ? "readwrite" : "readonly");
      const store = tx.objectStore(storeName);
      const request = store.get(key);
      let result, error;
      request.onsuccess = () => {
        try {
          result = change(request.result, (value) => store.put(value, key));
        } catch (caught) {
          error = caught;
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(error || tx.error || new Error("本地存储事务已中止。"));
    });
  }

  function workspace() {
    return { folders: [], notes: [], versions: [], requests: [], snapshot: 0 };
  }

  function findFolder(data, folderId, level) {
    return data.folders.find(folder => folder.id === folderId && folder.level === level);
  }

  function requireFolder(data, folderId, level) {
    return findFolder(data, folderId, level) || fail("找不到笔记目录。", 404);
  }

  const parentLevel = { shelf: "library", book: "shelf" };
  function addFolder(data, level, parentId, input) {
    if (!["library", "shelf", "book"].includes(level)) fail("无效的目录层级。");
    if (level !== "library") requireFolder(data, parentId, parentLevel[level]);
    const name = String(input || "").trim().slice(0, 60);
    if (!name) fail("请输入目录名称。");
    const folder = { id: id(), level, parentId, name };
    data.folders.push(folder);
    return folder;
  }

  function tree(data) {
    const count = new Map();
    for (const note of data.notes) count.set(note.bookId, (count.get(note.bookId) || 0) + 1);
    const children = (parentId, level) => data.folders
      .filter(folder => folder.parentId === parentId && folder.level === level);
    const libraries = children("", "library").map(library => {
      const shelves = children(library.id, "shelf").map(shelf => {
        const books = children(shelf.id, "book").map(book => ({ ...book, noteCount: count.get(book.id) || 0 }));
        return { ...shelf, books, noteCount: books.reduce((total, book) => total + book.noteCount, 0) };
      });
      return { ...library, shelves, noteCount: shelves.reduce((total, shelf) => total + shelf.noteCount, 0) };
    });
    return { owner: scope, total: data.notes.length, libraries };
  }

  function destination(data, shelfId, bookId) {
    if (bookId) return requireFolder(data, bookId, "book");
    let shelf = shelfId ? requireFolder(data, shelfId, "shelf") : data.folders.find(folder => folder.level === "shelf");
    if (!shelf) {
      const library = data.folders.find(folder => folder.level === "library") || addFolder(data, "library", "", "我的笔记库");
      shelf = addFolder(data, "shelf", library.id, "默认分区");
    }
    return data.folders.find(folder => folder.level === "book" && folder.parentId === shelf.id) ||
      addFolder(data, "book", shelf.id, "随手记");
  }

  function findNote(data, noteId) {
    return data.notes.find(note => note.id === noteId);
  }

  function requireNote(data, noteId) {
    return findNote(data, noteId) || fail("找不到笔记。", 404);
  }

  function archive(data, note, reason) {
    data.versions.unshift({ id: id(), noteId: note.id, reason, note, created: now() });
    const versions = data.versions.filter(version => version.noteId === note.id);
    if (versions.length > 30) data.versions.splice(data.versions.indexOf(versions[30]), 1);
  }

  function verifyRevision(note, expected) {
    if ((note?.revision || 0) !== Number(expected)) fail("笔记已在另一处修改，请打开最新版本。", 409);
  }

  function save(data, body, previous) {
    let blocks = body.blocks ?? previous?.blocks ?? "";
    let content = body.content ?? previous?.content ?? "";
    if (body.blocks !== undefined && blocks) {
      if (blocks.length > 400_000) fail("正文过长。", 413);
      const parsed = JSON.parse(blocks);
      if (!Array.isArray(parsed)) fail("正文块必须是数组。", 422);
      content = window.NoteEditor.blocksToMarkdown(parsed);
    }
    if (content.length > 200_000) fail("正文过长。", 413);
    const book = body.shelfId && body.shelfId !== previous?.shelfId
      ? destination(data, body.shelfId)
      : destination(data, body.shelfId, body.bookId || previous?.bookId);
    const rawTitle = String(body.title ?? previous?.title ?? "").trim();
    const title = rawTitle.slice(0, 200) || content.split("\n").find(line => line.trim())?.replace(/^#+\s*/, "").slice(0, 60) || "未命名笔记";
    const note = {
      id: previous?.id || id(), kind: previous?.kind || (body.kind === "notebook" ? "notebook" : "sticky"),
      bookId: book.id, shelfId: book.parentId, title, content, blocks,
      tags: String(body.tags ?? previous?.tags ?? "").trim().slice(0, 200),
      pinned: Boolean(body.pinned ?? previous?.pinned), created: previous?.created || now(), updated: now(),
      revision: (previous?.revision || 0) + 1,
    };
    if (previous) archive(data, previous, "update");
    data.notes = [...data.notes.filter(item => item.id !== note.id), note];
    return note;
  }

  function deleteNotes(data, notes) {
    const deleted = new Set(notes.map(note => note.id));
    for (const note of notes) archive(data, note, "delete");
    data.notes = data.notes.filter(note => !deleted.has(note.id));
  }

  function page(items, offset, limit) {
    const values = items.slice(offset, offset + limit);
    const nextOffset = offset + values.length;
    return { items: values, nextOffset, hasMore: nextOffset < items.length };
  }

  function list(data, query) {
    const q = (query.get("q") || "").toLowerCase();
    const shelfId = query.get("shelfId");
    const offset = Number(query.get("offset")) || 0;
    const snapshot = String(data.snapshot);
    if (offset && query.get("snapshot") !== snapshot) fail("笔记列表已变化，请重新加载。", 409);
    const matching = data.notes.filter(note => (!shelfId || note.shelfId === shelfId) &&
      [note.title, note.content, note.tags].some(value => value.toLowerCase().includes(q)));
    matching.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated || b.id.localeCompare(a.id));
    const { items, ...rest } = page(matching, offset, Number(query.get("limit")) || 100);
    const notes = items.map(({ blocks, content, ...note }) => {
      const shelf = findFolder(data, note.shelfId, "shelf");
      const library = shelf && findFolder(data, shelf.parentId, "library");
      return { ...note, content, shelfName: shelf?.name, libraryName: library?.name };
    });
    return { notes, total: matching.length, snapshot, ...rest };
  }

  function manageFolders(data, method, parts, body) {
    if (method === "POST") return { folder: addFolder(data, body.level, body.parentId, body.name), tree: tree(data) };
    const [, level, folderId] = parts;
    const folder = requireFolder(data, folderId, level);
    if (method === "PATCH") {
      if (body.name !== undefined) {
        const name = body.name.trim().slice(0, 60);
        if (!name) fail("请输入目录名称。");
        folder.name = name;
      }
      if (body.parentId !== undefined) {
        requireFolder(data, body.parentId, parentLevel[level]);
        folder.parentId = body.parentId;
        if (level === "book") {
          data.notes = data.notes.map(note => note.bookId !== folderId ? note :
            { ...note, shelfId: folder.parentId, updated: now(), revision: note.revision + 1 });
        }
      }
      return { folder, tree: tree(data) };
    }
    const removed = new Set([folder.id]);
    for (const childLevel of ["shelf", "book"]) {
      for (const child of data.folders) {
        if (child.level === childLevel && removed.has(child.parentId)) removed.add(child.id);
      }
    }
    const notes = data.notes.filter(note => removed.has(note.bookId));
    deleteNotes(data, notes);
    data.folders = data.folders.filter(child => !removed.has(child.id));
    return { deletedNotes: notes.length, tree: tree(data) };
  }

  function recovery(data, method, parts, query, body) {
    if (method === "POST") {
      const version = data.versions.find(item => item.id === parts[1]);
      if (!version) fail("找不到这个历史版本。", 404);
      const current = findNote(data, version.noteId);
      verifyRevision(current, body.expectedRevision);
      const old = version.note;
      const book = findFolder(data, old.bookId, "book") || destination(data, "");
      if (current) archive(data, current, "restore");
      const latest = data.versions.find(item => item.noteId === old.id)?.note.revision || 0;
      const note = { ...old, bookId: book.id, shelfId: book.parentId, updated: now(),
        revision: Math.max(latest, old.revision, current?.revision || 0) + 1 };
      data.notes = [...data.notes.filter(item => item.id !== note.id), note];
      return { note, tree: tree(data) };
    }
    const noteId = query.get("noteId");
    const versions = data.versions.filter(item => noteId ? item.noteId === noteId :
      item.reason === "delete" && !findNote(data, item.noteId) && data.versions.find(version => version.noteId === item.noteId) === item);
    const { items, ...rest } = page(versions, Number(query.get("offset")) || 0, 100);
    return { versions: items, currentRevision: findNote(data, noteId)?.revision || 0, ...rest };
  }

  async function api(path, { method = "GET", body = {} } = {}) {
    const url = new URL(path, location.origin);
    const parts = url.pathname.slice(notePath.length).split("/").filter(Boolean).map(decodeURIComponent);
    return transaction("workspaces", scope, (stored, write) => {
      const data = stored || workspace();
      const result = dispatch(data, method, parts, url.searchParams, body);
      if (method !== "GET") {
        data.snapshot++;
        write(data);
      }
      return result;
    }, method !== "GET");
  }

  function dispatch(data, method, parts, query, body) {
    const [resource] = parts;
    if (resource === "tree") return tree(data);
    if (resource === "folders") return manageFolders(data, method, parts, body);
    if (resource === "recovery") return recovery(data, method, parts, query, body);
    if (resource === "merge") {
      const originals = [...new Set(body.noteIds)].map(noteId => requireNote(data, noteId));
      if (originals.length < 2) fail("请至少选择两条笔记。");
      const blocks = originals.flatMap(note => [
        { t: "h2", x: note.title },
        ...(note.blocks ? JSON.parse(note.blocks) : window.NoteEditor.mdToBlocks(note.content)),
      ]);
      const note = save(data, { shelfId: body.shelfId, title: "合并笔记", blocks: JSON.stringify(blocks) });
      return { note, tree: tree(data) };
    }
    if (!resource) {
      if (method === "GET") return list(data, query);
      const prior = body.requestId && data.requests.find(request => request.id === body.requestId);
      if (prior) return { note: requireNote(data, prior.noteId), tree: tree(data) };
      const note = save(data, body);
      if (body.requestId) data.requests.push({ id: body.requestId, noteId: note.id });
      return { note, tree: tree(data) };
    }
    const previous = requireNote(data, resource);
    if (method === "GET") return { note: previous };
    verifyRevision(previous, method === "DELETE" ? query.get("expectedRevision") : body.expectedRevision);
    if (method === "DELETE") {
      deleteNotes(data, [previous]);
      return { ok: true, tree: tree(data) };
    }
    const note = save(data, body, previous);
    return { note, tree: tree(data) };
  }

  async function getAttachment(fileRel) {
    if (typeof fileRel !== "string" || !filePattern.test(fileRel)) fail("附件地址无效。");
    return transaction("attachments", [scope, fileRel], value => value ?? null);
  }

  async function addAttachment(file, kind) {
    if (kind !== "image" && kind !== "audio") fail("附件类型无效。", 422);
    const image = kind === "image";
    const limit = (image ? 6 : 16) * 1024 * 1024;
    const mime = file instanceof Blob ? file.type.split(";")[0] : "";
    if (!(image ? imageTypes : audioTypes).has(mime)) fail("附件格式不受支持。", 422);
    if (!file.size || file.size > limit) fail("附件大小超出限制。", 413);
    const fileRel = "media/" + id();
    await transaction("attachments", [scope, fileRel], (_, write) => write(file), true);
    return fileRel;
  }

  function observeAttachments() {
    const selector = "img[data-note-attachment],audio[data-note-attachment]";
    const active = new Map();
    let pending = false;
    function reconcile() {
      pending = false;
      for (const [element, url] of active) {
        if (element.isConnected) continue;
        if (url) URL.revokeObjectURL(url);
        active.delete(element);
      }
      for (const element of document.querySelectorAll(selector)) {
        if (active.has(element)) continue;
        active.set(element, null);
        getAttachment(element.dataset.noteAttachment).then(blob => {
          if (!blob || !element.isConnected) return;
          const url = URL.createObjectURL(blob);
          active.set(element, url);
          element.src = url;
        }).catch(() => window.LearnCore.toast("无法读取本地附件。"));
      }
    }
    new MutationObserver(() => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(reconcile);
    }).observe(document.body, { childList: true, subtree: true });
  }

  window.NotesStorage = {
    setup(origin, workspaceId) {
      scope = JSON.stringify([location.pathname.replace(/\/[^/]*$/, ""), origin, workspaceId]);
      observeAttachments();
    },
    addAttachment,
    getAttachment,
  };
  Object.assign(window.LearnCore, {
    api,
    async uploadForm(_path, form) {
      return { fileRel: await addAttachment(form.get("file"), form.get("kind")) };
    },
  });
})();
