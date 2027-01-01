-- 047-ai-app-module-4.sql — add Module 4 content for AI App Development.
-- Adds MODULE 4: VISUAL DESIGN AND APP PLANNING with 15 lessons from
-- aicourse/AI_App_Development_Module_4.docx and publishes it.
--
-- Run after a backup:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/047-ai-app-module-4.sql

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'ai-app-development', 'MODULE 4: VISUAL DESIGN AND APP PLANNING', 4, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'ai-app-development' AND position = 4
);

UPDATE lms_modules
SET title = 'MODULE 4: VISUAL DESIGN AND APP PLANNING', published = 1
WHERE course_slug = 'ai-app-development' AND position = 4;

DELETE FROM lms_lessons
WHERE module_id IN (
  SELECT id FROM lms_modules
  WHERE course_slug = 'ai-app-development' AND position = 4
);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Introduction', 'text', 'A successful application starts with a clear plan. Before asking an AI coding agent to generate code, a developer needs to understand the problem the application will solve, who will use it, what users must be able to do, and how the screens should be arranged.

Visual design is not only about choosing attractive colours. It is about making information easy to understand and actions easy to find. App planning turns an idea into a practical guide that a developer and an AI coding agent can follow.

In this module, students will choose a manageable app idea, identify its users, write basic requirements, plan its screens and layout, and consider how it should work on phones, tablets and computers.

The planning work will be reused in Module 5, where students begin building a web application.', 1, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Learning Objectives', 'text', 'By the end of this module, students should be able to:

- Choose a practical application idea that solves a clear problem.
- Identify the target users and describe their needs.
- Gather and organize basic functional and non-functional requirements.
- Describe the main screens and the journey users take through an application.
- Plan a simple interface layout using sections, spacing, colours and readable text.
- Explain responsive design and mobile-first design.
- Apply basic accessibility practices so more people can use the application.
- Prepare a clear project brief and interface plan for an AI coding agent.', 2, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Choosing an App Idea', 'text', '3.1 Start with a problem

A useful app idea begins with a problem or task that people regularly face. Avoid starting with a long list of features. First explain the problem, who experiences it, and how an application could make the task easier.

- A small shop struggles to track stock and sales: Simple inventory and sales tracker. Typical users: Shop owners and staff.
- A tutor needs to organize learners and attendance: Student and attendance manager. Typical users: Tutors and training centres.
- A freelancer loses track of customer enquiries: Client enquiry tracker. Typical users: Freelancers and small businesses.
- A household forgets shared shopping items: Shared shopping list. Typical users: Household members.

3.2 Keep the first version manageable

The first version of an application is often called a Minimum Viable Product (MVP). It is the smallest useful version that can solve the main problem. It should work, but it does not need every possible feature.

For example, the first version of a simple inventory app might allow a user to add products, view available quantities and record a sale. Advanced reports, barcode scanning and supplier management can be considered later.

3.3 Identify the target users

Target users are the people the application is intended to help. Describe them in practical terms. Consider their goals, devices, level of technical experience, internet access and the environment in which they will use the app.

Example: A stock-tracking app may be used by shop owners and assistants who need to update product quantities quickly, often from a mobile phone while serving customers.', 3, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Gathering and Writing Requirements', 'text', '4.1 What are application requirements?

Requirements describe what an application must do and the conditions it should meet. Clear requirements reduce confusion and help an AI coding agent build the correct features.

- Functional requirement: A task or feature the application must provide. Example: A user can add a product with a name, price and quantity.
- Non-functional requirement: A quality or condition the application should meet. Example: The interface should be easy to use on a phone.
- Business rule: A rule that controls how the application behaves. Example: A sale cannot be recorded when the requested quantity exceeds available stock.

4.2 Ask useful questions

When gathering requirements, ask questions that reveal the user’s real needs:

- Who will use the application?
- What problem are they trying to solve?
- What tasks should they be able to complete?
- What information must the application collect or display?
- Will users access it mainly on phones, tablets or computers?
- Does it need to work when the internet connection is weak or unavailable?
- Are there different user roles or permissions?
- What should happen when a user enters incorrect or incomplete information?

4.3 Separate essential features from later improvements

