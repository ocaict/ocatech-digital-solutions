// Lesson progress enhancement (Phase 3.3).
// The form works without JS; this adds a fetch save, an inline note and a
// move to the next lesson after marking done.
(() => {
  const form = document.querySelector("[data-lms-progress-form]");
  if (!form) return;

  const button = form.querySelector("[data-lms-progress-btn]");
  const doneInput = form.querySelector('input[name="done"]');
  const note = document.querySelector("[data-lms-save-note]");
  const progressWrap = document.querySelector("[data-lms-progress]");
  const progressText = document.querySelector("[data-lms-progress-text]");
  const progressBar = progressWrap ? progressWrap.querySelector("progress") : null;
  const nextUrl = form.dataset.nextUrl || "";

  function updateProgress(progress) {
    if (!progress) return;
    if (progressText) progressText.textContent = `${progress.done} of ${progress.total} lessons done`;
    if (progressBar) {
      progressBar.max = progress.total || 1;
      progressBar.value = progress.done;
      progressBar.setAttribute("aria-label", `Course progress (${progress.percent || 0}%)`);
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!button || button.disabled) return;
    button.disabled = true;
    if (note) note.textContent = "Saving…";

    const body = new URLSearchParams();
    body.set("done", doneInput ? doneInput.value : "1");

    try {
      const res = await fetch(form.getAttribute("action"), {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: body.toString(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.message || "Could not save. Please try again.");

      const done = Boolean(data.done);
      if (done && nextUrl) {
        window.location.assign(nextUrl);
        return;
      }

      updateProgress(data.progress);
      if (doneInput) doneInput.value = done ? "0" : "1";
      button.textContent = done ? "Mark not done" : "Mark done";
      button.classList.toggle("button-outline", done);
      if (note) note.textContent = done ? "Saved as done." : "Saved as not done.";
      button.disabled = false;
    } catch (error) {
      if (note) note.textContent = error.message || "Could not save. Please try again.";
      button.disabled = false;
    }
  });
})();
