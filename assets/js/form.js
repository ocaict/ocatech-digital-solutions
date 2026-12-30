(() => {
  const form = document.querySelector("#apply-form");
  if (!form) return;
  const messages = JSON.parse(form.dataset.messages || "{}");
  const errors = document.querySelector("#form-errors");
  const name = form.elements.name;
  const phone = form.elements.phone;
  const email = form.elements.email;
  const course = form.elements.course;
  const service = form.elements.service;
  const organisation = form.elements.organisation;
  const teamSize = form.elements.team_size;
  const topic = form.elements.topic;
  const locationInput = form.elements.location;
  const message = form.elements.message;
  const consent = form.elements.consent;
  const counter = document.querySelector("#message-count");
  const source = document.querySelector("#source-page");

  const type = () => form.elements.type?.value || "learn";

  const errorId = (field) => `${field.id || field.name}-error`;

  const clearFieldError = (field) => {
    field.setCustomValidity("");
    field.classList.remove("field-error");
    field.removeAttribute("aria-invalid");
    const id = errorId(field);
    const described = (field.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((token) => token && token !== id);
    if (described.length) field.setAttribute("aria-describedby", described.join(" "));
    else field.removeAttribute("aria-describedby");
    document.getElementById(id)?.remove();
  };

  const clearErrors = () => {
    [name, phone, email, course, service, organisation, teamSize, topic, locationInput, consent].filter(Boolean).forEach(clearFieldError);
    if (errors) {
      errors.replaceChildren();
      errors.hidden = true;
    }
  };

  const addError = (field, text) => {
    if (field) {
      field.setCustomValidity(text);
      field.classList.add("field-error");
      field.setAttribute("aria-invalid", "true");
      const id = errorId(field);
      let note = document.getElementById(id);
      if (!note) {
        note = document.createElement("span");
        note.id = id;
        note.className = "sr-only";
        (field.closest(".form-field") || field.parentElement || field).append(note);
      }
      note.textContent = text;
      const described = (field.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
      if (!described.includes(id)) field.setAttribute("aria-describedby", [...described, id].join(" "));
    }
    if (errors) {
      const line = document.createElement("p");
      line.textContent = text;
      errors.append(line);
    }
  };

  const preselect = () => {
    const params = new URLSearchParams(location.search);
    const selectedCourse = params.get("course");
    const selectedService = params.get("service");
    if (course && selectedCourse && [...course.options].some((option) => option.value === selectedCourse)) {
      course.value = selectedCourse;
    }
    if (service && selectedService && [...service.options].some((option) => option.value === selectedService)) {
      service.value = selectedService;
    }
    if (source) {
      source.value = location.pathname;
    }
    try {
      ["utm_source", "utm_medium", "utm_campaign", "referrer"].forEach((k) => {
        const val = sessionStorage.getItem(`ocatech_${k}`) || params.get(k);
        if (val && form.elements[k]) {
          form.elements[k].value = val;
        }
      });
    } catch {}
  };

  const validate = () => {
    clearErrors();
    if (name && name.value.trim().length < 2) addError(name, messages.name);
    const digits = phone ? phone.value.replace(/[\s-]/g, "") : "";
    if (!/^(?:\+?234|0)[789]\d{9}$/.test(digits)) addError(phone, messages.phone);
    const needsEmail = type() === "learn";
    const emailVal = email ? email.value.trim() : "";
    if (email && ((needsEmail && !emailVal) || (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailVal)))) {
      addError(email, messages.email || "Enter a valid email address for your receipt and portal sign-in.");
    }
    if (type() === "learn" && course && !course.value) addError(course, messages.course);
    if (type() === "service" && service && !service.value) addError(service, messages.service || messages.course);
    if (type() === "team") {
      if (organisation && organisation.value.trim().length < 2) addError(organisation, messages.organisation);
      if (teamSize && !teamSize.value) addError(teamSize, messages.teamSize);
      if (topic && !topic.value) addError(topic, messages.topic);
    }
    if (type() === "service" && locationInput && !locationInput.value.trim()) addError(locationInput, messages.location || "Enter your location or town.");
    if (consent && !consent.checked) addError(consent, messages.consent);
    if (errors && errors.childElementCount) {
      errors.hidden = false;
      return false;
    }
    return true;
  };

  const showSuccess = (firstName, customWaUrl) => {
    const panel = document.createElement("section");
    panel.className = "form-success";
    const heading = document.createElement("h2");
    heading.textContent = firstName ? `${messages.success}, ${firstName}!` : messages.success;
    const text = document.createElement("p");
    text.textContent = messages.successText;
    const link = document.createElement("a");
    link.className = "button button-wa button-full";
    link.href = customWaUrl || form.dataset.whatsapp;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Continue on WhatsApp";
    const notice = document.createElement("span");
    notice.className = "sr-only";
    notice.textContent = " (opens in a new tab)";
    link.append(notice);
    panel.append(heading, text, link);
    form.replaceWith(panel);
  };

  if (message && counter) {
    message.addEventListener("input", () => {
      counter.textContent = `${message.value.length}/600`;
    });
  }
  [name, phone, email, course, service, organisation, teamSize, topic, locationInput, consent].filter(Boolean).forEach((field) => {
    field.addEventListener("input", () => clearFieldError(field));
  });

  preselect();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!validate()) return;
    form.classList.add("is-sending");
    const button = form.querySelector("button[type='submit']");
    const originalContent = button.innerHTML;
    button.textContent = messages.sending || "Processing...";
    const payload = Object.fromEntries(new FormData(form).entries());
    const turnstileToken = form.querySelector('[name="cf-turnstile-response"]')?.value || "";
    if (turnstileToken) payload.turnstileToken = turnstileToken;
    try {
      ["utm_source", "utm_medium", "utm_campaign", "referrer"].forEach((k) => {
        if (!payload[k]) {
          const val = sessionStorage.getItem(`ocatech_${k}`);
          if (val) payload[k] = val;
        }
      });
    } catch {}

    try {
      const response = await fetch("/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      if (response.status === 429) {
        errors.textContent = messages.limit;
        errors.hidden = false;
        return;
      }
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        if (response.status === 400 && result.message === "Verification failed.") {
          errors.textContent = "Please complete the security check and try again.";
          errors.hidden = false;
          window.turnstile?.reset();
          return;
        }
        throw new Error("apply failed");
      }
      const result = await response.json().catch(() => ({}));
      showSuccess(name.value.trim().split(/\s+/)[0], result.whatsappUrl);
    } catch {
      errors.textContent = messages.error;
      errors.hidden = false;
    } finally {
      form.classList.remove("is-sending");
      button.innerHTML = originalContent;
    }
  });
})();
