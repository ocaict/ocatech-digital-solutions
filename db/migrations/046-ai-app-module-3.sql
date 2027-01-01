-- 046-ai-app-module-3.sql — add Module 3 content for AI App Development.
-- Adds MODULE 3: PROMPT ENGINEERING FOR APP DEVELOPMENT with 12 lessons from
-- aicourse/AI_App_Development_Module_3.docx and publishes it.
--
-- Run after a backup:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/046-ai-app-module-3.sql

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'ai-app-development', 'MODULE 3: PROMPT ENGINEERING FOR APP DEVELOPMENT', 3, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'ai-app-development' AND position = 3
);

UPDATE lms_modules
SET title = 'MODULE 3: PROMPT ENGINEERING FOR APP DEVELOPMENT', published = 1
WHERE course_slug = 'ai-app-development' AND position = 3;

DELETE FROM lms_lessons
WHERE module_id IN (
  SELECT id FROM lms_modules
  WHERE course_slug = 'ai-app-development' AND position = 3
);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Introduction', 'text', 'In Module 2, you prepared your development environment and completed a small task with an AI coding agent. You saw that an agent can create files and help with development when it receives an instruction.

The quality of the result depends greatly on the quality of the instruction. A short or unclear request may produce an incomplete feature, the wrong design, or changes that do not fit the project. Prompt engineering is the practice of giving an AI system clear, useful instructions so that it can produce a result that matches the intended task.

In this module, you will learn a repeatable way to describe an application, give an agent project context, divide work into manageable tasks, guide its actions and review the changes it makes. OpenCode is the primary coding agent used in the course. The same principles can also be applied when using Freebuff.

Learning Objectives

By the end of this module, you should be able to:

- Write clear and specific development prompts.
- Describe an application idea in terms of its purpose, users, features and expected behaviour.
- Prepare project instructions that give an AI coding agent useful context.
- Guide an agent through a task in manageable steps.
- Review generated files and changes before accepting them.
- Organize development work into tasks and track progress.', 1, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 3;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding Prompts and Prompt Engineering', 'text', '2.1 What Is a Prompt?

A prompt is an instruction or question sent to an AI system. When working with a coding agent, a prompt tells it what you want it to do, what project it is working on, what rules it must follow and what result you expect.

2.2 What Is Prompt Engineering?

Prompt engineering is the process of writing and improving instructions so an AI system can understand the task and respond usefully. It does not require complicated language. A good development prompt is clear, specific and complete enough for the task.

2.3 Vague Instructions and Clear Instructions

Compare the following examples:

Vague prompt: Make me a website.

Clearer development prompt: Create a simple business landing page using HTML, CSS and JavaScript. Include a header, services section, contact section and footer. Make the layout responsive for phones and desktop screens.

Vague prompt: Fix the form.

Clearer development prompt: Inspect the contact form in the current project. Identify why submitting it does not show a confirmation message. Explain the cause, make the smallest necessary correction and tell me which files you changed.

Vague prompt: Make it look better.

Clearer development prompt: Improve spacing, text readability and button consistency on the existing home page. Keep the current colours and page structure. Do not change application functionality.

The clearer prompts identify the task, relevant context, expected result and limits. They also reduce the chance that the agent will make unrelated changes.', 2, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 3;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Writing Effective Development Instructions', 'text', '3.1 The Main Parts of a Useful Prompt

A practical development prompt can contain the following parts. Not every small task needs every part, but larger tasks benefit from them.

- Role or context: What the agent is helping you do. Example: You are helping me develop a beginner-friendly inventory web app.
- Task: The exact work to perform. Example: Create the product listing page.
- Project context: Existing technologies, files or features. Example: The project uses React and already has a shared navigation component.
- Requirements: What the result must do or contain. Example: Show product name, quantity and price; include an Add Product button.
- Constraints: What must not be changed or added. Example: Do not install another UI library or change the existing navigation.
- Expected result: How the completed task should behave or appear. Example: The page should work on phone and desktop and show an empty state when no products exist.
- Verification: How the agent should report or check its work. Example: List changed files and explain how I can preview the page.

3.2 Be Specific About the Expected Behaviour

