-- Phase 3.9: clean old materials and publish the Certificate in Computer course.
-- Run after a backup. Safe to run again: the lesson and module inserts skip rows
-- that already exist, and the table drop is protected.

DROP TABLE IF EXISTS materials;

-- Modules for Certificate in Computer (custom course slug certificate-in-computer).
INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'certificate-in-computer', 'Week 1: Computer basics and Windows', 1, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'certificate-in-computer' AND position = 1
);

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'certificate-in-computer', 'Week 2: Typing and Word documents', 2, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'certificate-in-computer' AND position = 2
);

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'certificate-in-computer', 'Week 3: Excel spreadsheets', 3, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'certificate-in-computer' AND position = 3
);

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'certificate-in-computer', 'Week 4: PowerPoint presentations', 4, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'certificate-in-computer' AND position = 4
);

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'certificate-in-computer', 'Week 5: Email, internet and cloud storage', 5, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'certificate-in-computer' AND position = 5
);

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'certificate-in-computer', 'Week 6: Everyday computer care', 6, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'certificate-in-computer' AND position = 6
);

-- Week 1 lessons.
INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Parts of a computer and how to start it safely', 'text',
'Guide: Name the main parts of a computer: monitor, keyboard, mouse and system unit. Show the correct way to switch on, sign in and shut down.

Practice: Ask learners to point to each part and start a lab computer by themselves.', 1, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 1
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 1);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Mouse and keyboard practice', 'text',
'Guide: Show how to click, double-click, drag and scroll. Teach the main keys and simple typing posture.

Practice: Use a short typing task until learners can move the mouse and type without looking down.', 2, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 1
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 2);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Desktop, files, folders and settings', 'text',
'Guide: Explain the desktop, the taskbar, files and folders. Show how to create a folder, rename a file and find a saved item.

Practice: Create two folders and move three practice files into the right folder.', 3, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 1
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 3);

-- Week 2 lessons.
INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Typing practice for speed and accuracy', 'text',
'Guide: Explain why accuracy comes before speed. Show a simple daily typing routine.

Practice: Type a short paragraph and correct the errors before checking the time.', 1, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 2
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 1);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Write and format letters, CVs and notices in Microsoft Word', 'text',
'Guide: Open Word, choose a blank page and type a short letter. Show bold, headings, alignment, spelling check and save.

Practice: Format a one-page CV with a heading, contact line and short list.', 2, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 2
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 2);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Save, open and print documents', 'text',
'Guide: Show Save, Save As, opening a saved file and print preview. Explain paper size and number of copies.

Practice: Save a practice document, close Word, reopen the file and check print preview.', 3, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 2
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 3);

-- Week 3 lessons.
INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Enter and arrange data in rows and columns', 'text',
'Guide: Explain rows, columns, cells and sheet names. Show how to enter text and numbers and widen a column.

Practice: Enter a short price list with item names and prices.', 1, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 3
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 1);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Simple formulas for totals and price lists', 'text',
'Guide: Show the equals sign and a simple SUM formula. Explain what happens when a price changes.

Practice: Add a quantity column, a total formula and a grand total.', 2, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 3
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 2);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Turn data into simple charts', 'text',
'Guide: Select the data, insert a column chart and add a clear title and labels.

Practice: Make one chart from the price list and explain what it shows.', 3, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 3
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 3);

-- Week 4 lessons.
INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Plan a short, clear slide presentation', 'text',
'Guide: Explain one idea per slide and a simple order: title, problem, offer, contact. Keep text short.

Practice: Sketch four slides on paper before opening the computer.', 1, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 4
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 1);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Add text, pictures and simple design', 'text',
'Guide: Show how to add a slide, type in a text box, insert a picture and choose a simple theme.

Practice: Build the four planned slides with a picture and one short line each.', 2, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 4
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 2);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Present and save your slides', 'text',
'Guide: Show slideshow mode, moving between slides and saving the file. Check spelling and order.

Practice: Present the four slides to the class in under two minutes.', 3, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 4
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 3);

-- Week 5 lessons.
INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Send and reply to email with Gmail', 'text',
'Guide: Show how to compose, address, add a subject, attach a file, send and reply. Explain CC and Reply All.

Practice: Send a practice email to the instructor and reply to the answer.', 1, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 5
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 1);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Search the internet and check what is safe', 'text',
'Guide: Show a simple search, how to read results and how to spot unsafe links or requests for money.

Practice: Find one fact for a small business and check it on a second website.', 2, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 5
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 2);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Keep files in Google Drive', 'text',
'Guide: Show how to upload a file, create a folder and share a file with a classmate.

Practice: Upload the practice CV, place it in a folder and copy the share link.', 3, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 5
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 3);

-- Week 6 lessons.
INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Spot and fix common computer problems', 'text',
'Guide: Cover a slow computer, no sound, a frozen screen and a printer that will not print. Show safe restart steps.

Practice: Work through two simple problems on the lab computer and say what fixed them.', 1, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 6
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 1);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Keep files, accounts and passwords safe', 'text',
'Guide: Explain strong passwords, why not to reuse them, why not to share codes, and how to keep a backup copy.

Practice: Check the strength of three sample passwords and write one backup plan.', 2, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 6
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 2);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT m.id, 'Revision and practice for the final project', 'text',
'Guide: Review the six weeks and list what the final project needs: a CV, a price list spreadsheet and a short presentation.

Practice: Plan the final project and start the CV in Word.', 3, 1
FROM lms_modules m
WHERE m.course_slug = 'certificate-in-computer' AND m.position = 6
  AND NOT EXISTS (SELECT 1 FROM lms_lessons l WHERE l.module_id = m.id AND l.position = 3);

UPDATE lms_courses SET published = 1 WHERE course_slug = 'certificate-in-computer';
