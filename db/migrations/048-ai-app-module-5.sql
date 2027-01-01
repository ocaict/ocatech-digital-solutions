-- 048-ai-app-module-5.sql — add Module 5 content for AI App Development.
-- Adds MODULE 5: BUILDING YOUR FIRST WEB APPLICATION with 15 lessons from
-- aicourse/AI_App_Development_Module_5.docx and publishes it.
--
-- Run after a backup:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/048-ai-app-module-5.sql

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'ai-app-development', 'MODULE 5: BUILDING YOUR FIRST WEB APPLICATION', 5, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'ai-app-development' AND position = 5
);

UPDATE lms_modules
SET title = 'MODULE 5: BUILDING YOUR FIRST WEB APPLICATION', published = 1
WHERE course_slug = 'ai-app-development' AND position = 5;

DELETE FROM lms_lessons
WHERE module_id IN (
  SELECT id FROM lms_modules
  WHERE course_slug = 'ai-app-development' AND position = 5
);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Introduction', 'text', 'In Module 4, you planned an application by identifying its problem, users, features, screens and layout. In this module, you will turn that plan into a working web application.

A web application runs in a web browser. You will use three core web technologies: HTML for page structure, CSS for appearance and layout, and JavaScript for interaction. OpenCode will be the primary AI coding agent used to create and improve the project. Freebuff may be used as an alternative.

Google AI Studio will be introduced as a way to explore and prototype an idea with AI. The main learning build in this module will remain a simple HTML, CSS and JavaScript application so students understand the basic structure of a web project.', 1, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Learning Objectives', 'text', 'By the end of this module, students should be able to:

- Explain the basic roles of HTML, CSS and JavaScript.
- Use Google AI Studio to explore a simple application concept or interface prototype.
- Create and open a project folder in Visual Studio Code (VS Code).
- Recognize the purpose of the main files in a basic web application.
- Use OpenCode to generate a first version from an approved project brief.
- Open the application in a browser and interact with its basic features.
- Give the AI coding agent clear instructions to make focused improvements.', 2, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'The Three Core Web Technologies', 'text', 'The three core web technologies are:

- HTML (HyperText Markup Language): Defines the content and structure of a web page. Example: A heading, paragraph, form or button.
- CSS (Cascading Style Sheets): Controls appearance, spacing, colours and layout. Example: A blue button, page columns or mobile layout.
- JavaScript (JS): Adds behaviour and interaction to a page. Example: Responding to a button click or checking a form.

Think of a web page as a building: HTML provides the structure, CSS affects its appearance, and JavaScript makes interactive parts respond to users. The three technologies work together.', 3, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Using Google AI Studio for Prototyping', 'text', '4.1 What is a prototype?

A prototype is an early model used to explore an idea before the full application is built. It helps you see whether the proposed screens, layout and user actions make sense.

Google AI Studio provides an environment where you can describe an app idea to Gemini and explore generated app concepts. Its Build experience can generate web applications and show a live preview. The default web-app output may use React and a server-side Node.js environment; this is different from the plain HTML, CSS and JavaScript learning build in this module.

For this module, use AI Studio to explore the appearance and user experience. Do not assume that generated code will match the required project structure. The local learning project will be created separately with OpenCode.

4.2 A simple prototyping workflow

1. Open Google AI Studio and sign in with your Google account.
2. Open the app-building or prototyping experience available in your account.
3. Describe the application idea, target users, main screens and visual direction.
4. Ask for a simple preview focused on the essential first-version features.
5. Review the preview and note what is clear, confusing or missing.
6. Update your project brief or interface notes if the prototype reveals a useful improvement.

The exact interface and available features in Google AI Studio may change. Follow the current options shown in the tool during the instructor demonstration.

4.3 Copy-ready Google AI Studio prompt

Prompt: Explore an interface prototype

Create a visual prototype for this beginner web application.

Application: [insert your project name]

Problem it solves: [describe the problem]

Target users: [describe the users]

Main screens: [list the screens from my approved project plan]

Essential features: [list the first-version features]

Show a clean, simple interface that is easy to understand.
Use the layout and visual direction in the project plan.
Make the preview suitable for both a phone-sized screen and a desktop-sized screen.
For this task, focus on exploring the interface and user experience. Do not add unrelated features.
Explain any assumptions you make.

4.4 Review the prototype

- Can users identify the main action on each screen?
- Are the labels and instructions easy to understand?
- Does the layout fit a small phone screen?
- Are any unnecessary features included?
- Does the prototype match the approved project brief?', 4, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Preparing the Local Web Project', 'text', '5.1 Create a project folder

A project folder keeps the files for one application together. Use a clear name without spaces where possible, such as shop-inventory-app.

1. Create a folder for your application in a location you can easily find.
2. Open Visual Studio Code.
3. Choose File, then Open Folder, and select the new project folder.
4. Open the integrated terminal in VS Code.
5. Confirm that the terminal is working inside the project folder.

5.2 Understand the basic project files

- index.html: The main page structure and content.
- style.css: The visual design, colours, spacing and responsive layout.
- script.js: The JavaScript that controls interactive behaviour.

