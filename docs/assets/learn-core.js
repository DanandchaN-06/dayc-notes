/* Shared utilities for the notes editor. */
(function () {
  "use strict";

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function toast(msg, ms = 2800) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, ms);
  }

  const LATEX_SYMBOLS = {
    "\\alpha": "α", "\\beta": "β", "\\gamma": "γ", "\\delta": "δ", "\\epsilon": "ε", "\\varepsilon": "ε",
    "\\zeta": "ζ", "\\eta": "η", "\\theta": "θ", "\\iota": "ι", "\\kappa": "κ", "\\lambda": "λ",
    "\\mu": "μ", "\\nu": "ν", "\\xi": "ξ", "\\pi": "π", "\\rho": "ρ", "\\sigma": "σ",
    "\\tau": "τ", "\\phi": "φ", "\\varphi": "φ", "\\chi": "χ", "\\psi": "ψ", "\\omega": "ω",
    "\\Gamma": "Γ", "\\Delta": "Δ", "\\Theta": "Θ", "\\Lambda": "Λ", "\\Xi": "Ξ", "\\Pi": "Π",
    "\\Sigma": "Σ", "\\Phi": "Φ", "\\Psi": "Ψ", "\\Omega": "Ω",
    "\\infty": "∞", "\\partial": "∂", "\\nabla": "∇", "\\sum": "∑", "\\prod": "∏", "\\int": "∫",
    "\\pm": "±", "\\mp": "∓", "\\times": "×", "\\div": "÷", "\\cdot": "·", "\\ast": "∗",
    "\\leq": "≤", "\\le": "≤", "\\geq": "≥", "\\ge": "≥", "\\neq": "≠", "\\ne": "≠",
    "\\approx": "≈", "\\equiv": "≡", "\\sim": "∼", "\\propto": "∝",
    "\\rightarrow": "→", "\\to": "→", "\\leftarrow": "←", "\\Rightarrow": "⇒", "\\Leftarrow": "⇐",
    "\\leftrightarrow": "↔", "\\Leftrightarrow": "⇔", "\\iff": "⇔",
    "\\in": "∈", "\\notin": "∉", "\\subset": "⊂", "\\subseteq": "⊆", "\\cup": "∪", "\\cap": "∩",
    "\\emptyset": "∅", "\\forall": "∀", "\\exists": "∃", "\\parallel": "∥", "\\perp": "⊥",
    "\\angle": "∠", "\\circ": "°", "\\dots": "…", "\\cdots": "⋯", "\\ldots": "…",
    // 数电/模电/信号里高频、但原先会退化成英文单词的几个：
    // 少了它们，\oplus 会渲染成"oplus"、\because 会渲染成"because"，
    // 看起来就像公式编译失败。
    "\\oplus": "⊕", "\\ominus": "⊖", "\\otimes": "⊗", "\\odot": "⊙", "\\oslash": "⊘",
    "\\because": "∵", "\\therefore": "∴", "\\triangleq": "≜", "\\defeq": "≝",
    "\\ll": "≪", "\\gg": "≫", "\\lll": "⋘", "\\ggg": "⋙",
    "\\langle": "⟨", "\\rangle": "⟩", "\\lceil": "⌈", "\\rceil": "⌉", "\\lfloor": "⌊", "\\rfloor": "⌋",
    "\\uparrow": "↑", "\\downarrow": "↓", "\\updownarrow": "↕", "\\nearrow": "↗", "\\searrow": "↘",
    "\\gets": "←", "\\mapsto": "↦", "\\implies": "⟹", "\\impliedby": "⟸",
    "\\mid": "|", "\\vert": "|", "\\Vert": "‖", "\\prime": "′", "\\backslash": "\\",
    "\\star": "⋆", "\\bullet": "•", "\\square": "□", "\\blacksquare": "■",
    "\\neg": "¬", "\\land": "∧", "\\lor": "∨", "\\wedge": "∧", "\\vee": "∨",
    "\\ni": "∋", "\\supset": "⊃", "\\supseteq": "⊇", "\\setminus": "\\",
    "\\Re": "ℜ", "\\Im": "ℑ", "\\aleph": "ℵ", "\\hbar": "ℏ", "\\ell": "ℓ",
    "\\left": "", "\\right": "", "\\,": " ", "\\;": " ", "\\:": " ", "\\!": "", "\\quad": "  ", "\\qquad": "    ",
  };

  // 直立函数名（不斜体）
  const LATEX_UPRIGHT = {
    sin: "sin", cos: "cos", tan: "tan", cot: "cot", sec: "sec", csc: "csc",
    arcsin: "arcsin", arccos: "arccos", arctan: "arctan",
    sinh: "sinh", cosh: "cosh", tanh: "tanh",
    log: "log", ln: "ln", lg: "lg", exp: "exp",
    lim: "lim", max: "max", min: "min", sup: "sup", inf: "inf",
    det: "det", dim: "dim", gcd: "gcd", mod: "mod", arg: "arg", deg: "deg",
    Var: "Var", Cov: "Cov", Corr: "Corr", Pr: "Pr", rank: "rank", tr: "tr", diag: "diag",
  };

  const LATEX_BIGOPS = { sum: "∑", prod: "∏", int: "∫", iint: "∬", iiint: "∭", oint: "∮" };

  const LATEX_ACCENTS = {
    vec: "vec", overrightarrow: "vec",
    hat: "hat", widehat: "hat",
    bar: "bar", overline: "overline",
    dot: "dot", ddot: "ddot",
    tilde: "tilde", widetilde: "tilde",
    underline: "underline",
  };

  const KATEX_MACROS = {
    "\\defeq": "\\stackrel{\\text{def}}{=}",
    "\\Var": "\\operatorname{Var}",
    "\\Cov": "\\operatorname{Cov}",
    "\\Corr": "\\operatorname{Corr}",
    "\\E": "\\mathbb{E}",
    "\\P": "\\mathbb{P}",
    "\\R": "\\mathbb{R}",
    "\\N": "\\mathbb{N}",
    "\\Z": "\\mathbb{Z}",
    "\\Q": "\\mathbb{Q}",
    "\\C": "\\mathbb{C}",
  };

  // 修复历史 JSON 单反斜杠被吞成的控制字符（如 \frac -> \x0crac, \bar -> \x08ar）
  function repairControlEscapes(raw) {
    return String(raw == null ? "" : raw)
      .replace(/\x0c(?=[A-Za-z])/g, "\\f")
      .replace(/\x08(?=[A-Za-z])/g, "\\b")
      .replace(/\x09(?=(?:ext|frac|imes|heta|au|ilde|o\b|op\b|riangle|herefore|anh|an\b))/g, "\\t");
  }

  function normalizeTexExpr(expr) {
    return repairControlEscapes(expr)
      .replace(/\r\n/g, "\n")
      .replace(/\r(?=(?:ight|ho\b|angle|ceil|floor|brace|Vert|vert|ule))/g, "\\r")
      .replace(/([A-Za-z0-9α-ωΑ-Ω])[\u0304\u0305\u02c9\u00af]/g, "\\bar{$1}")
      .replace(/([A-Za-z0-9α-ωΑ-Ω])\u0302/g, "\\hat{$1}")
      .replace(/([A-Za-z0-9α-ωΑ-Ω])\u0303/g, "\\tilde{$1}")
      .replace(/([A-Za-z0-9α-ωΑ-Ω])\u0307/g, "\\dot{$1}")
      .replace(/([A-Za-z0-9α-ωΑ-Ω])\u0308/g, "\\ddot{$1}")
      .replace(/([A-Za-z0-9α-ωΑ-Ω])\u20d7/g, "\\vec{$1}")
      .trim();
  }

  // 从 pos（指向 '{'）取出成对花括号内容，返回 {body, pos(在 '}' 之后)}
  function latexReadGroup(src, pos) {
    if (src[pos] !== "{") return { body: "", pos };
    let depth = 0;
    for (let i = pos; i < src.length; i++) {
      if (src[i] === "\\") { i++; continue; }
      if (src[i] === "{") depth++;
      else if (src[i] === "}") {
        depth--;
        if (depth === 0) return { body: src.slice(pos + 1, i), pos: i + 1 };
      }
    }
    return { body: src.slice(pos + 1), pos: src.length };
  }

  function latexSkipSpace(src, pos) {
    while (pos < src.length && /\s/.test(src[pos])) pos++;
    return pos;
  }

  // 一个原子的渲染：主体 + 可选上下标
  function latexRenderAtom(a) {
    if (!a) return "";
    return (a.html || "") + (a.sub ? `<sub>${a.sub}</sub>` : "") + (a.sup ? `<sup>${a.sup}</sup>` : "");
  }

  // 把结尾处的 <sub>/<sup> 从 HTML 里剥出来。
  // 重音符号（\bar / \overline / \vec …）必须只盖住字母本体：
  // 模型很爱写 \overline{U_{oc}}，如果连角标一起包进 accent 的 span，
  // text-decoration 会顺着行内盒一路画过去，看起来就是"横线压到角标上"。
  function splitTrailingScripts(html) {
    let base = String(html || "");
    let scripts = "";
    const re = /<(sub|sup)>[\s\S]*?<\/\1>$/;
    let m = re.exec(base);
    while (m) {
      scripts = m[0] + scripts;
      base = base.slice(0, m.index);
      m = re.exec(base);
    }
    return { base, scripts };
  }

  function latexRenderSeq(atoms) {
    return (atoms || []).map(latexRenderAtom).join("");
  }

  function latexParse(src) {
    const st = { src: String(src == null ? "" : src), i: 0 };
    return latexRenderSeq(latexSeq(st, false));
  }

  // 顺序解析：直到结尾或遇到 '}'（inGroup 时）
  function latexSeq(st, inGroup) {
    const atoms = [];
    while (st.i < st.src.length) {
      const ch = st.src[st.i];
      if (ch === "}") {
        st.i++;
        if (inGroup) return atoms;
        continue; // 多余的右括号直接吞掉，不让它漏进正文
      }
      if (ch === "^" || ch === "_") {
        st.i++;
        const arg = latexAtom(st);
        if (!atoms.length) atoms.push({ html: "" });
        const target = atoms[atoms.length - 1];
        const html = latexRenderAtom(arg);
        if (ch === "^") target.sup = (target.sup || "") + html;
        else target.sub = (target.sub || "") + html;
        continue;
      }
      if (ch === "&") {
        st.i++;
        atoms.push({ html: '<span class="math-align"></span>' });
        continue;
      }
      const a = latexAtom(st);
      if (a) atoms.push(a);
    }
    return atoms;
  }

  function latexAtom(st) {
    st.i = latexSkipSpace(st.src, st.i);
    if (st.i >= st.src.length) return { html: "" };
    const ch = st.src[st.i];
    if (ch === "{") {
      const g = latexReadGroup(st.src, st.i);
      st.i = g.pos;
      return { html: latexParse(g.body) };
    }
    if (ch === "\\") return latexCommand(st);
    st.i++;
    if (ch === "~") return { html: "&nbsp;" };
    return { html: esc(ch) };
  }

  function latexCommand(st) {
    const src = st.src;
    let i = st.i + 1;
    if (i >= src.length) { st.i = i; return { html: "\\" }; }
    // 换行
    if (src[i] === "\\") { st.i = i + 1; return { html: "<br>" }; }
    if (!/[A-Za-z]/.test(src[i])) {
      const c = src[i];
      st.i = i + 1;
      if (c === "," || c === ";" || c === ":" || c === " ") return { html: " " };
      if (c === "!") return { html: "" };
      return { html: esc(c) };
    }
    let j = i;
    while (j < src.length && /[A-Za-z]/.test(src[j])) j++;
    const name = src.slice(i, j);
    st.i = j;
    return latexNamed(name, st);
  }

  function latexNamed(name, st) {
    switch (name) {
      case "frac":
      case "dfrac":
      case "tfrac": {
        const a = latexAtom(st);
        const b = latexAtom(st);
        return {
          html: `<span class="math-frac"><span class="num">${latexRenderAtom(a)}</span><span class="den">${latexRenderAtom(b)}</span></span>`,
        };
      }
      case "sqrt": {
        let idx = "";
        st.i = latexSkipSpace(st.src, st.i);
        if (st.src[st.i] === "[") {
          const close = st.src.indexOf("]", st.i);
          if (close > -1) { idx = st.src.slice(st.i + 1, close); st.i = close + 1; }
        }
        const a = latexAtom(st);
        const root = idx ? `<span class="math-root-idx">${latexParse(idx)}</span>` : "";
        return {
          html: `<span class="math-sqrt">${root}√<span class="math-radicand">${latexRenderAtom(a)}</span></span>`,
        };
      }
      case "text":
      case "textrm":
      case "mathrm":
      case "operatorname":
      case "mbox":
      case "textbf": {
        st.i = latexSkipSpace(st.src, st.i);
        const g = latexReadGroup(st.src, st.i);
        st.i = g.pos;
        return { html: `<span class="math-text">${esc(g.body)}</span>` };
      }
      case "mathbf":
      case "boldsymbol":
      case "bm": {
        const a = latexAtom(st);
        return { html: `<strong class="math-text">${latexRenderAtom(a)}</strong>` };
      }
      case "mathbb":
      case "mathcal":
      case "mathscr":
      case "mathfrak": {
        const a = latexAtom(st);
        return { html: `<span class="math-text">${latexRenderAtom(a)}</span>` };
      }
      case "binom": {
        const a = latexAtom(st);
        const b = latexAtom(st);
        return {
          html: `<span class="math-matrix"><span class="math-mdelim is-paren is-left"></span><span class="math-mgrid"><span class="math-mrow"><span class="math-mcell">${latexRenderAtom(a)}</span></span><span class="math-mrow"><span class="math-mcell">${latexRenderAtom(b)}</span></span></span><span class="math-mdelim is-paren is-right"></span></span>`,
        };
      }
      case "mathit":
      case "textit": {
        st.i = latexSkipSpace(st.src, st.i);
        const g = latexReadGroup(st.src, st.i);
        st.i = g.pos;
        return { html: `<em class="math-text">${esc(g.body)}</em>` };
      }
      case "left":
      case "right": {
        st.i = latexSkipSpace(st.src, st.i);
        const c = st.src[st.i] || "";
        if (c === ".") { st.i += 1; return { html: "" }; }
        if (c === "\\") {
          const nxt = st.src[st.i + 1] || "";
          if (nxt === "{" || nxt === "}") { st.i += 2; return { html: nxt }; }
          if (nxt === "|") { st.i += 2; return { html: "‖" }; }
          st.i += 2;
          return { html: esc(nxt) };
        }
        st.i += c ? 1 : 0;
        return { html: esc(c) };
      }
      case "begin": {
        st.i = latexSkipSpace(st.src, st.i);
        const g = latexReadGroup(st.src, st.i);
        st.i = g.pos;
        const env = g.body.trim();
        const endTag = `\\end{${env}}`;
        const endIdx = st.src.indexOf(endTag, st.i);
        const body = endIdx >= 0 ? st.src.slice(st.i, endIdx) : st.src.slice(st.i);
        st.i = endIdx >= 0 ? endIdx + endTag.length : st.src.length;
        return { html: latexEnvironment(env, body) };
      }
      case "end": {
        // 理论上 begin 已经整段吃掉；这里兜底吞掉残留的 {env}
        st.i = latexSkipSpace(st.src, st.i);
        const g = latexReadGroup(st.src, st.i);
        st.i = g.pos;
        return { html: "" };
      }
      default:
        break;
    }
    if (name in LATEX_ACCENTS) {
      const a = latexAtom(st);
      // 角标/上标挂到 accent 外面：横线只盖字母本体，别顺着行内盒画到角标上。
      const parts = splitTrailingScripts(latexRenderAtom(a));
      return { html: `<span class="math-${LATEX_ACCENTS[name]}">${parts.base}</span>${parts.scripts}` };
    }
    if (name in LATEX_BIGOPS) {
      return { html: `<span class="math-bigop">${LATEX_BIGOPS[name]}</span>` };
    }
    if (name in LATEX_UPRIGHT) {
      return { html: `<span class="math-op">${LATEX_UPRIGHT[name]}</span>` };
    }
    const sym = LATEX_SYMBOLS["\\" + name];
    if (sym !== undefined) return { html: esc(sym) };
    // 未知命令：退化成直立文字，绝不把反斜杠/命令名当正文漏出去
    return { html: `<span class="math-text">${esc(name)}</span>` };
  }

  // 按 \\ 切行（跳过花括号内与 \ 转义）
  function latexSplitRows(body) {
    const rows = [];
    let depth = 0;
    let cur = "";
    for (let i = 0; i < body.length; i++) {
      const ch = body[i];
      if (ch === "\\") {
        if (body[i + 1] === "\\" && depth === 0) { rows.push(cur); cur = ""; i++; continue; }
        cur += ch;
        if (i + 1 < body.length) cur += body[++i];
        continue;
      }
      if (ch === "{") depth++;
      else if (ch === "}") depth = Math.max(0, depth - 1);
      cur += ch;
    }
    rows.push(cur);
    return rows.map((r) => r.trim()).filter((r) => r.length > 0);
  }

  function latexEnvironment(env, body) {
    const rows = latexSplitRows(body);
    const cells = rows.map((r) => r.split("&").map((c) => latexParse(c)));
    if (/matrix|array/i.test(env)) {
      const grid = cells
        .map((cs) => `<span class="math-mrow">${cs.map((c) => `<span class="math-mcell">${c}</span>`).join("")}</span>`)
        .join("");
      // 括号用 CSS 画：字符版 "(" "[" 拉高后字形会断，跨浏览器不一致
      const kind = /pmatrix/.test(env) ? "is-paren" : /bmatrix/.test(env) ? "is-bracket" : /vmatrix/.test(env) ? "is-bar" : "";
      const left = kind ? `<span class="math-mdelim ${kind} is-left"></span>` : "";
      const right = kind ? `<span class="math-mdelim ${kind} is-right"></span>` : "";
      return `<span class="math-matrix">${left}<span class="math-mgrid">${grid}</span>${right}</span>`;
    }
    if (/cases/i.test(env)) {
      const lines = cells
        .map(
          (cs) =>
            `<span class="math-case-row"><span class="math-case-expr">${cs[0] || ""}</span>` +
            (cs.length > 1 ? `<span class="math-case-cond">${cs.slice(1).join("")}</span>` : "") +
            `</span>`
        )
        .join("");
      return `<span class="math-cases"><span class="math-cases-brace">{</span><span class="math-cases-body">${lines}</span></span>`;
    }
    // aligned / align / gathered / split / equation：按行堆叠
    return `<span class="math-lines">${cells.map((cs) => `<span class="math-line">${cs.join("")}</span>`).join("")}</span>`;
  }


  function renderTex(expr, displayMode, output = "html", { showError = false } = {}) {
    const cleaned = normalizeTexExpr(expr);
    if (!cleaned) return "";
    if (window.katex && typeof window.katex.renderToString === "function") {
      const options = {
        displayMode: Boolean(displayMode),
        output,
        strict: false,
        trust: false,
        macros: Object.assign({}, KATEX_MACROS),
      };
      try {
        return window.katex.renderToString(cleaned, { ...options, throwOnError: true });
      } catch (_err) {
        if (showError) return `<span class="ne-math-error" title="点击编辑公式源码">公式有误</span>`;
          if (String(_err?.message || "").includes("Undefined control sequence")) return latexParse(cleaned);
        // 半截或不规范的 LaTeX：让 katex 自己标出问题处，但排版仍是公式。
        try {
          return window.katex.renderToString(cleaned, { ...options, throwOnError: false, errorColor: "inherit" });
        } catch (_err2) {
          return `<code class="math-raw">${esc(cleaned)}</code>`;
        }
      }
    }
    return latexParse(cleaned);
  }

  // 行内 $...$ 很容易误伤（「花了 $5 到 $10」），先做一次像不像公式的判断
  function looksLikeMath(expr) {
    const t = String(expr == null ? "" : expr).trim();
    if (!t) return false;
    if (/^\d+(?:[.,]\d+)?\s+[\u4e00-\u9fa5]/.test(t)) return false;
    if (/\\[A-Za-z]+/.test(t)) return true;
    if (/[\^_{}=<>+\-*/±×÷≤≥≠≈∑∏∫√∞∂|\[\]!%∼∝∈∉⊂⊆∪∩⊕⊗∵∴]/.test(t)) return true;
    if (/[\u4e00-\u9fa5]/.test(t)) return false;
    return /^[A-Za-z0-9α-ωΑ-Ω\s.,':;()\[\]|/\\+-]+$/.test(t);
  }

  function polishMathText(raw, { mathOnly = false } = {}) {
    const orig = String(raw == null ? "" : raw);
    if (!orig.trim()) return { text: orig, changed: false };

    const vault = [];
    const keep = (chunk) => {
      const k = `\u0000P${vault.length}\u0000`;
      vault.push(chunk);
      return k;
    };

    let s = orig;

    // 1. 保护围栏代码块、行内代码、链接与出处徽章
    s = s.replace(/```[\s\S]*?```/g, (m) => keep(m));
    s = s.replace(/`[^`\n]+`/g, (m) => keep(m));
    s = s.replace(/https?:\/\/[^\s)）】>]+/g, (m) => keep(m));
    s = s.replace(/【出处：[^】]{1,80}】/g, (m) => keep(m));
    s = repairControlEscapes(s).replace(/\r\n/g, "\n");

    // 2. 修复字面双转义换行 \\n（排除 \neq / \nu / \nabla / \notin / \neg 等 LaTeX 命令）与紧贴标题
    if (!mathOnly) {
      s = s.replace(
        /\\n(?!(?:eq|e|u|abla|otin|i|eg|less|gtr|leq|geq|atural|ewcommand|olimits|ormalsize)(?![A-Za-z]))/g,
        "\n"
      );
      s = s.replace(/^(#{1,4})([^\s#])/gm, "$1 $2");
    }

    // 3. 修复全角美元符、误转义 \$...\$、首尾多余空格 $ expr $ 与混搭定界符 \(...$ / $...\)
    s = s.replace(/＄([^＄\n]{1,400}?)＄/g, (m, inner) => !mathOnly || looksLikeMath(inner) ? `$${inner.trim()}$` : m);
    s = s.replace(/\\\$([^$\n]{1,300}?)\\\$/g, (m, inner) => (looksLikeMath(inner) ? `$${inner.trim()}$` : m));
    s = s.replace(/\\\(([^$()\n]{1,240}?)\$(?!\$)/g, (_m, inner) => `\\(${inner}\\)`);
    s = s.replace(/(?<!\$)\$([^$()\n]{1,240}?)\\\)/g, (_m, inner) => `\\(${inner}\\)`);
    s = s.replace(/(?<!\$)\$\s+([^$\n]{1,300}?)\s+\$(?!\$)/g, (m, inner) => (looksLikeMath(inner) ? `$${inner.trim()}$` : m));

    // 4. 自动补齐行末因截断遗留的半截未闭合定界符（如 `同一组样本 \(x_1` -> `同一组样本 \(x_1\)`）
    s = s
      .split("\n")
      .map((line) => {
        let ln = line;
        const openP = (ln.match(/\\\(/g) || []).length;
        const closeP = (ln.match(/\\\)/g) || []).length;
        if (openP > closeP) {
          const lastOpen = ln.lastIndexOf("\\(");
          const tail = ln.slice(lastOpen + 2);
          if (tail.trim() && !/[\u4e00-\u9fa5]{2,}/.test(tail)) {
            ln = ln + "\\)";
          }
        }
        const openB = (ln.match(/\\\[/g) || []).length;
        const closeB = (ln.match(/\\\]/g) || []).length;
        if (openB > closeB && !mathOnly) {
          const lastOpen = ln.lastIndexOf("\\[");
          const tail = ln.slice(lastOpen + 2);
          if (tail.trim()) ln = ln + "\\]";
        }
        return ln;
      })
      .join("\n");

    // 5. 暂存所有已闭合的合法公式块，避免二次包裹
    s = s.replace(/\$\$[\s\S]{1,2400}?\$\$|\\\[[\s\S]{1,2400}?\\\]|\\\([\s\S]{1,1600}?\\\)|\$([^$\n]{1,1000}?)\$/g, (m, i2) => {
      if (i2 != null && !looksLikeMath(i2)) return m;
      return keep(m);
    });

    // 6. 自动包裹漏写 $ 的裸 LaTeX 命令表达式（如 \sum_{i=1}^n X_i、\operatorname{Var}(X)、\sigma^2）
    s = s.replace(
      /\\(?:d?t?frac|sum|prod|int|iint|oint|lim|sqrt|overline|underline|bar|hat|widehat|tilde|widetilde|vec|operatorname|mathrm|mathbf|mathbb|mathcal|alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega|infty|partial|nabla|pm|mp|times|div|cdot|leq|le|geq|ge|neq|ne|approx|equiv|sim|propto|in|notin|subset|subseteq|cup|cap|to|rightarrow|Rightarrow|Leftrightarrow|because|therefore|oplus|otimes|dots|cdots|ldots)(?![A-Za-z])(?:\s*\{[^{}\n]{0,80}\}|\s*\[[^\]\n]{0,40}\]|[_^](?:\{[^{}\n]{1,40}\}|[A-Za-z0-9+-])|\s+[A-Za-z0-9])*/g,
      (m) => keep(`$${m.trim()}$`)
    );

    // 7. 自动包裹漏写 $ 的裸上下标数学变量（如 X_1, x_i, S_n^2, U_{oc}，严格避开 snake_case 标识符）
    s = s.replace(
      /(?<![A-Za-z0-9_\\])([A-Za-z](?:_(?:\{[^{}\n]{1,32}\}|[0-9]|[ijkmnxyr](?![A-Za-z0-9_]))|\^(?:\{[^{}\n]{1,32}\}|[0-9+-]+))+)(?![A-Za-z0-9_])/g,
      (m) => keep(`$${m}$`)
    );

    // 8. 还原所有保护片段
    let guard = 0;
    while (s.includes("\u0000P") && guard < 6) {
      s = s.replace(/\u0000P(\d+)\u0000/g, (_m, idx) => vault[Number(idx)] || "");
      guard++;
    }

    return { text: s, changed: s !== orig };
  }

  function formatRelTime(ts) {
    if (!ts) return "";
    const diff = Math.max(0, Math.floor(Date.now() / 1000) - Number(ts));
    if (diff < 60) return "刚刚";
    if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
    return `${Math.floor(diff / 86400)} 天前`;
  }

  // 所有 AI 请求共用的等待回显：打字点 + 已用时 + 阶段说明。
  // 讲解、追问、总结、回想、观察都走这一个实现，别各自写一套静态文案。
  function noteShelves(tree) {
    return (tree?.libraries || []).flatMap((library) => (library.shelves || []).map((shelf) => ({
      ...shelf,
      libraryName: library.name,
      label: `${library.name} / ${shelf.name}`,
    })));
  }

  function noteKindLabel(kind) {
    return kind === "notebook" ? "笔记本" : "便签";
  }

  function noteDraftShelf(shelves, draft) {
    return shelves.find((shelf) => shelf.id === draft.shelfId ||
      (!draft.shelfId && shelf.books?.some((book) => book.id === draft.bookId)))?.id;
  }

  function noteMatchExcerpt(content, query) {
    if (!query) return "";
    const text = String(content || "");
    const index = text.toLowerCase().indexOf(query.toLowerCase());
    if (index < 0) return "";
    const start = Math.max(0, index - 24);
    const end = index + query.length + 54;
    return ((start ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "")).replace(/\s+/g, " ");
  }

  function bindNoteResults(search, list, selector) {
    function navigate(event) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      const fromSearch = event.target === search;
      const results = Array.from(list.querySelectorAll(selector));
      const index = results.indexOf(event.target);
      if (!results.length || (!fromSearch && index < 0)) return;
      if (fromSearch && event.key === "Enter") results[0].click();
      else if (event.key === "ArrowDown") results[Math.min(index + 1, results.length - 1)].focus();
      else if (!fromSearch && event.key === "ArrowUp") (results[index - 1] || search).focus();
      else return;
      event.preventDefault();
    }
    search.addEventListener("keydown", navigate);
    list.addEventListener("keydown", navigate);
  }

  window.LearnCore = {
    esc, toast, renderTex, normalizeTexExpr, polishMathText, formatRelTime,
    noteShelves, noteKindLabel, noteDraftShelf, noteMatchExcerpt, bindNoteResults,
  };
})();