List the features needed for the first working version separately from features that can be added later. This prevents the project from becoming too large before the basic application is working.

- First version (essential): Add and view products; update product quantities; record a sale; show low-stock items.
- Possible later improvements: Barcode scanning; supplier management; advanced sales analytics; automatic reorder suggestions.

4.4 Write requirements in clear language

Use short statements that describe one expected behaviour at a time. Avoid vague instructions such as “make the app powerful” or “make it modern”.

Example requirement: “The user can add a product by entering its name, selling price and available quantity. The application must show a clear message if any required field is missing.”', 4, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Planning Screens and User Flow', 'text', '5.1 Identify the main screens

A screen is a page or view that presents information or allows the user to perform a task. List only the screens required for the first version.

- Dashboard: Shows a brief summary and links to common tasks.
- Product list: Displays products and their available quantities.
- Add product: Collects details for a new product.
- Record sale: Allows a user to select products and record quantities sold.
- Sales history: Displays previously recorded sales.

5.2 Map the user flow

A user flow describes the path a person follows to complete a task. Writing the flow in simple steps is enough for an early project plan.

Example: adding a product

1. The user opens the application.
2. The user selects Products.
3. The product list appears.
4. The user selects Add Product.
5. The user enters the product details.
6. The user selects Save.
7. The application validates the information, saves the product and displays a confirmation.

A useful flow should also consider what happens when something goes wrong. For example, if the product name is missing, the application should explain what needs to be corrected.', 5, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'User Interface Planning and Layouts', 'text', '6.1 What is a user interface?

A User Interface (UI) is the part of an application that people see and interact with. It includes text, buttons, forms, menus, images, navigation and other screen elements.

A good interface helps users understand where they are, what information is available and what action they can take next.

6.2 Plan a page layout

A layout is the arrangement of content and controls on a screen. A simple web application page may contain these areas:

- Header: Application name, logo or account actions.
- Navigation: Links to the main pages or sections.
- Main content: The information or task that matters most on the current screen.
- Action area: Buttons or controls for actions such as Add, Save or Cancel.
- Footer (if needed): Secondary information, contact details or links.

Not every page needs all these areas. A small form may need only a heading, fields, a Save button and a Cancel link.

6.3 Use visual hierarchy

Visual hierarchy means arranging and styling information so users notice the most important items first. Apply these simple practices:

- Use clear headings to identify each page and section.
- Make the main action easy to find.
- Group related information together.
- Use consistent spacing between similar elements.
- Use a small, consistent set of colours and text styles.
- Avoid filling every available space with text, buttons or decoration.

6.4 Choose readable colours and typography

Choose colours that make text easy to read against its background. Use colour consistently to communicate meaning, but do not rely on colour alone to show errors or success. For example, display an error message as text as well as using a warning colour.

Typography means the style and arrangement of text. Use readable fonts, clear heading sizes and comfortable line spacing. Avoid using many different fonts or very small text.

6.5 Plan before asking the agent to build

A written layout description is a useful starting point even when no design software is used. Students can describe the page in plain language, sketch it on paper, or use a simple diagram. The important requirement is that the layout and user actions are clear.', 6, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Responsive Design and Mobile-First Design', 'text', '7.1 Responsive design

Responsive design means an interface adjusts to different screen sizes and device orientations. A page should remain usable on a small phone screen as well as on a wider laptop or desktop screen.

For example, a product list that appears as several columns on a desktop may become a single-column list on a phone. Navigation may also change to fit a narrow screen.

7.2 Mobile-first design

Mobile-first design means planning the interface for a small screen first, then adapting it for larger screens. This encourages developers to focus on essential content and actions before adding wider-screen arrangements.

Mobile-first design is especially useful when users are likely to access the application using smartphones.

7.3 Practical responsive design checks

- Important content should fit without forcing users to scroll horizontally.
- Text should remain readable without zooming.
- Buttons and links should be large enough to tap comfortably.
- Forms should be easy to complete on a phone.
- Images should resize without stretching or covering other content.
- Navigation should remain understandable on small screens.
- The page should still work when the device is rotated.

Layout approaches by device width:

