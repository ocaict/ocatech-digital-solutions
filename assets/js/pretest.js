// Computer skills check. Pure helpers are exported for tests; the page
// controller runs only when the quiz markup is present.
const STORAGE_KEY = "ocatech-pretest-v1";
const DATA_URL = "/assets/pretest-data.json";
const COPY = {
  questionOf: (n, total) => `Question ${n} of ${total}`,
  timeLeft: (text) => `${text} left`,
  timeUp: "Time was up, so we marked the answers you had given.",
  previous: "Previous",
  next: "Next",
  review: "Review answers",
  reviewHeading: "Review your answers",
  reviewIntro: "Check each question before you submit. You can go back to any question and change your answer.",
  reviewAll: "All 25 questions answered.",
  reviewMissing: (n) => `${n} ${n === 1 ? "question is" : "questions are"} not answered yet.`,
  reviewAnswered: "Answered",
  reviewUnanswered: "Not answered",
  reviewJump: (n) => `Go to question ${n}`,
  reviewBack: "Back to question 25",
  submit: "Submit answers",
  submitting: "Sending your answers…",
  submitError: "Your answers could not be sent. Check your connection and try again.",
  loadError: "The check could not load. Check your connection, then press Start again.",
  loading: "Loading the questions…",
  answerLabel: "Choose one answer",
  answeredNotice: "Answer saved.",
  resultsHeading: "Your result",
  scoreOf: (correct, total) => `${correct} out of ${total}`,
  percent: (percent) => `${percent}%`,
  topicsHeading: "How you did by topic",
  topicColumn: "Topic",
  resultColumn: "Correct",
  feedbackHeading: "A note from your instructor",
  feedbackNote: "This note is written by an automated assistant and checked against your topic results. It is advice, not a mark.",
  fallbackNote: "Written from your topic results.",
  applyCourse: "Apply for this course",
  applyWanted: "Apply for the course you wanted",
  browseCourses: "Browse courses",
  retake: "Take the check again",
  recommendedLead: "Suggested starting course:",
  passedNoCourse: "You are ready to start any of our courses. Browse the list and pick the one that matches your goal, or ask us for advice.",
  failedNote: "You can still apply for the course you wanted. Talk to us and we will advise you honestly.",
  timedOutNote: "You ran out of time, so this result is a quick picture rather than a full one.",
  minutes: (n) => `${n} ${n === 1 ? "minute" : "minutes"} left.`,
};