Do not describe only how a feature should look. Explain what should happen when a user interacts with it.

- Login form: When a user submits valid details, sign them in and take them to the dashboard. If the details are incorrect, show a clear error message.
- Search box: As the user types, filter the displayed products by product name. Show a message when no matching product is found.
- Save button: Validate required fields before saving. Show a success message after a successful save and an error message if saving fails.

3.3 State What Is Outside the Task

A coding agent may try to improve other parts of a project unless you set boundaries. State what should remain unchanged. For example:

Work only on the product form. Do not redesign the dashboard, change the database structure, rename existing files or install new packages. If you believe another change is necessary, explain why and ask me first.

3.4 Ask for a Plan Before Implementation

For a large or unfamiliar task, ask the agent to inspect the project and propose a plan before editing files. Review the plan and correct misunderstandings first.

Inspect the current project and understand its existing structure.
I want to add a customer registration feature.
Do not change any files yet.
First, explain: the files and components likely to be involved,
the steps you recommend, any information you still need,
and any risks or existing features that could be affected.
Wait for my approval before implementing the feature.', 3, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 3;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Describing Application Requirements', 'text', '4.1 Start with the Application Purpose

Before asking an agent to build an application, explain the problem the application should solve. A useful description answers four questions:

1. What is the application called or what is its working name?
2. Who will use it?
3. What problem will it solve?
4. What should users be able to accomplish with it?

Example: “MarketList is an inventory and sales management application for small shops. Shop owners use it to record products, monitor stock levels and record sales. The application should help them know what is available and how much has been sold.”

4.2 Describe Users and Their Activities

Different users may need different permissions and screens. Describe the main user types and what each one is allowed to do. Keep the first version simple.

- Shop owner: Manage products, view stock, record sales and review summaries.
- Sales assistant: View products and record sales, but cannot change account settings.
- Visitor: View public information without accessing private records.

4.3 List Features and Prioritize Them

Separate essential features from improvements that can wait. This helps prevent an agent from trying to build too much at once.

- Essential: The application cannot meet its main purpose without it. Example for an inventory app: Add products and record sales.
- Useful next: Important, but can be added after the core workflow works. Example for an inventory app: Low-stock warning and sales summary.
- Later improvement: An enhancement that can wait. Example for an inventory app: Advanced charts or automatic supplier notifications.

4.4 Describe Screens and User Flow

A screen is a page or view that a user interacts with. A user flow is the sequence of actions a user follows to complete a task. Describe both when they matter.

Example user flow for recording a sale:

1. The user opens the Sales page.
2. The user selects a product.
3. The user enters the quantity sold.
4. The application checks that enough stock is available.
5. The user confirms the sale.
6. The application records the sale and updates the stock quantity.
7. The application displays a confirmation message.

4.5 Describe Data and Rules

When an application stores information, explain what information is needed and any rules that apply. Avoid asking the agent to invent important business rules.

For a product record, you might specify: product name, selling price, quantity in stock and date added. State rules such as: product name is required, price must be greater than zero, and quantity cannot be negative.', 4, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 3;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Creating Project Instructions', 'text', '5.1 What Are Project Instructions?

Project instructions are guidance kept with or provided to a project so the coding agent can understand the project each time it works on it. They describe the purpose, technology choices, coding conventions, important rules and development workflow.

A clear project instruction file reduces the need to repeat the same background in every prompt. The exact file name and how it is loaded depend on the coding agent and its current configuration. In OpenCode, use the project instruction/configuration approach supported by the installed version and follow its official documentation if the interface differs.

5.2 What to Include

- Project overview: Application name, purpose and intended users.
- Technology: Languages, frameworks, database and services already selected.
- Project structure: Important folders and files, where new features should be placed.
- Design rules: Layout expectations, colours or existing design patterns to preserve.
- Development rules: Naming conventions, reusable components and preferred code organization.
- Security: Keep passwords, API keys and private credentials out of source code and public files.
- Agent workflow: Inspect first, plan larger tasks, make focused changes and report files changed.

5.3 Example Project Instructions

The following is a sample for a small web application. Adapt it to the actual project rather than copying it blindly.

PROJECT: MarketList

PURPOSE

