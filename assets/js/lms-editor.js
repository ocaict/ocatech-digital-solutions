// Rich text editor for staff lesson, project and quiz fields.
// Uses contenteditable and document.execCommand only, with no inline styles,
// so the strict CSP stays the same. The hidden textarea keeps the field name
// and the server sanitizes the HTML before it is saved.
(function () {
  "use strict";

  function plainToHtml(value) {
    const text = String(value || "").replace(/\r\n?/g, "\n").trim();
    if (!text) return "";
    const out = [];
    for (const block of text.split(/\n{2,}/)) {
      const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
      if (!lines.length) continue;
      if (lines.every((line) => /^[-*]\s+/.test(line))) {
        const items = lines
          .map((line) => `<li>${escapeHtml(line.replace(/^[-*]\s+/, ""))}</li>`)
          .join("");
        out.push(`<ul>${items}</ul>`);
      } else {
        out.push(`<p>${lines.map((line) => escapeHtml(line)).join("<br>")}</p>`);
      }
    }
    return out.join("\n");
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[char]));
  }

  function button(label, action, text, extra) {
    return `<button type="button" class="lms-rte-btn" data-rte-action="${action}" aria-label="${label}" title="${label}"${extra || ""}>${text}</button>`;
  }

  function buildToolbar(labelText) {
    const bar = document.createElement("div");
    bar.className = "lms-rte-toolbar";
    bar.setAttribute("role", "toolbar");
    bar.setAttribute("aria-label", `${labelText} formatting`);
    bar.innerHTML =
      `<label class="sr-only" data-rte-style-label>Text style</label>` +
      `<select class="lms-rte-select" data-rte-style aria-label="Text style">` +
      `<option value="p">Paragraph</option><option value="h2">Heading 2</option><option value="h3">Heading 3</option>` +
      `</select>` +
      button("Bold", "bold", "<strong>B</strong>") +
      button("Italic", "italic", "<em>I</em>") +
      button("Bullet list", "ul", "Bullets") +
      button("Numbered list", "ol", "Numbers") +
      button("Add link", "link", "Link") +
      button("Code block", "code", "Code") +
      button("Clear formatting", "clear", "Clear") +
      `<button type="button" class="lms-rte-btn lms-rte-source-btn" data-rte-action="source" aria-pressed="false">Edit HTML</button>`;
    return bar;
  }

  function enhance(textarea, options = {}) {
    if (!textarea) return null;
    if (textarea._lmsRte) return textarea._lmsRte;
    const max = Number(options.max || textarea.getAttribute("maxlength") || 8000);
    const label = textarea.id ? document.querySelector(`label[for="${textarea.id}"]`) : null;
    const labelText = options.label || (label ? label.textContent.trim() : "Text");
    [...document.querySelectorAll(`label[for="${textarea.id}"]`)].forEach((item) => {
      item.setAttribute("for", `${textarea.id}-area`);
    });

    const wrap = document.createElement("div");
    wrap.className = "lms-rte";
    const toolbar = buildToolbar(labelText);
    const area = document.createElement("div");
    area.className = "lms-rte-area";
    area.id = `${textarea.id}-area`;
    area.setAttribute("contenteditable", "true");
    area.setAttribute("role", "textbox");
    area.setAttribute("aria-multiline", "true");
    if (labelText) area.setAttribute("aria-label", labelText);
    const source = document.createElement("textarea");
    source.className = "lms-rte-source hidden";
    source.rows = 8;
    source.spellcheck = false;
    source.setAttribute("aria-label", `${labelText} HTML`);
    wrap.append(toolbar, area, source);

    textarea.classList.add("hidden");
    textarea.tabIndex = -1;
    textarea.setAttribute("aria-hidden", "true");
    textarea.parentNode.insertBefore(wrap, textarea.nextSibling);

    const state = { area, source, toolbar, max, savedRange: null, lastHtml: "" };
    textarea._lmsRte = state;

    function valueOf() {
      return source.classList.contains("hidden") ? area.innerHTML : source.value;
    }

    function setValue(value, format) {
      const raw = String(value ?? "");
      const html = format === "html" ? raw : plainToHtml(raw);
      area.innerHTML = html;
      source.value = html;
      state.lastHtml = html;
      textarea.value = raw;
    }

    function sync() {
      textarea.value = valueOf();
    }

    function saveSelection() {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      const range = sel.getRangeAt(0);
      if (area.contains(range.commonAncestorContainer)) state.savedRange = range.cloneRange();
    }

    function restoreSelection() {
      area.focus();
      if (!state.savedRange) return;
      const sel = window.getSelection();
      if (!sel) return;
      sel.removeAllRanges();
      sel.addRange(state.savedRange);
    }

    function closestBlock(node) {
      let el = node && node.nodeType === 3 ? node.parentElement : node;
      while (el && el !== area) {
        if (/^(P|H2|H3|LI|PRE|BLOCKQUOTE)$/.test(el.tagName)) return el;
        el = el.parentElement;
      }
      return null;
    }

    function refreshToolbar() {
      const style = toolbar.querySelector("[data-rte-style]");
      const sel = window.getSelection();
      if (!style || !sel || !sel.rangeCount) return;
      const block = closestBlock(sel.getRangeAt(0).startContainer);
      const tag = block ? block.tagName.toLowerCase() : "p";
      style.value = tag === "h2" || tag === "h3" ? tag : "p";
      const code = toolbar.querySelector('[data-rte-action="code"]');
      if (code) code.setAttribute("aria-pressed", block && block.tagName === "PRE" ? "true" : "false");
    }

    function run(action, arg) {
      restoreSelection();
      if (action === "bold") document.execCommand("bold");
      else if (action === "italic") document.execCommand("italic");
      else if (action === "ul") document.execCommand("insertUnorderedList");
      else if (action === "ol") document.execCommand("insertOrderedList");
      else if (action === "block") {
        document.execCommand("formatBlock", false, `<${arg}>`);
      } else if (action === "code") {
        const sel = window.getSelection();
        const block = sel && sel.rangeCount ? closestBlock(sel.getRangeAt(0).startContainer) : null;
        document.execCommand("formatBlock", false, block && block.tagName === "PRE" ? "<p>" : "<pre>");
      } else if (action === "clear") {
        document.execCommand("removeFormat");
        document.execCommand("formatBlock", false, "<p>");
      } else if (action === "link") {
        const sel = window.getSelection();
        const url = window.prompt("Link address (https://…, mailto: or a page on this site)", "https://");
        if (url === null) return;
        const link = url.trim();
        const safe = /^(https?:\/\/|mailto:)/i.test(link) || (link.startsWith("/") && !link.startsWith("//"));
        if (!safe) {
          window.alert("Enter a link that starts with https://, http://, mailto: or /.");
          return;
        }
        if (!sel || !sel.rangeCount || sel.getRangeAt(0).collapsed) {
          window.alert("Select the text you want to link first.");
          return;
        }
        document.execCommand("createLink", false, link);
      }
      saveSelection();
      sync();
      refreshToolbar();
    }

    function toggleSource() {
      const buttonEl = toolbar.querySelector('[data-rte-action="source"]');
      const showingSource = source.classList.contains("hidden");
      if (showingSource) {
        source.value = area.innerHTML;
        area.classList.add("hidden");
        source.classList.remove("hidden");
        if (buttonEl) {
          buttonEl.textContent = "Back to editor";
          buttonEl.setAttribute("aria-pressed", "true");
        }
        source.focus();
      } else {
        area.innerHTML = source.value;
        source.classList.add("hidden");
        area.classList.remove("hidden");
        if (buttonEl) {
          buttonEl.textContent = "Edit HTML";
          buttonEl.setAttribute("aria-pressed", "false");
        }
        area.focus();
      }
      sync();
    }

    toolbar.addEventListener("mousedown", (event) => {
      if (event.target.closest("button")) event.preventDefault();
    });
    toolbar.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-rte-action]");
      if (!btn) return;
      const action = btn.getAttribute("data-rte-action");
      if (action === "source") {
        toggleSource();
        return;
      }
      run(action);
    });
    toolbar.addEventListener("change", (event) => {
      const select = event.target.closest("[data-rte-style]");
      if (!select) return;
      run("block", select.value);
    });

    document.addEventListener("selectionchange", () => {
      saveSelection();
      refreshToolbar();
    });
    area.addEventListener("blur", saveSelection);
    area.addEventListener("input", sync);
    source.addEventListener("input", sync);
    area.addEventListener("paste", (event) => {
      const text = event.clipboardData ? event.clipboardData.getData("text/plain") : "";
      if (!text) return;
      event.preventDefault();
      document.execCommand("insertText", false, text);
      sync();
    });
    textarea.form?.addEventListener("submit", sync);
    textarea.addEventListener("change", sync);

    state.setValue = setValue;
    state.sync = sync;
    state.labelText = labelText;
    state.format = options.format === "html" ? "html" : "text";
    const initial = textarea.value;
    setValue(initial, options.format);
    return state;
  }

  function setValue(textarea, value, format) {
    const state = enhance(textarea, { max: textarea?.getAttribute("maxlength") ? Number(textarea.getAttribute("maxlength")) : undefined, format });
    if (!state) return;
    state.setValue(value, format);
    state.format = format === "html" ? "html" : "text";
  }

  function sync(textarea) {
    if (textarea && textarea._lmsRte) textarea._lmsRte.sync();
  }

  function syncAll(root) {
    if (!root) return;
    const list = root.matches && root.matches("textarea") ? [root] : [];
    list.push(...root.querySelectorAll("textarea"));
    for (const item of list) if (item._lmsRte) item._lmsRte.sync();
  }

  window.LmsEditor = { enhance, setValue, sync, syncAll, plainToHtml };
})();