For this first project, these three files are enough to create a small browser-based application. Larger projects may use additional folders and files.

5.3 How the files work together

The HTML file connects the CSS and JavaScript files. When the browser opens index.html, it reads the page structure, applies the stylesheet and runs the JavaScript.

Example: Linking the project files

<!-- Inside index.html: connect the CSS file -->
<link rel="stylesheet" href="style.css">
<!-- Near the end of the HTML body: connect JavaScript -->
<script src="script.js"></script>

The AI coding agent can create these connections for you. You should still know what each file is responsible for so you can locate and discuss changes.', 5, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Building the First Working Web Application with OpenCode', 'text', '6.1 Give the agent the project context

OpenCode should work inside the project folder you created. Before asking it to generate code, provide the approved project brief from Module 4. Tell it to keep the first version within the agreed scope.

6.2 Copy-ready build prompt

Prompt: Plan the first HTML, CSS and JavaScript build

You are helping me build my first web application as a beginner.
Use the project brief and interface plan I provide below.
Build the first working version using only:
- HTML
- CSS
- Vanilla JavaScript (plain JavaScript without a framework)
Project brief:
[Paste the approved project brief from Module 4]
Requirements:
1. Create index.html, style.css and script.js.
2. Connect the CSS and JavaScript files correctly.
3. Follow the approved screens, layout and essential features.
4. Make the interface responsive, starting with mobile screens.
5. Use clear labels, readable text and accessible form controls.
6. Add simple input validation and helpful user messages.
7. Keep the code organized and add brief comments where useful.
8. Do not add a framework, database, backend or unrelated features.
9. Do not claim a feature works unless it has been implemented.
10. Explain how I can open the project in a browser.
First inspect the project folder. Then outline the files you intend to create and briefly explain the approach.
Wait for my approval before making the changes.

Review the agent’s proposed file list and approach. If it matches the approved project plan, approve the agent to create the files. If not, clarify the requirements before continuing.

6.3 Ask the agent to implement the approved plan

Prompt: Implement the approved first version

The proposed file structure and approach are approved.
Now create the first working version in this project folder.
Implement only the agreed essential features.
After creating the files, summarize:
- What each file does.
- Which features are implemented.
- How to open the app in a browser.
- Any limitations or features not yet implemented.
Do not add features outside the approved scope.

6.4 Example of a simple project structure

Example folder structure

shop-inventory-app/
├── index.html
├── style.css
└── script.js

Your own application may use a different folder name. Keep the first project simple and avoid adding files that are not needed.', 6, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Opening and Using the Application', 'text', '1. Ask OpenCode to confirm that index.html, style.css and script.js have been created in the correct folder.
2. Open the project folder in File Explorer.
3. Double-click index.html to open it in your default web browser, or use the instructor’s preferred local preview method.
4. Try the main actions described in your project brief.
5. Enter both valid and invalid information where forms are provided.
6. Check that the layout remains usable when the browser window is made narrower.
7. Record anything that does not behave as expected and ask the coding agent to investigate.

For a basic static project, opening index.html directly may be sufficient. Some browser features or later project configurations require a local development server. Follow the method demonstrated by the instructor when that is necessary.', 7, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Improving the Application with Focused Prompts', 'text', 'Do not ask the coding agent to change many unrelated things at once. Give it one clear task, explain the expected result and ask it to preserve features that already work.

- Adjust the layout: Make the product form fit a phone screen without horizontal scrolling. Keep the existing fields and actions.
- Improve labels: Replace unclear button labels with specific action names. Do not change the underlying behaviour.
- Add validation: Prevent the form from saving when the product name is empty. Show a clear message beside the field.
- Correct a defect: Investigate why the Save button does not add a product. Explain the cause, fix it and summarize the files changed.

8.1 Copy-ready improvement prompt

Prompt: Make one focused improvement

Improve one part of my existing application.
Task: [describe one specific improvement]
Expected result: [describe what should happen]
Keep unchanged: [list features or design elements that must remain]
Before editing, inspect the relevant files and explain which files need changes.
Make only the changes required for this task.
After editing, summarize what changed and any limitations.', 8, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding the Limits of the First Version', 'text', 'The first application in this module is a learning version. It demonstrates the page structure, visual design and basic interactions. It may not yet store information permanently or support multiple users.

- Display pages and forms: The first version may do this. Saving shared information in a database may require a later module.
- Respond to button clicks: The first version may do this. Supporting secure user accounts and access control may require a later module.
- Validate simple form input: The first version may do this. Validating and protecting data on a server may require a later module.
- Show information during the current browser session: The first version may do this. Storing records permanently and retrieving them later may require a later module.
- Work as a basic website: The first version may do this. Connecting external services or deploying a production application may require a later module.

Do not describe a demonstration feature as production-ready. Database integration, authentication, APIs, deployment and other advanced capabilities are covered in later modules.', 9, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Guided Practical Activity', 'text', 'Activity: Build the first working version of the application planned in Module 4.