A simple inventory and sales application for small shops.

USERS

Shop owners and authorized sales assistants.

TECHNOLOGY

Use the technologies already configured in this project.
Do not replace the existing stack without approval.

DEVELOPMENT RULES

- Inspect existing files before making changes.
- Reuse existing components and patterns where practical.
- Keep features simple and suitable for beginners to maintain.
- Make interfaces usable on phones and desktop screens.
- Validate user input and provide clear feedback.

SECURITY

- Never place API keys, passwords or database credentials in frontend code.
- Do not expose private customer or business information.
- Ask before changing authentication or access permissions.

WORKFLOW

- Explain the plan before large changes.
- Work on one feature at a time.
- Avoid unrelated edits.
- Report files changed and any manual steps required.

5.4 Keep Instructions Accurate

- Update the instructions when the project technology or structure changes.
- Remove rules that no longer apply.
- Do not put secret values such as real API keys or passwords in instruction files.
- Keep instructions concise enough for the agent to follow.
- If an instruction conflicts with the actual project, investigate and resolve the conflict instead of allowing the agent to guess.', 5, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 3;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Guiding AI Coding Agents', 'text', '6.1 Work in Small, Clear Tasks

Avoid asking an agent to build an entire complex application in one prompt. Divide the work into steps that can be reviewed. For example:

1. Inspect the project and summarize its current structure.
2. Create or improve one page or feature.
3. Connect the feature to the required data source.
4. Add validation and user feedback.
5. Review the changes and address any issues.

The exact sequence depends on the project. The important point is to keep each task focused and confirm that it works before moving on.

6.2 Use a Plan–Approve–Build–Review Cycle

- Plan: Ask the agent to inspect the project and explain its proposed approach.
- Approve: Check that the plan matches the requirement. Correct it before implementation.
- Build: Ask the agent to complete the agreed task without unrelated changes.
- Review: Inspect the result, test the relevant workflow and ask for corrections if needed.

6.3 Give Feedback That Identifies the Problem

If the result is not correct, explain what is wrong and what should happen instead. Avoid feedback such as “It is bad” or “Try again.”

Unhelpful feedback: The page is not working.

More useful feedback: When I click Save with an empty product name, the form still submits. The product name should be required and an error message should appear.

Unhelpful feedback: The design is ugly.

More useful feedback: The form fields are too close together on mobile. Increase the vertical spacing and keep the current colour scheme.

Unhelpful feedback: You broke the app.

More useful feedback: The dashboard no longer loads after the latest change. Review the files changed in the last task, identify the cause and propose a correction before editing.

6.4 Ask the Agent to Explain Unfamiliar Work

As a beginner, you do not need to understand every line of generated code immediately. However, you should understand what a change is intended to do and how it affects the application.

Explain the changes you have just made in beginner-friendly language.
For each changed file, describe its purpose and why it needed to change.
Identify any new package, command, database change or configuration.
Do not make further changes while explaining.

6.5 Do Not Approve Every Action Automatically

Some coding agents can run terminal commands, install packages, delete files or modify project settings. Read the proposed action before approving it. Ask the agent to explain unfamiliar commands. Stop and ask the instructor if you are unsure whether an action is safe.', 6, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 3;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Reviewing AI-Generated Changes', 'text', '7.1 Why Review Is Necessary

AI-generated code can contain mistakes, misunderstand requirements or affect existing features. A successful response from an agent does not prove that the application works correctly. Review the result before accepting it as complete.

7.2 A Simple Review Checklist

- Requirement: Does the result do what I requested?
- Files: Did the agent change only the files needed for this task?
- Existing features: Do the parts that worked before still work?
- User experience: Can a user understand the screen and complete the intended action?
- Validation: Are missing or invalid inputs handled clearly?
- Security: Were credentials kept private? Were access rules preserved?
- Explanation: Did the agent identify the files changed and explain important decisions?
- Testing: Has the relevant feature been checked in the running application?

7.3 Ask for a Change Summary

Review the work completed for the current task.
Provide a concise summary containing:
1. Files created.
2. Files modified or deleted.
3. What changed in each file.
4. Any new packages or configuration changes.
5. Any known limitations or steps I must complete.
Do not make additional changes during this review.