export function shuffle(list, rng = Math.random) {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

// Stratified draw: every topic contributes its blueprint share, then the
// whole set is shuffled so topics are mixed. Each item keeps a shuffled
// option order plus the original indexes, because grading uses the original.
export function drawQuestions(pool, rng = Math.random) {
  const byTopic = new Map();
  for (const question of pool.questions) {
    if (!byTopic.has(question.topic)) byTopic.set(question.topic, []);
    byTopic.get(question.topic).push(question);
  }
  const picked = [];
  for (const [topic, share] of Object.entries(pool.blueprint)) {
    const topicPool = shuffle(byTopic.get(topic) || [], rng).slice(0, share);
    if (topicPool.length < share) continue;
    picked.push(...topicPool);
  }
  return shuffle(picked, rng).map((question) => ({
    ...question,
    order: shuffle(question.options.map((_, index) => index), rng),
  }));
}

export function formatClock(remainingMs) {
  const total = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function init(root) {
  const intro = root.querySelector("#pretest-intro");
  const quiz = root.querySelector("#pretest-quiz");
  const result = root.querySelector("#pretest-result");
  const status = root.querySelector("#pretest-status");
  const announce = root.querySelector("#pretest-announce");
  const courseSelect = root.querySelector("[data-pretest-course]");
  const startButton = root.querySelector("[data-pretest-start]");
  if (!intro || !quiz || !result || !status || !courseSelect || !startButton) return;

  let pool = null;
  let dataPromise = null;
  let active = null;
  let timer = null;
  let submitting = false;
  const milestones = new Set();

  const preset = new URLSearchParams(location.search).get("course");
  if (preset && [...courseSelect.options].some((option) => option.value === preset)) courseSelect.value = preset;

  function say(message) {
    if (announce) announce.textContent = message;
  }

  function setStatus(message) {
    status.textContent = message || "";
  }

  function readState() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const state = JSON.parse(raw);
      if (!state || !Array.isArray(state.ids) || !Array.isArray(state.orders) || !Array.isArray(state.answers)) return null;
      if (state.ids.length !== 25 || state.orders.length !== 25 || state.answers.length !== 25) return null;
      return state;
    } catch {
      return null;
    }
  }

  function saveState() {
    if (!active) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
        ids: active.items.map((item) => item.id),
        orders: active.items.map((item) => item.order),
        answers: active.answers,
        index: active.index,
        startedAt: active.startedAt,
        deadline: active.deadline,
        course: active.course,
      }));
    } catch {
      // Private mode: the check still works, it just cannot survive a refresh.
    }
  }

  function clearState() {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing to clear when storage is blocked.
    }
  }

  function loadPool() {
    if (!dataPromise) {
      dataPromise = fetch(DATA_URL, { headers: { Accept: "application/json" } })
        .then((response) => {
          if (!response.ok) throw new Error("bad-response");
          return response.json();
        })
        .then((data) => {
          pool = data;
          return data;
        });
    }
    return dataPromise;
  }

  function itemsFromSaved(saved) {
    const byId = new Map(pool.questions.map((question) => [question.id, question]));
    const items = saved.ids.map((id, index) => {
      const question = byId.get(id);
      if (!question) return null;
      const order = saved.orders[index];
      return { ...question, order, options: question.options };
    });
    if (items.some((item) => !item)) return null;
    return items;
  }

  function stopClock() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function clockNode() {
    return quiz.querySelector("[data-pretest-clock]");
  }

  function paintClock() {
    if (!active) return;
    const clock = clockNode();
    if (!clock) return;
    const remaining = active.deadline - Date.now();
    clock.textContent = COPY.timeLeft(formatClock(remaining));
    clock.classList.toggle("is-low", remaining <= 120000);
    if (remaining <= 300000 && !milestones.has(300000)) {
      milestones.add(300000);
      say(COPY.minutes(5));
    }
    if (remaining <= 120000 && !milestones.has(120000)) {
      milestones.add(120000);
      say(COPY.minutes(2));
    }
    if (remaining <= 60000 && !milestones.has(60000)) {
      milestones.add(60000);
      say(COPY.minutes(1));
    }
  }

  function tick() {
    if (!active) return;
    if (active.deadline - Date.now() <= 0) {
      stopClock();
      if (clockNode()) clockNode().textContent = COPY.timeLeft("0:00");
      submit(true);
      return;
    }
    paintClock();
  }

  function startClock() {
    stopClock();
    paintClock();
    timer = setInterval(tick, 500);
  }

  function showScreen(focus) {
    quiz.hidden = false;
    intro.hidden = true;
    result.hidden = true;
    setStatus("");
    if (focus) focusHeading(quiz);
  }

  function focusHeading(container) {
    const heading = container.querySelector("[data-pretest-heading]");
    if (heading) heading.focus({ preventScroll: false });
  }

  function progressBar(value, max) {
    const bar = document.createElement("progress");
    bar.className = "pretest-progress";
    bar.max = max;
    bar.value = value;
    bar.setAttribute("aria-label", "Question progress");
    return bar;
  }

  function quizHead(line) {
    const head = make("div", "pretest-head");
    const progress = make("p", "pretest-progress-text", line);
    const clock = make("p", "pretest-clock");
    clock.dataset.pretestClock = "";
    clock.textContent = COPY.timeLeft(formatClock(active.deadline - Date.now()));
    clock.classList.toggle("is-low", active.deadline - Date.now() <= 120000);
    head.append(progress, clock);
    return head;
  }

  function renderQuestion(focus = true) {
    const index = active.index;
    const item = active.items[index];
    const total = active.items.length;
    quiz.replaceChildren();

    quiz.append(quizHead(COPY.questionOf(index + 1, total)), progressBar(index + 1, total));

    const fieldset = make("fieldset", "pretest-question");
    const legend = make("legend", "sr-only", `${COPY.questionOf(index + 1, total)}. ${COPY.answerLabel}`);
    const heading = make("h2", "pretest-question-text", item.prompt);
    heading.tabIndex = -1;
    heading.dataset.pretestHeading = "";
    const options = make("div", "pretest-options");
    item.order.forEach((original, position) => {
      const label = make("label", "pretest-option");
      const input = make("input");
      input.type = "radio";
      input.name = "pretest-answer";
      input.value = String(original);
      input.id = `pretest-option-${position}`;
      if (active.answers[index] === original) input.checked = true;
      input.addEventListener("change", () => {
        active.answers[index] = Number(input.value);
        saveState();
        label.classList.add("is-picked");
        quiz.querySelectorAll(".pretest-option.is-picked").forEach((other) => {
          if (other !== label) other.classList.remove("is-picked");
        });
        say(COPY.answeredNotice);
      });
      if (active.answers[index] === original) label.classList.add("is-picked");
      const text = make("span", "pretest-option-text", item.options[original]);
      label.append(input, text);
      options.append(label);
    });
    fieldset.append(legend, heading, options);

    const nav = make("div", "pretest-nav");
    const previous = make("button", "button button-quiet", COPY.previous);
    previous.type = "button";
    previous.disabled = index === 0;
    previous.addEventListener("click", () => {
      if (active.index > 0) {
        active.index -= 1;
        saveState();
        renderQuestion();
      }
    });
    const next = make("button", "button", index === total - 1 ? COPY.review : COPY.next);
    next.type = "button";
    next.addEventListener("click", () => {
      if (active.index === total - 1) {
        renderReview();
      } else {
        active.index += 1;
        saveState();
        renderQuestion();
      }
    });
    nav.append(previous, next);
    quiz.append(fieldset, nav);
    showScreen(focus);
  }

  function shorten(text) {
    const clean = String(text || "").trim();
    return clean.length > 72 ? `${clean.slice(0, 69).trimEnd()}…` : clean;
  }

  function renderReview(focus = true) {
    const total = active.items.length;
    const missing = active.answers.filter((answer) => answer === null).length;
    quiz.replaceChildren();
    quiz.append(quizHead(COPY.reviewHeading), progressBar(total, total));

    const card = make("div", "pretest-card pretest-review-card");
    const heading = make("h2", "pretest-question-text", COPY.reviewHeading);
    heading.tabIndex = -1;
    heading.dataset.pretestHeading = "";
    const intro = make("p", "", COPY.reviewIntro);
    const count = make("p", `pretest-review-count${missing ? " has-missing" : ""}`, missing ? COPY.reviewMissing(missing) : COPY.reviewAll);
    card.append(heading, intro, count);

    const list = make("ol", "pretest-review-list");
    active.items.forEach((item, index) => {
      const answered = active.answers[index] !== null;
      const row = make("li", `pretest-review-row${answered ? "" : " is-unanswered"}`);
      const number = make("span", "pretest-review-num", String(index + 1));
      const body = make("span", "pretest-review-body");
      const text = make("span", "pretest-review-text", shorten(item.prompt));
      const state = make("span", "pretest-review-state", answered ? COPY.reviewAnswered : COPY.reviewUnanswered);
      if (answered) {
        const picked = item.options[active.answers[index]];
        body.append(text, make("span", "pretest-review-pick", `Your answer: ${picked}`), state);
      } else {
        body.append(text, state);
      }
      const jump = make("button", "pretest-review-jump", COPY.reviewJump(index + 1));
      jump.type = "button";
      jump.addEventListener("click", () => {
        active.index = index;
        saveState();
        renderQuestion();
      });
      row.append(number, body, jump);
      list.append(row);
    });

    const actions = make("div", "pretest-review-actions");
    const submitButton = make("button", "button", COPY.submit);
    submitButton.type = "button";
    submitButton.addEventListener("click", () => submit(false));
    const back = make("button", "button button-quiet", COPY.reviewBack);
    back.type = "button";
    back.addEventListener("click", () => {
      active.index = total - 1;
      saveState();
      renderQuestion();
    });
    actions.append(submitButton, back);
    card.append(list, actions);
    quiz.append(card);
    showScreen(focus);
  }

  function applyUrl(slug) {
    return `/apply/?course=${encodeURIComponent(slug)}`;
  }

  function renderResult(data) {
    stopClock();
    clearState();
    active = null;
    quiz.hidden = true;
    intro.hidden = true;
    result.hidden = false;
    result.replaceChildren();

    const card = make("div", "pretest-card pretest-result-card");
    const eyebrow = make("p", "pretest-result-eyebrow", COPY.resultsHeading);
    const score = make("p", "pretest-score");
    score.append(make("strong", "", String(data.correct)), document.createTextNode(` out of ${data.total}`));
    const percent = make("p", "pretest-percent", COPY.percent(data.percent));
    const heading = make("h2", "pretest-result-heading", data.bandHeading || COPY.resultsHeading);
    heading.tabIndex = -1;
    heading.dataset.pretestHeading = "";
    card.append(eyebrow, score, percent, heading, make("p", "pretest-result-reason", data.bandReason || ""));
    if (data.timedOut) card.append(make("p", "pretest-small", COPY.timedOutNote));

    if (data.recommended) {
      const suggested = make("p", "pretest-recommended");
      suggested.append(make("span", "", COPY.recommendedLead), document.createTextNode(" "));
      const link = make("a", "text-link", data.recommended.title);
      link.href = `/courses/${encodeURIComponent(data.recommended.slug)}/`;
      suggested.append(link);
      card.append(suggested);
    } else if (data.passed) {
      card.append(make("p", "pretest-recommended", COPY.passedNoCourse));
    }
    if (data.chosen && !data.passed && data.chosen.slug !== (data.recommended && data.recommended.slug)) {
      card.append(make("p", "pretest-small", COPY.failedNote));
    }

    const actions = make("div", "hero-actions pretest-actions");
    const chosenApply = data.chosen ? data.chosen.slug : data.recommended ? data.recommended.slug : "";
    if (chosenApply) {
      const apply = make("a", "button", COPY.applyCourse);
      apply.href = applyUrl(chosenApply);
      actions.append(apply);
    } else {
      const browse = make("a", "button", COPY.browseCourses);
      browse.href = "/courses/";
      actions.append(browse);
    }
    if (data.whatsappUrl) {
      const wa = make("a", "button button-wa", "Chat on WhatsApp");
      wa.href = data.whatsappUrl;
      wa.target = "_blank";
      wa.rel = "noopener noreferrer";
      actions.append(wa);
    }
    const retake = make("button", "button button-quiet", COPY.retake);
    retake.type = "button";
    retake.addEventListener("click", () => {
      result.hidden = true;
      result.replaceChildren();
      intro.hidden = false;
      milestones.clear();
      startButton.focus();
    });
    actions.append(retake);
    card.append(actions);

    const note = make("section", "pretest-feedback");
    note.append(make("h3", "", COPY.feedbackHeading), make("p", "", data.feedback.text));
    note.append(make("p", "pretest-small", data.feedback.source === "ai" ? COPY.feedbackNote : COPY.fallbackNote));
    card.append(note);

    const topics = make("section", "pretest-topics-result");
    topics.append(make("h3", "", COPY.topicsHeading));
    const table = make("table", "pretest-table");
    const thead = make("thead");
    const headRow = make("tr");
    const thTopic = make("th", "", COPY.topicColumn);
    thTopic.scope = "col";
    const thScore = make("th", "", COPY.resultColumn);
    thScore.scope = "col";
    headRow.append(thTopic, thScore);
    thead.append(headRow);
    const tbody = make("tbody");
    for (const topic of data.topics) {
      const row = make("tr");
      const name = make("th", "", topic.label);
      name.scope = "row";
      row.append(name, make("td", "", `${topic.correct} of ${topic.total}`));
      tbody.append(row);
    }
    table.append(thead, tbody);
    topics.append(table);
    card.append(topics);

    result.append(card);
    result.focus();
    say(`Result: ${COPY.scoreOf(data.correct, data.total)}. ${data.bandHeading || ""}`);
  }

  function showSubmitError(message) {
    setStatus(message);
    const retry = make("button", "button", "Try sending again");
    retry.type = "button";
    retry.addEventListener("click", () => {
      setStatus("");
      submit(active ? active.deadline - Date.now() <= 0 : false);
    });
    status.append(" ", retry);
  }

  async function submit(timedOut) {
    if (!active || submitting) return;
    submitting = true;
    stopClock();
    setStatus(COPY.submitting);
    const answers = [];
    active.answers.forEach((choice, index) => {
      if (choice !== null) answers.push({ id: active.items[index].id, choice });
    });
    const payload = {
      answers,
      course: active.course || undefined,
      elapsedSeconds: Math.min(1500, Math.max(0, Math.round((Date.now() - active.startedAt) / 1000))),
      timedOut: Boolean(timedOut),
    };
    const snapshot = active;
    try {
      const response = await fetch("/api/pretest", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => null);
      submitting = false;
      if (!response.ok || !data || !data.ok) {
        active = snapshot;
        setStatus((data && data.message) || COPY.submitError);
        showSubmitError((data && data.message) || COPY.submitError);
        submitting = false;
        return;
      }
      setStatus("");
      renderResult(data);
    } catch {
      submitting = false;
      active = snapshot;
      showSubmitError(COPY.submitError);
    }
  }

  async function begin(saved) {
    startButton.disabled = true;
    setStatus(COPY.loading);
    let data;
    try {
      data = await loadPool();
    } catch {
      startButton.disabled = false;
      setStatus(COPY.loadError);
      return;
    }
    startButton.disabled = false;
    setStatus("");
    if (saved) {
      const items = itemsFromSaved(saved);
      if (items) {
        active = {
          items,
          answers: saved.answers.map((choice) => (Number.isInteger(choice) ? choice : null)),
          index: Math.min(Math.max(saved.index || 0, 0), 24),
          startedAt: saved.startedAt || Date.now(),
          deadline: saved.deadline || Date.now() + data.timeLimitSeconds * 1000,
          course: saved.course || "",
        };
        if (active.deadline - Date.now() <= 0) {
          submit(true);
          return;
        }
        startClock();
        renderQuestion();
        return;
      }
    }
    const items = drawQuestions(data);
    active = {
      items,
      answers: Array(items.length).fill(null),
      index: 0,
      startedAt: Date.now(),
      deadline: Date.now() + data.timeLimitSeconds * 1000,
      course: courseSelect.value,
    };
    saveState();
    startClock();
    renderQuestion();
  }

  startButton.addEventListener("click", () => {
    begin(null);
  });

  const saved = readState();
  if (saved) {
    begin(saved);
  }
}

if (typeof document !== "undefined") {
  const root = document.querySelector("[data-pretest]");
  if (root) init(root);
}
