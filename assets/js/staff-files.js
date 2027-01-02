(() => {
  const page = document.querySelector("#admin-page-files");
  if (!page) return;

  const form = page.querySelector("#staff-files-search");
  const queryInput = page.querySelector("#staff-files-query");
  const statusInput = page.querySelector("#staff-files-status");
  const message = page.querySelector("#staff-files-msg");
  const body = page.querySelector("#staff-files-body");
  let role = "";
  let loading = false;

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[char]));
  }

  function showMessage(text, kind = "success") {
    if (!message) return;
    message.textContent = text;
    message.className = text
      ? `alert-box alert-${kind === "error" ? "error" : "success"}`
      : "alert-box hidden";
  }

  function formatBytes(value) {
    const bytes = Math.max(0, Number(value) || 0);
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
    return Number.isNaN(date.getTime())
      ? esc(value)
      : esc(date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }));
  }

  function purposeLabel(purpose) {
    return ({
      lms: "Course material",
      submissions: "Learner submission",
      receipts: "Receipt",
      materials: "Material",
    })[purpose] || purpose;
  }

  function renderFiles(files) {
    if (!body) return;
    if (!files.length) {
      body.innerHTML = '<tr><td colspan="7" class="text-center py-4">No files match this search.</td></tr>';
      return;
    }
    body.innerHTML = files.map((file) => {
      const key = String(file.object_key || "");
      const encodedKey = encodeURIComponent(key);
      const href = `/api/portal/files/${encodedKey}`;
      const course = file.course_title || file.course_slug || "—";
      const isLinked = Boolean(file.linked_type);
      const isLegacy = file.original_name === "Legacy assignment file"
        && file.content_type === "application/octet-stream"
        && Number(file.size_bytes) === 0;
      let action = `<a class="button button-small button-outline" href="${href}" target="_blank" rel="noopener noreferrer">Open</a>`;
      if (file.status === "delete_pending" && role === "owner" && !isLinked) {
        action += ` <button type="button" class="button button-small button-quiet" data-file-action="retry" data-file-key="${esc(key)}" data-file-name="${esc(file.original_name)}">Retry cleanup</button>`;
      } else if (file.status === "active" && file.purpose === "lms" && !isLinked) {
        action += ` <button type="button" class="button button-small button-quiet" data-file-action="delete" data-file-key="${esc(key)}" data-file-name="${esc(file.original_name)}">Delete</button>`;
      } else if (isLinked) {
        action += ' <span class="text-muted">In use</span>';
      }
      const status = file.status === "delete_pending" ? "Cleanup pending" : "Available";
      const resource = file.content_type ? `<small class="text-muted">${esc(file.content_type)}</small>` : "";
      const size = isLegacy ? "Unknown" : formatBytes(file.size_bytes);
      const uploaded = isLegacy ? "Legacy upload; date unknown" : formatDate(file.uploaded_at);
      return `<tr>
        <td><strong>${esc(file.original_name || "Unnamed file")}</strong>${resource}</td>
        <td>${esc(purposeLabel(file.purpose))}</td>
        <td>${esc(course)}</td>
        <td>${esc(size)}</td>
        <td>${esc(uploaded)}</td>
        <td>${esc(status)}</td>
        <td><div class="admin-table-actions">${action}</div></td>
      </tr>`;
    }).join("");
  }

  async function loadFiles() {
    if (loading) return;
    loading = true;
    showMessage("");
    if (body) body.innerHTML = '<tr><td colspan="7" class="text-center py-4">Loading files…</td></tr>';
    const params = new URLSearchParams({
      q: queryInput?.value.trim() || "",
      status: statusInput?.value || "all",
    });
    try {
      const response = await fetch(`/api/staff/lms?action=files&${params}`, { credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.message || "Could not load files.");
      role = data.role || "";
      renderFiles(data.files || []);
      if (data.has_more) showMessage("Showing the newest 100 matches. Add a search term to narrow the list.");
    } catch (error) {
      showMessage(error.message || "Could not load files.", "error");
      if (body) body.innerHTML = '<tr><td colspan="7" class="text-center py-4">Could not load files.</td></tr>';
    } finally {
      loading = false;
    }
  }

  async function runFileAction(button) {
    const action = button.getAttribute("data-file-action");
    const key = button.getAttribute("data-file-key") || "";
    const name = button.getAttribute("data-file-name") || "this file";
    const retry = action === "retry";
    const question = retry
      ? `Retry removing “${name}” from storage?`
      : `Permanently delete “${name}” from course storage?`;
    if (!window.confirm(question)) return;

    button.disabled = true;
    showMessage(retry ? "Retrying file cleanup…" : "Deleting file…");
    try {
      const response = await fetch(`/api/staff/lms?action=${retry ? "retry-file-deletion" : "delete-file"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ object_key: key }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.message || "Could not complete the file action.");
      await loadFiles();
      showMessage(data.message || "File action complete.");
    } catch (error) {
      await loadFiles();
      showMessage(error.message || "Could not complete the file action.", "error");
      button.disabled = false;
    }
  }

  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    loadFiles();
  });
  body?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-file-action]");
    if (button) runFileAction(button);
  });
  window.addEventListener("staff:pagechange", (event) => {
    if (event.detail?.page === "files") loadFiles();
  });
})();