- Small phone: Single column; compact navigation; full-width form controls.
- Tablet: One or two content columns, depending on available space.
- Desktop: Wider content area; multiple columns where useful; expanded navigation.', 7, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Accessibility Basics', 'text', 'Accessibility means designing an application so people with different abilities can use it. Accessibility also helps users in everyday situations, such as reading a screen in bright sunlight or using a device without a mouse.

8.1 Basic accessibility practices

- Use readable text and sufficient contrast between text and background.
- Use meaningful labels for form fields.
- Provide text alternatives (alternative text, or alt text) for meaningful images.
- Make important controls usable with a keyboard, not only a mouse.
- Use clear link and button labels, such as “Save product” instead of “Click here”.
- Do not use colour as the only way to communicate an error or status.
- Use headings in a logical order to organize page content.
- Show helpful error messages near the fields that need attention.

8.2 Accessibility example

Less helpful: A form field displays only the placeholder “Email”.

Better: The field has a visible label “Email address”, accepts keyboard input and displays a clear message if the address is missing or invalid.

Accessibility should be considered during planning, not added only after the application has been built.', 8, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Preparing a Project Brief for an AI Coding Agent', 'text', 'A project brief brings the decisions from this module together. It gives an AI coding agent the context it needs before it starts creating files or writing code. The brief should explain the problem, users, first-version features, screens, layout and device requirements.

9.1 Project brief template

- Project name: A short name for the application.
- Problem: The problem the application will solve.
- Target users: The people who will use it.
- Main goal: What users should be able to achieve.
- Essential features: The features required in the first version.
- Main screens: The pages or views needed.
- User flow: The steps for completing the main task.
- Design direction: Layout, colours, text style and visual preferences.
- Device support: Phone, tablet and desktop expectations.
- Accessibility: The basic accessibility practices to follow.

9.2 Copy-ready prompt for OpenCode

Use the prompt below to ask OpenCode to help organize a project plan. Replace the example details with the student’s own idea. At this stage, ask the agent to plan and clarify requirements; do not ask it to build the application yet.

Prompt: Plan an application before coding

I want to plan a beginner-friendly web application before development starts.

Project idea: A simple inventory and sales tracker for a small shop.

Target users: Shop owners and staff who may use a smartphone or computer.

Problem: The shop needs a simple way to record products, monitor quantities and record sales.

Help me prepare a clear project brief containing:

1. The problem and main goal.
2. Target users and their needs.
3. Essential features for the first version.
4. Features that can wait until a later version.
5. The main application screens.
6. A simple user flow for adding a product and recording a sale.
7. A suggested layout for each main screen.
8. Mobile-first and responsive design requirements.
9. Basic accessibility requirements.

Do not write application code yet.
Ask me questions if important information is missing.
Keep the plan practical and suitable for a beginner project.
Present the result in clear sections so I can review and approve it.

9.3 Review the plan before approval

Read the agent’s response carefully. Check that it matches the problem you want to solve, that the first version is not too large, and that the proposed screens support the main user tasks. Correct unclear or unnecessary items before approving the plan.

OpenCode is the primary coding agent used in this course. Freebuff may be used as an alternative where appropriate. The same project brief can be adapted for either tool.', 9, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Guided Practical Activity', 'text', 'Activity: Prepare a plan for a simple application. Use the inventory tracker example or choose another manageable idea.

1. Write one or two sentences describing the problem.
2. Identify the people who will use the application.
3. List three to five essential features for the first version.
4. List the main screens required to support those features.
5. Write the user flow for one important task.
6. Describe the layout of the main screen.
7. State how the interface should adapt to phones and larger screens.
8. List at least four accessibility practices the application should follow.
9. Use the OpenCode prompt in Section 9.2 to organize the plan.
10. Review and edit the plan so it accurately describes your application.

Expected result: A short project brief and interface plan that can be reused when building the first web application in Module 5.', 10, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Common Mistakes and Troubleshooting', 'text', 'Common mistakes and how to improve them:

- Choosing an idea that is too large: Start with one problem and a small set of essential features.
- Describing features vaguely: Write specific actions and expected results.
- Planning screens without considering user tasks: Map the steps users take to complete important tasks.
- Designing only for desktop screens: Plan for a small phone screen first and adapt to larger screens.
- Using too many colours, fonts or styles: Choose a small, consistent visual system.
- Using tiny text or crowded layouts: Increase readability and leave enough space between elements.
- Ignoring accessibility: Include labels, contrast, keyboard access and clear error messages in the plan.
- Asking the coding agent to build before the plan is clear: Ask the agent to prepare a plan first, review it and approve it before coding.

