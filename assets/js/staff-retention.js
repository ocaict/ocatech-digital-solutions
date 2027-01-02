(() => {
  const page = document.querySelector("#admin-page-retention");
  if (!page) return;

  const body = page.querySelector("#retention-body");
  const message = page.querySelector("#retention-msg");
  const reasonInput = page.querySelector("#retention-hold-reason");
  const refreshButton = page.querySelector("#retention-refresh");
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

  function dateLabel(value) {
    return esc(value ? String(value).slice(0, 10) : "—");
  }

  function renderCandidates(candidates) {
    if (!body) return;
    if (!candidates.length) {
      body.innerHTML = '<tr><td colspan="7" class="text-center py-4">No assignment files or progress ticks are due for review.</td></tr>';
      return;
    }
    body.innerHTML = candidates.map((item) => {
      const enrolmentId = esc(item.enrolment_id);
      const name = esc(item.student_name || item.student_id);
      const course = esc(item.course_title);
      const files = Number(item.assignment_file_count) || 0;
      const topicTicks = Number(item.topic_progress_count) || 0;
      const lessonTicks = Number(item.lms_progress_count) || 0;
      const hold = item.hold_reason
        ? `<strong>On hold</strong><br><small>${esc(item.hold_reason)}</small>`
        : "None";
      const action = item.hold_reason
        ? `<button type="button" class="button button-small button-outline" data-retention-action="release" data-enrolment-id="${enrolmentId}" aria-label="Clear retention hold for ${name}, ${course}">Clear hold</button>`
        : `<button type="button" class="button button-small button-quiet" data-retention-action="hold" data-enrolment-id="${enrolmentId}" aria-label="Place retention hold for ${name}, ${course}">Place hold</button>
           <button type="button" class="button button-small button-outline" data-retention-action="cleanup" data-enrolment-id="${enrolmentId}" data-student="${name}" data-course="${course}" data-files="${files}" data-ticks="${topicTicks + lessonTicks}" aria-label="Approve cleanup for ${name}, ${course}">Approve cleanup</button>`;
      return `<tr>
        <td><strong>${name}</strong><br><small>${esc(item.student_id)}<br>${course}</small></td>
        <td>${dateLabel(item.completed_at)}</td>
        <td>${dateLabel(item.expires_at)}</td>
        <td>${files}</td>
        <td>${topicTicks + lessonTicks}<br><small>${topicTicks} topic, ${lessonTicks} lesson</small></td>
        <td>${hold}</td>
        <td><div class="admin-table-actions">${action}</div></td>
      </tr>`;
    }).join("");
  }

  async function loadCandidates() {
    if (loading) return;
    loading = true;
    showMessage("");
    if (body) body.innerHTML = '<tr><td colspan="7" class="text-center py-4">Loading due enrolments…</td></tr>';
    try {
      const response = await fetch("/api/staff/lms?action=retention", { credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.message || "Could not load retention items.");
      renderCandidates(data.candidates || []);
      if (data.has_more) showMessage("Showing the oldest 100 due enrolments. Review these before loading the next set.");
    } catch (error) {
      showMessage(error.message || "Could not load retention items.", "error");
      if (body) body.innerHTML = '<tr><td colspan="7" class="text-center py-4">Could not load retention items.</td></tr>';
    } finally {
      loading = false;
    }
  }

  async function runAction(button) {
    const action = button.getAttribute("data-retention-action");
    const enrolmentId = button.getAttribute("data-enrolment-id") || "";
    let payload;
    let confirmation = "";

    if (action === "hold") {
      const reason = reasonInput?.value.trim() || "";
      if (reason.length < 3) {
        showMessage("Enter a short reason before placing a hold.", "error");
        reasonInput?.focus();
        return;
      }
      payload = { enrolment_id: enrolmentId, hold: true, reason };
    } else if (action === "release") {
      payload = { enrolment_id: enrolmentId, hold: false };
      confirmation = "Clear this retention hold? The item will be eligible for owner-approved cleanup.";
    } else if (action === "cleanup") {
      const files = Number(button.getAttribute("data-files")) || 0;
      const ticks = Number(button.getAttribute("data-ticks")) || 0;
      const who = button.getAttribute("data-student") || "this learner";
      const course = button.getAttribute("data-course") || "this course";
      payload = { enrolment_id: enrolmentId };
      confirmation = `Permanently remove ${files} assignment file(s) and ${ticks} progress tick(s) for ${who} — ${course}? This cannot be undone.`;
    } else {
      return;
    }

    if (confirmation && !window.confirm(confirmation)) return;
    button.disabled = true;
    showMessage(action === "cleanup" ? "Removing the approved files and progress…" : "Saving the retention hold…");
    try {
      const response = await fetch(`/api/staff/lms?action=${action === "cleanup" ? "retention-cleanup" : "retention-hold"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.message || "Could not complete the retention action.");
      await loadCandidates();
      showMessage(data.message || "Retention action complete.");
      if (action === "hold" && reasonInput) reasonInput.value = "";
    } catch (error) {
      await loadCandidates();
      showMessage(error.message || "Could not complete the retention action.", "error");
      button.disabled = false;
    }
  }

  refreshButton?.addEventListener("click", loadCandidates);
  body?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-retention-action]");
    if (button) runAction(button);
  });
  window.addEventListener("staff:pagechange", (event) => {
    if (event.detail?.page === "retention") loadCandidates();
  });
})();
