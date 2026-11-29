# DAYC Notes

从「精通」笔记库提取的网页块编辑器和笔记管理器。项目可以部署到静态站点，无需构建。编辑器支持标题、列表、待办、表格、代码块、LaTeX、图片和音频。管理器支持目录、全库搜索、标签、置顶、多选合并、自动保存、历史版本和回收站。

[在线试用](https://danandchan-06.github.io/dayc-notes/) · [版本下载](https://github.com/DanandchaN-06/dayc-notes/releases)

## 接入网页

从 [v0.1.0](https://github.com/DanandchaN-06/dayc-notes/releases/tag/v0.1.0) 下载 ZIP，把其中的 `docs/` 发布到站点的 `/dayc-notes/` 目录。保留目录结构。下面的代码可直接放进任意网页。

```html
<div id="note-editor"></div>
<div id="note-library"></div>

<script type="module">
  import { mountEditor, mountManager } from "/dayc-notes/notes.js";

  const editor = mountEditor("#note-editor", {
    value: { title: "会议笔记", markdown: "## 待办\n\n- [ ] 校对纪要" },
    height: 420,
  });
  editor.onChange(({ title, markdown, blocks }) => {
    // 按应用需求写入表单或调用自己的保存接口。
  });

  const manager = mountManager("#note-library", {
    workspace: "team-notes",
    height: 680,
  });
</script>
```

快速试用时也可以从 `https://danandchan-06.github.io/dayc-notes/notes.js` 导入。该地址跟随 GitHub Pages 当前发布版本。正式接入可将已验证的版本部署在自己的域名下，方便固定版本与使用一方存储。跨域自托管时，模块文件需要允许宿主域进行跨域加载，宿主页面的 `frame-src` 也需要允许模块域。

## JavaScript 接口

两个挂载函数都接受 DOM 元素或 CSS 选择器。可选配置包括 `height`（像素数字或 CSS 高度）、`title`（iframe 无障碍名称）、`workspace`（默认 `default`）、`baseUrl`（组件静态目录 URL，保留结尾的 `/`）和 `microphone`（开启 iframe 录音权限，还需 HTTPS 和用户授权）。实例的 `ready` 可等待加载完成，`frame` 是 iframe 元素，`destroy()` 移除实例。

| 编辑器方法 | 作用 |
| --- | --- |
| `getValue()` | 异步返回 `{ title, markdown, blocks }` |
| `setValue(value)` | 加载 Markdown 字符串或笔记对象，`blocks` 优先于 `markdown` |
| `onChange(callback)` | 监听用户修改，返回取消监听函数 |
| `focus()` | 把焦点移到正文 |
| `getAttachment(fileRel)` | 按块中的附件标识读取本地 Blob，找不到则返回 `null` |
| `addAttachment(blob, kind)` | 写入本地附件并返回标识，`kind` 为 `image` 或 `audio` |

编辑器由宿主决定何时保存。推荐保存 `blocks` 以保留评论、表格样式和折叠状态。跨设备迁移时，宿主需要同时保存附件 Blob，在目标设备上写入后替换块中的 `fileRel`。

新建折叠标题或折叠列表后，在下方缩进的空白块写内容。选中多块文字后，可以拖动选区内的摇杆来移动整块，折叠内容随父块移动。

管理器默认使用 IndexedDB，按组件部署目录、宿主来源和 `workspace` 隔离。它可以通过挂载函数嵌入，也可直接打开 `manager.html?workspace=team-notes`。浏览器可能限制或分区跨站存储。默认管理器的数据保留在该浏览器，站点自行处理账号同步。宿主切换账号时可传入不同的 `workspace` 来切换浏览器里的笔记集合。

## 精通网站接入

精通的学习侧栏和笔记库复用发布包中的块编辑器、管理器、草稿恢复脚本与样式。网站继续提供 `LearnCore`、原有登录、`/learn/api/notes`、附件和 AI 排版接口。独立静态版使用浏览器存储，提供本地编辑、公式重新编译和原文合并。

修改后先在本仓库验证、提交并发布新版本。网站以发布包为输入，通过平台的 `tools/install_notes_module.py` 安装锁定版本，再发布网站静态资源。

## 本地开发

运行 `npm run dev`，然后打开 `http://127.0.0.1:8000/`。运行 `npm test` 可用本机 Chrome、Edge 或 Chromium 验证接入。可以用 `NOTES_TEST_BROWSER` 指定浏览器可执行文件。

源码采用 MIT 许可。随项目分发的 KaTeX 保留其许可文件。