If the AI coding agent proposes features that are outside the agreed scope, tell it to separate those ideas as future improvements. If its plan is unclear, ask it to explain the user flow or screen layout in simpler terms.', 11, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Summary', 'text', 'In this module, students learned how to move from an app idea to a practical development plan. They identified a problem and target users, wrote requirements, selected essential features, planned screens and user flows, and considered interface layout, responsive design, mobile-first design and accessibility.

The project brief created in this module will guide the first web application build in Module 5. A clear plan helps the student and the AI coding agent work toward the same result.', 12, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Student Assessment', 'text', '13.1 Multiple-choice questions

1. What should you identify first when planning an application?

- A. The programming language
- B. The problem the application will solve
- C. The animation style
- D. The hosting provider

2. What is a target user?

- A. A person who writes the code
- B. A person or group the application is designed to help
- C. A database table
- D. A hosting company

3. Which is a functional requirement?

- A. The page should load quickly
- B. The text should be readable
- C. A user can add a new product
- D. The interface should use consistent spacing

4. What does MVP mean?

- A. Most Valuable Program
- B. Minimum Viable Product
- C. Main Visual Page
- D. Mobile Version Plan

5. What does a user flow describe?

- A. The colour palette
- B. The path a user follows to complete a task
- C. The database password
- D. The application’s hosting cost

6. What is responsive design?

- A. A design that changes to suit different screen sizes
- B. A design that only works on desktop
- C. A design with many animations
- D. A design that requires a fast internet connection

7. What does mobile-first design mean?

- A. Build only for mobile phones
- B. Plan for small screens first, then adapt for larger screens
- C. Remove all desktop features
- D. Use mobile phone images on every page

8. Which practice improves accessibility?

- A. Using colour alone to show errors
- B. Removing form labels
- C. Providing clear labels for form fields
- D. Making text as small as possible

9. Why should a project plan be reviewed before coding?

- A. To make the project longer
- B. To confirm that requirements and screens match the intended problem
- C. To avoid writing requirements
- D. To prevent the use of AI tools

13.2 Short-answer questions

1. Explain why an application should begin with a clearly defined problem.

2. What is the difference between a functional requirement and a non-functional requirement? Give one example of each.

3. What is an MVP, and why is it useful for a beginner project?

4. List four questions you would ask when gathering application requirements.

5. Explain the purpose of a user flow.

6. Describe two ways to make an application responsive on mobile devices.

7. List four basic accessibility practices that should be considered during planning.

13.3 Practical task

Choose a practical app idea and prepare a project brief. Your submission should contain:

- The application name, problem and target users.
- The main goal and essential first-version features.
- At least three main screens and their purposes.
- A user flow for one important task.
- A written layout description for the main screen.
- Responsive and mobile-first design requirements.
- At least four accessibility requirements.
- A reviewed project plan prepared with an AI coding agent.

Do not begin full application development for this assessment. The plan will be used as preparation for Module 5.', 13, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Key Terms', 'text', 'Key terms used in this module:

- Accessibility: Designing an application so people with different abilities can use it.
- Functional requirement: A feature or action the application must provide.
- Non-functional requirement: A quality or condition the application should meet.
- MVP (Minimum Viable Product): The smallest useful version of an application that solves its main problem.
- Responsive design: An approach that adapts an interface to different screen sizes.
- Mobile-first design: Planning for small screens first, then adapting the design for larger screens.
- UI (User Interface): The visible parts of an application that users interact with.
- User flow: The sequence of steps a user follows to complete a task.', 14, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Preparation for Module 5', 'text', 'Bring your completed project brief and interface plan to the next module. In Module 5, students will use Google AI Studio for prototyping where appropriate and begin building a first working web application with HTML, CSS and JavaScript. The approved plan will help guide the structure and features of that application.

Keep the project brief available. Do not replace it with a new project idea unless there is a clear reason and the instructor approves the change.', 15, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 4;