7.4 When to Request a Correction

If the result does not meet the requirement, give the agent the exact behaviour you observed, the expected behaviour and any error message. Ask it to investigate the cause before changing files. This helps avoid repeated guesses and unnecessary edits.', 7, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 3;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Managing Development Tasks', 'text', '8.1 Turn an Application into a Task List

A task list breaks a project into smaller pieces of work. It makes progress easier to understand and helps you avoid asking the agent to change too many things at once.

- Page structure: Create the home page; add navigation; create the products page.
- User interaction: Add the product form; validate inputs; show confirmation messages.
- Data: Define the product fields; connect the database; save and retrieve products.
- Accounts: Add registration; add login; restrict private pages to authorized users.
- Final improvement: Check mobile layout; review error messages; prepare for deployment.

8.2 Define When a Task Is Complete

A task should have a clear completion condition. “Build product form” is broad. A better completion condition is: “The form accepts a product name, price and quantity; rejects missing or invalid values; saves valid data; and displays a success or error message.”

8.3 Track Task Status

- Not started: The task has not been worked on.
- In progress: The agent or developer is currently working on it.
- Needs review: The work is ready for inspection and verification.
- Blocked: Progress cannot continue until a question or problem is resolved.
- Completed: The requirement has been reviewed and the result is acceptable.

8.4 Avoid Changing Several Unrelated Things at Once

When a task is focused, it is easier to identify the cause of a problem. If you ask the agent to redesign the dashboard, change the database and add authentication in one instruction, it may be difficult to identify which change caused an error. Separate unrelated work into different tasks.', 8, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 3;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Practical Demonstration: Build a Prompt and Guide an Agent', 'text', 'In this activity, you will practise describing a small feature, asking for a plan, approving the work and reviewing the result. Use the Module2-Practice folder or another practice folder approved by your instructor. Do not use an important live project.

9.1 Prepare a Feature Request

Use this example: add a simple services section to the welcome page created in Module 2. The section should contain three service cards, each with a title and short description. It should match the existing page style and work on mobile and desktop.

9.2 Ask for a Plan

I am learning how to guide an AI coding agent.
In this existing practice website, I want to add a Services section.
Requirements:
- Add a section heading called Our Services.
- Display three service cards.
- Each card must contain a service title and a short description.
- Match the existing page style.
- Make the section responsive on phones and desktop screens.
Constraints:
- Inspect the existing HTML and CSS first.
- Reuse the current styling where practical.
- Do not add JavaScript, frameworks or external libraries.
- Do not change unrelated sections.
Do not edit files yet. Explain your plan and identify the files
you expect to change. Wait for my approval.

9.3 Review and Approve the Plan

1. Read the plan returned by the agent.
2. Check that it understands the requested section and the limits.
3. If the plan is unclear, ask a follow-up question.
4. Approve implementation only when the plan is acceptable.

9.4 Ask the Agent to Implement

I have reviewed and approved your plan. Implement only the
Services section described in my previous instruction.
Keep the existing welcome page content and styling consistent.
Do not make unrelated changes.
When finished, list the files changed and explain how I can
preview the result. Do not claim that it is tested unless you
have actually performed the relevant check.

9.5 Review the Result

1. Open the page in a browser.
2. Check that all three service cards appear.
3. Reduce the browser width or use a phone to check the layout.
4. Confirm that the original welcome page content is still present.
5. Ask the agent to correct any specific issue you find.
6. Record the task as completed only after reviewing the result.

9.6 Optional Freebuff Practice

If Freebuff is available in the class environment, repeat a small prompt-writing exercise with it. Use a separate copy of the practice folder so that you can compare how the two agents interpret the same instruction. Do not run two agents on the same files at the same time.', 9, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 3;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Common Mistakes and Troubleshooting', 'text', 'Common mistakes and what to do instead:

