// Home course search: filter the published card grid as the visitor types.
// Without JavaScript the form still submits to /courses/?q= and the server filters.
(() => {
  const form = document.querySelector(".home-catalogue .home-search");
  const input = document.querySelector("#home-q");
  const grid = document.querySelector("#home-course-grid");
  if (!form || !input || !grid) return;

  const cards = [...grid.querySelectorAll("[data-home-course]")];

  const apply = () => {
    const needle = input.value.trim().toLowerCase();
    let shown = 0;
    for (const card of grid.querySelectorAll("[data-home-course]")) {
      const text = card.textContent.toLowerCase();
      const match = !needle || text.includes(needle);
      card.hidden = !match;
      if (match) shown += 1;
    }
    let note = grid.querySelector("[data-home-empty]");
    if (!shown) {
      if (!note) {
        note = document.createElement("p");
        note.className = "alert-box alert-info";
        note.setAttribute("role", "status");
        note.dataset.homeEmpty = "";
        note.append(
          document.createTextNode("No course matches that search. Try another word or "),
          Object.assign(document.createElement("a"), { href: "/courses/", textContent: "see all courses" }),
          document.createTextNode("."),
        );
        grid.append(note);
      }
    } else if (note) {
      note.remove();
    }
  };

  if (cards.length) input.addEventListener("input", apply);

  form.addEventListener("submit", (event) => {
    if (!input.value.trim()) event.preventDefault();
  });
})();
