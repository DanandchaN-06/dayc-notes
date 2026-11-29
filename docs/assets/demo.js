import { mountEditor, mountManager } from "../notes.js";

const editor = mountEditor("#editor", {
  height: 360,
  value: {
    title: "第一条笔记",
    markdown: "## 写作示例\n\n公式 $E = mc^2$ 可以直接在正文中编辑。\n\n- [ ] 整理今天的笔记",
  },
});
const manager = mountManager("#manager", { height: 630 });
const error = document.getElementById("demo-error");
function showError(cause) {
  error.hidden = false;
  error.textContent = cause.message;
}
Promise.all([editor.ready, manager.ready]).catch(showError);
document.getElementById("read-markdown").onclick = async () => {
  try {
    const { markdown } = await editor.getValue();
    const output = document.getElementById("markdown");
    output.textContent = markdown;
    output.hidden = false;
  } catch (cause) {
    showError(cause);
  }
};