1. Open the project brief and interface plan completed in Module 4.
2. Use Google AI Studio to explore a prototype or visual direction for the main screen.
3. Review the prototype and note any useful changes to the plan.
4. Create and open a local project folder in VS Code.
5. Start OpenCode in the correct project folder.
6. Give OpenCode the build-planning prompt in Section 6.2 and review its proposed approach.
7. Approve the plan and ask OpenCode to create the first version.
8. Open index.html in a browser and try the main features.
9. Ask OpenCode to make one focused improvement using Section 8.1.
10. Save the project and prepare to demonstrate the working version.

Expected result: A basic web application using HTML, CSS and JavaScript, with a working first set of features based on the approved project brief.', 10, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Common Mistakes and Troubleshooting', 'text', 'Common problems and what to check or do:

- The browser shows a blank page: Confirm that index.html exists, contains page content and is the file opened in the browser.
- The design has no styling: Check that style.css exists and the HTML link uses the correct file name and path.
- A button does nothing: Check that script.js is connected and that the JavaScript handles the correct button action.
- The browser shows an old version: Refresh the page and confirm that the latest files were saved.
- The agent creates files in the wrong folder: Stop and ask it to inspect the current workspace and use the intended project folder.
- The agent adds a framework or extra features: Restate the requirement to use only HTML, CSS and plain JavaScript for this module.
- The layout is difficult to use on a phone: Ask the agent to review the mobile layout and remove unnecessary horizontal scrolling.
- The form accepts missing information: Ask the agent to inspect the form validation and display a clear message for required fields.

When a problem occurs, describe what you expected, what actually happened and which action caused it. Share the relevant error message with OpenCode instead of asking it to make random changes.', 11, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Summary', 'text', 'You have learned the roles of HTML, CSS and JavaScript, explored Google AI Studio for prototyping, prepared a local project folder and used OpenCode to create a first working web application. You also learned how to open the project in a browser and request focused improvements.

Keep the project files and project brief. The same application will be extended in later modules rather than replaced unnecessarily.', 12, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Student Assessment', 'text', '13.1 Multiple-choice questions

1. Which technology defines the structure of a web page?

- A. CSS
- B. HTML
- C. JavaScript
- D. Node.js

2. Which technology controls colours, spacing and layout?

- A. CSS
- B. HTML
- C. npm
- D. SQL

3. Which technology adds behaviour such as responding to a button click?

- A. HTML
- B. CSS
- C. JavaScript
- D. PNG

4. What is a prototype?

- A. A final production database
- B. An early model used to explore an idea
- C. A password manager
- D. A hosting account

5. What is the main purpose of index.html in this project?

- A. Store the CSS styles
- B. Store the page structure and content
- C. Store user passwords
- D. Start the computer

6. Which file contains the styling for this simple project?

- A. script.js
- B. index.html
- C. style.css
- D. README

7. Why should the agent inspect the project folder before creating files?

- A. To change the computer settings
- B. To understand the workspace and avoid placing files in the wrong location
- C. To install a database
- D. To publish the application

8. What should you do after the first version is generated?

- A. Assume everything works
- B. Open it in a browser and try its main features
- C. Delete the project brief
- D. Immediately add unrelated features

9. Why should an improvement prompt describe one focused task?

- A. To make the instruction unclear
- B. To reduce unintended changes and make the result easier to review
- C. To prevent the agent from reading files
- D. To avoid saving the project

13.2 Short-answer questions

1. Explain the different roles of HTML, CSS and JavaScript.

2. What is a prototype, and how can Google AI Studio help during early planning?

3. Why does this module use HTML, CSS and JavaScript for the main learning build even though AI Studio may generate a different project structure?

4. What is the purpose of index.html, style.css and script.js?

5. Why should an AI coding agent inspect a project folder before creating or changing files?

6. Describe how you would open and check your first web application in a browser.

7. Give two examples of focused improvement instructions you could give OpenCode.

13.3 Practical task

Using the project brief from Module 4, create a first working web application. Your submission should include:

- A project folder containing index.html, style.css and script.js.
- A basic interface that follows the approved project plan.
- At least one working user interaction related to the app’s main purpose.
- A layout that can be used on a phone-sized screen.
- A demonstration that the application opens in a browser.
- A short note describing the features implemented and any known limitations.', 13, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Key Terms', 'text', 'Key terms used in this module:

- HTML: HyperText Markup Language; defines the structure and content of a web page.
- CSS: Cascading Style Sheets; controls the appearance and layout of a web page.
- JavaScript: A programming language used to add behaviour and interaction to web pages.
- Prototype: An early model used to explore and review an application idea.
- Browser: Software used to open and interact with websites and web applications.
- Project folder: A folder that contains the files belonging to an application.
- Vanilla JavaScript: Plain JavaScript used without a framework or additional library.
- VS Code: Visual Studio Code; a code editor used to work with project files.', 14, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Preparation for Module 6', 'text', 'Keep your working project folder and the project brief. In Module 6, the course moves to modern web application development with React, including components, pages, navigation and forms. The instructor will guide students in deciding how the existing project should be extended while preserving the work completed in this module.', 15, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 5;
