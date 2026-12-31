# Course workspace UI/UX plan

Goal: make the staff course section read like a modern LMS — one course at a time, a clear course outline, quiet row actions, and fewer boxes inside boxes. No API changes. No new dependencies. Keep drag-and-drop, Up/Down, and the lesson drawer.

## What is wrong now

1. The full course list stays on the page. The workspace opens below it, so the page is long and the builder sits below the fold.
2. The workspace header has three stacked controls (Back to course list, course dropdown, View as learner). The dropdown repeats the list.
3. The curriculum is a stack of boxes inside boxes. Each lesson is a bordered card with the same weight as its module. Every row repeats “Reading”, a “Published” pill, and 4 buttons. The drag handle is in its own bordered box.
4. There is no overview: no module, lesson or duration counts; modules cannot collapse; nothing marks which module you are in on a long page.
5. Edit, Up, Down and Delete look the same. Delete sits next to Down, so a mistap is possible.
6. Tabs are pills, not tabs. They show no counts.
7. On phones, each lesson wraps into several lines of buttons.

## Target structure

Page view: **Course list** or **Course workspace** — one at a time.

Workspace header:
- Back link (“All courses”) as a breadcrumb: Courses / Certificate in Computer.
- Title, status badge, and one meta line: 6 modules · 18 lessons · Hybrid · Free.
- Right side: “View as learner”.
- Underline tabs with counts: Curriculum (6), Classes, Assessments, Reports, Settings.

Curriculum tab:
- Summary strip: modules, lessons, total minutes, published count. “Add module” on the right.
- One card per module, with a header row: drag handle, collapse chevron, module number, title, “3 lessons · 45 min”, status badge, and a “⋯” menu (Edit, Delete).
- Lessons are flat rows inside the module card, divided by thin lines (not separate cards): drag handle, type icon, title, type and duration, Draft badge when not published, and quiet actions (Edit, Move up, Move down, Delete).
- Actions show on hover or focus on desktop. They stay visible on touch screens.
- A quiet “+ Add lesson” row at the end of each module.
- Keep the orange drop line and dragging state. Keep Up/Down for keyboard and touch.

## Phases

### Phase 1 — Workspace view and header
- Opening a course hides the list and shows the workspace at the top of the page. Focus moves to the course heading.
- Remember the open course in the URL (`?course=slug`) so a reload keeps it. “All courses” returns to the list.
- Remove the course dropdown from the workspace (the list is the picker). Keep “View as learner”.
- New header: breadcrumb, title, badge, meta line, actions.
- Tabs become underline tabs with counts. Order: Curriculum, Classes, Assessments, Reports, Settings.
- Mobile: header stacks; tabs scroll sideways or wrap.
- Tests: markup assertions updated.

### Phase 2 — Module accordion
- Summary strip above the modules.
- Module header with handle, collapse chevron, “Module N”, title, counts, badge, and overflow menu (Edit, Delete).
- Collapse and expand each module. Open by default. State kept in memory only.
- Edit form opens inside the module card, under the header.
- Tests: markup and JS assertions updated.

### Phase 3 — Lesson rows
- Replace lesson cards with flat rows in a divided list inside the module card.
- Row content: handle, type icon, title, type · duration, Draft badge only for drafts.
- Actions: Edit and a “⋯” menu (Move up, Move down, Delete) on desktop; always visible on touch. All targets 44 px.
- Quiet “+ Add lesson” row at the end of each module. Clear empty state.
- Drag-and-drop stays: handle in the row, drop line between rows.
- Tests: markup and JS assertions updated.

### Phase 4 — Polish and accessibility
- Keyboard support for the tabs (arrow keys) and for menus (Escape closes).
- Sticky workspace tabs under the top bar (check it does not cover content).
- Live region messages for reorder save and move.
- Focus rings, contrast and 360 px check with screenshots.
- Budgets: CSS under 40 KB compressed; HTML under 60 KB.

## Out of scope
- New API actions or payload changes.
- Cross-module lesson drag (optional later).
- Touch drag support (Up/Down and menus cover touch).