- Giving a one-line request for a complex feature: Describe the purpose, requirements, constraints and expected behaviour.
- Asking for many unrelated features at once: Divide the work into smaller tasks and review each one.
- Not explaining the existing project: Ask the agent to inspect the project and provide relevant context or project instructions.
- Allowing the agent to guess business rules: State the rules clearly and answer questions before implementation.
- Accepting a plan without reading it: Check that the plan matches the requirement and does not include unwanted changes.
- Assuming generated code is correct: Review the changed files and verify the feature in the application.
- Giving feedback that is too general: Describe the observed problem and the expected result.
- Allowing unrelated edits: Set boundaries and ask the agent to work only on the agreed task.
- Including passwords or API keys in prompts: Use placeholders and keep real credentials in approved secure configuration.
- Repeating a failed prompt without understanding the cause: Ask the agent to explain the cause and propose a focused correction.', 10, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 3;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Summary', 'text', 'In this module, you learned how to write clear development prompts, describe application requirements and give an AI coding agent useful project instructions. You practised guiding an agent through a plan–approve–build–review cycle, checking generated changes and organizing work into manageable tasks.

Remember that an AI coding agent can help with development, but you remain responsible for the requirements, approvals and review of its work. Clear instructions and small, well-defined tasks make it easier to build applications in a controlled way.

In Module 4, you will move from describing application requirements to planning the visual structure and user experience of an application.', 11, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 3;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Student Assessment', 'text', 'Part A: Multiple-Choice Questions

Choose the best answer for each question.

1. What is a prompt in AI-assisted development?

- A. A computer password
- B. An instruction given to an AI system
- C. A database table
- D. A type of web browser

2. Which prompt is more useful for a coding task?

- A. Make it better
- B. Do everything
- C. Add a responsive contact form with name, email and message fields, and validate required inputs
- D. Fix the whole project

3. Why should you describe the expected behaviour of a feature?

- A. To make the prompt longer
- B. To help the agent understand what the feature must do
- C. To avoid reviewing the result
- D. To remove the need for users

4. What are project instructions used for?

- A. To store private passwords
- B. To provide consistent project context and rules
- C. To replace the application
- D. To publish a website

5. What should you do before a coding agent implements a large feature?

- A. Ask it to inspect and propose a plan
- B. Approve every possible change
- C. Delete the project
- D. Ignore the requirements

6. What is a useful way to organize a large development task?

- A. Put everything in one prompt
- B. Divide it into smaller tasks
- C. Avoid writing requirements
- D. Change many unrelated files together

7. Why should generated changes be reviewed?

- A. AI output is always correct
- B. Review is unnecessary
- C. Generated changes may contain errors or affect existing features
- D. Reviewing makes the agent stop working

8. Which feedback is most useful?

- A. This is bad
- B. Try again
- C. The Save button accepts an empty product name; require the field and show an error message
- D. Make it perfect

9. When should a task be marked completed?

- A. As soon as the agent replies
- B. After the requirement and result have been reviewed
- C. Before implementation
- D. When the prompt is sent

10. What should you do with real API keys in prompts or project instructions?

- A. Publish them
- B. Share them with classmates
- C. Keep them private and use placeholders in examples
- D. Add them to public source files

Part B: Short-Answer Questions

1. Explain what prompt engineering means in AI-assisted app development.

2. List four parts that can make a development prompt clear and useful.

3. Why is it important to describe the users and purpose of an application?

4. What information should be included in project instructions?

5. Explain the plan–approve–build–review cycle.

6. Give two examples of checks you should perform when reviewing generated changes.

7. Why should a large application be divided into smaller development tasks?

Part C: Practical Assessment

Task 1: Write a Development Prompt

Choose a simple application feature. Write a prompt that explains the task, project context, requirements, constraints and expected result.

Task 2: Prepare Project Instructions

Create a short set of project instructions for a sample application. Include its purpose, intended users, technology choices, development rules and security reminders. Do not include real credentials.

Task 3: Guide a Coding Agent

Using a practice project, ask OpenCode to inspect the project and propose a plan for one feature. Review the plan before approving implementation.

Task 4: Review Generated Changes

Ask the agent to summarize the files it changed. Open the application, check the requested feature and identify whether the result meets the requirement.

Task 5: Create a Task List

Break a small application idea into at least five development tasks. Give each task a clear completion condition and status.

END OF MODULE 3

Next Module: Visual Design and App Planning', 12, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 3;
