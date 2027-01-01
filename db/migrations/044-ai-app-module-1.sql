-- 044-ai-app-module-1.sql — add Module 1 content for AI App Development.
-- Module 1 already existed with a partial 6-lesson draft. This replaces the
-- lessons with the full 11-section content from
-- aicourse/AI_App_Development_Module_1.docx and keeps the module published.
--
-- Run after a backup:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/044-ai-app-module-1.sql

UPDATE lms_modules
SET title = 'MODULE 1: INTRODUCTION TO AI APP DEVELOPMENT', published = 1
WHERE course_slug = 'ai-app-development' AND position = 1;

DELETE FROM lms_lessons
WHERE module_id IN (
  SELECT id FROM lms_modules
  WHERE course_slug = 'ai-app-development' AND position = 1
);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Introduction', 'text', 'Application development is the process of creating software applications that help people perform tasks, solve problems and access services.

Traditionally, developers wrote most of the code themselves. Today, Artificial Intelligence (AI) tools can assist with writing code, designing interfaces, connecting databases, fixing errors and building complete applications.

This course focuses on using AI coding agents to develop practical applications without having to write most of the code manually.

Throughout this course, students will learn how to build web, mobile and desktop applications, improve their functionality, connect databases and external services, and deploy completed projects.

You do not need to be an experienced programmer to begin. The course starts with the basics and gradually introduces the tools and skills required for application development.

What You Will Learn in This Module

- The meaning of application development.
- The different types of applications.
- How Artificial Intelligence supports application development.
- Different approaches to building applications.
- The role of AI coding agents.
- The development workflow used throughout this course.
- The projects and skills you will work on during the course.', 1, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 1;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding Application Development', 'text', '2.1 What Is an Application?

An application, commonly called an app, is a software program designed to perform specific tasks for users.

Examples include:

- Banking applications for financial transactions.
- School management applications for managing students and academic records.
- Shopping applications for purchasing products.
- Inventory applications for tracking business stock.
- Social media applications for communication and sharing content.

Almost every industry uses applications to improve how people work and access services.

2.2 What Is Application Development?

Application development is the process of planning, designing, building, testing and deploying software applications.

For example, imagine a school wants a system to manage student registration, attendance, payments and examination results. An application developer can create a system that allows the school to manage these activities from one platform.

Application development involves understanding the problem, deciding what the application should do and creating the software that solves it.', 2, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 1;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Types of Applications', 'text', '3.1 Web Applications

A web application is software that users access through a web browser, usually using an internet connection.

Examples include:

- Online banking platforms.
- School management systems.
- Online shopping platforms.
- Business management dashboards.
- Customer relationship management systems.

Web applications can run on computers, tablets and smartphones through supported browsers.

Example: A school administrator uses a web application to register students, manage payments and view examination records.

3.2 Mobile Applications

A mobile application is software designed to run on mobile devices such as smartphones and tablets.

Examples include:

- Mobile banking apps.
- Social media apps.
- Delivery applications.
- Educational applications.
- Inventory management applications.

Mobile applications can use device features such as the camera, location services, notifications and file storage, depending on their permissions.

Example: A business owner uses an inventory application on an Android phone to record sales and monitor available products.

3.3 Desktop Applications

A desktop application is software installed and operated on a computer, such as a Windows computer.

Examples include:

- Accounting software.
- Video editing software.
- Office applications.
- Point of Sale (POS) systems.
- Computer management software.

Desktop applications can provide access to computer resources and may work without an internet connection, depending on how they are developed.

Example: A business uses a desktop application to manage sales, print receipts and maintain customer records.

3.4 Comparing the Three Application Types

Compare the three application types:

- Access: Web uses a web browser. Mobile uses a smartphone or tablet. Desktop uses a computer.
- Installation: Web usually does not need installation. Mobile usually needs installation. Desktop usually needs installation.
- Main platform: Web uses a browser. Mobile uses Android and other mobile platforms. Desktop uses Windows and other desktop platforms.
- Internet: All three depend on functionality.
- Device features: Web uses browser-supported features. Mobile uses mobile device features. Desktop uses computer resources.

Important: These application types can share similar features and sometimes use the same backend and database. A business management system, for example, can have a web version for administrators, a mobile version for sales representatives and a desktop version for office staff.', 3, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 1;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Introduction to AI-Assisted Application Development', 'text', '4.1 What Is Artificial Intelligence?

Artificial Intelligence (AI) refers to computer technology that can perform tasks that normally require human intelligence. These tasks include understanding language, recognizing patterns, generating content, analysing information and assisting with problem-solving.

4.2 What Is AI-Assisted Development?

AI-assisted development is an approach to building software where developers use AI tools to help with different development activities.

Instead of manually writing every line of code, developers can describe what they want to build and allow AI tools to assist with implementation.

For example, a developer can instruct an AI tool: “Create a student registration form with fields for full name, email address, phone number and course selection.” The AI tool can generate the code required to create the form.

The developer can then review the result, request changes and confirm that the feature works correctly.

4.3 What Are AI Coding Agents?

An AI coding agent is an AI-powered tool designed to assist with software development tasks.

Unlike a basic chatbot that mainly provides explanations and code suggestions, a coding agent can work with project files, create and modify code, and perform development tasks within its available environment.

Depending on the tool and permissions, a coding agent can:

- Create application files and folders.
- Generate frontend interfaces.
- Build backend functionality.
- Connect applications to databases.
- Integrate external services and APIs.
- Identify and help fix errors.
- Improve existing application features.
- Prepare applications for deployment.

4.4 AI Coding Agents Used in This Course

OpenCode: OpenCode is the primary AI coding agent used in this course. Students will learn to use it to plan, build, modify and improve applications.

Freebuff: Freebuff will be introduced as an alternative coding agent where appropriate.

Students will also learn about compatible AI model providers, including OpenRouter, NVIDIA and Groq, when configuring and using coding agents.

The practical installation and configuration of these tools will be covered in Module 2.

4.5 The Role of the Developer When Using AI

Using AI coding agents does not mean the developer has no responsibilities. The developer must still:

- Understand what the application should accomplish.
- Give clear instructions to the coding agent.
- Review generated code and changes.
- Check whether features work as expected.
- Protect passwords, API keys and user information.
- Make decisions about application functionality.
- Guide improvements and development.

AI can assist with development, but human guidance and verification remain important.', 4, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 1;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Different Approaches to Application Development', 'text', '5.1 Traditional Manual Coding

This approach involves developers writing application code themselves using programming languages such as HTML, CSS, JavaScript and other technologies. The developer controls the development process and manually implements the required features.

5.2 AI-Assisted Coding

In this approach, developers work with AI coding agents to generate and modify application code. The developer provides instructions, reviews the generated work and guides the agent through the development process. This is the primary approach used in this course.

5.3 Visual and No-Code Development

Visual development tools allow users to create applications using graphical interfaces, ready-made components and configuration settings. No-code tools are designed to allow users to build certain applications with little or no traditional programming.

These tools can be useful for simple applications and business workflows, although they may have limitations when advanced customization is required.

5.4 Why This Course Focuses on AI-Assisted Development

AI-assisted development provides an opportunity to build practical applications without manually writing most of the code.

Students will learn to use AI coding agents to:

- Plan application features.
- Generate application interfaces.
- Develop frontend and backend functionality.
- Connect databases.
- Add authentication.
- Integrate Artificial Intelligence features.
- Connect payment systems and automation tools.
- Prepare and deploy applications.

The goal is not simply to generate code but to understand how to guide AI tools in developing useful, functional applications.', 5, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 1;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding the Application Development Workflow', 'text', 'Every application begins with an idea or a problem that needs a solution. The development process involves several stages.

Step 1: Identify the Problem

Determine what problem the application should solve. Example: A school needs a better way to manage student registration and payments.

Step 2: Gather Requirements

Identify what the application should do and the features users will need. For a school system, requirements might include student registration, student records, payment management, attendance tracking and examination records.

Step 3: Plan the Application

Decide how the application will be organized, what pages it needs and how users will interact with it. This includes planning the layout, navigation and features.

Step 4: Develop the Application

Use the appropriate development tools and AI coding agents to build the application. This may involve creating the frontend, backend and other required components.

Step 5: Connect the Database and Services

Connect the application to a database for storing information. Where necessary, integrate external services such as payment systems, email services and Artificial Intelligence APIs (Application Programming Interfaces).

Step 6: Test and Improve

Check that the application works correctly. Identify problems, improve features and confirm that the application meets its requirements.

Step 7: Deploy the Application

Deployment means making the application available for users. For example, a web application can be published online using hosting platforms such as Netlify or Cloudflare Pages.

Step 8: Maintain and Improve

Applications may require updates after deployment. Developers can add features, improve performance, correct problems and respond to user feedback.

IDEA → REQUIREMENTS → PLANNING → DEVELOPMENT → INTEGRATION → TESTING → DEPLOYMENT → MAINTENANCE', 6, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 1;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding the Course Projects and Learning Roadmap', 'text', 'This course follows a progressive development approach. Students will build and extend applications as they learn new technologies. The aim is to reuse existing projects wherever practical instead of starting from scratch at every stage.

Stage 1: Foundations (Modules 1–4)

Understand application development, prepare the development environment, learn to work with AI coding agents, write effective development instructions, and plan application ideas and interfaces.

Stage 2: Web Application Development (Modules 5–11)

Build a complete web application progressively using HTML, CSS, JavaScript, React, Node.js and Express. Add database integration, authentication and external APIs, then test and deploy the application.

Stage 3: Progressive Web Applications (Modules 12–15)

Convert the existing web application into a Progressive Web App (PWA). A PWA is a web application that can offer an app-like experience, including installation on supported devices and offline functionality where configured.

Stage 4: Android Application Development (Modules 16–19)

Use Capacitor to convert the existing web application into an Android application and build a separate mobile application using React Native and Expo. Learn about device testing and Android application distribution.

Stage 5: Windows Desktop Application Development (Modules 20–22)

Reuse the web application where appropriate to create Windows desktop applications using Electron.js and Neutralinojs. Learn about desktop features, packaging and distribution.

Stage 6: AI API Integration (Modules 23–25)

Connect AI models to applications and build features such as AI chatbots, virtual assistants, content generation, document processing, text summarization, AI-powered search, and image and file analysis where supported.

Stage 7: Payments and Automation (Modules 26–28)

Integrate Paystack for online payments, Make for workflow automation, n8n for advanced automation, and webhooks for communication between applications and external services.

Stage 8: Final Production and Portfolio (Modules 29–30)

Complete a capstone project, demonstrate applications, prepare a portfolio and explore opportunities to offer application development services commercially.', 7, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 1;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Practical Exercise', 'text', 'Exercise 1: Identify and Classify Applications

Identify five applications you use regularly. For each application, provide:

- Application name.
- Its primary purpose.
- Application type (web, mobile or desktop).
- The problem it solves.
- Its intended users.

Exercise 2: Identify an Application Idea

Think of a problem in your school, business, workplace or community that could be solved using an application. Write a short description containing:

- The problem you have identified.
- Who experiences the problem.
- How an application could help solve it.
- Three features the application should have.

You do not need to write code for this exercise.', 8, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 1;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Common Misconceptions About AI App Development', 'text', 'Misconception 1: AI can build any application without human involvement.

AI can assist with many development tasks, but applications still require proper instructions, review and testing.

Misconception 2: You must be an expert programmer to use AI coding agents.

Beginners can use coding agents, provided they learn how to describe requirements, guide development and verify results.

Misconception 3: Generated code is always correct.

AI-generated code can contain errors, security weaknesses or incomplete functionality. Generated changes must be reviewed and tested.

Misconception 4: Every application requires the same technology.

Different applications have different requirements. The choice of tools depends on the application’s purpose, features and target platform.

Misconception 5: Building an application ends when the code is generated.

An application must also be tested, deployed and maintained.', 9, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 1;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Summary', 'text', 'In this module, you learned that application development involves creating software to solve real-world problems. You explored the three major application types: web, mobile and desktop applications.

You also learned how Artificial Intelligence supports application development and how AI coding agents such as OpenCode can assist with building application features.

You were introduced to different development approaches and the complete application development workflow, from identifying a problem to deploying and maintaining an application.

Finally, you explored the eight stages of this course and the projects you will progressively develop.

The next module will focus on preparing your development environment and installing the tools required for practical application development.', 10, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 1;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Student Assessment', 'text', 'Part A: Multiple-Choice Questions

Choose the correct answer for each question.

1. What is application development?

- A. The process of browsing the internet.
- B. The process of creating software applications to perform specific tasks.
- C. The process of repairing computer hardware.
- D. The process of designing computer networks.

2. Which of the following is an example of a web application?

- A. An online banking platform accessed through a browser.
- B. A computer calculator installed on Windows.
- C. A physical calculator.
- D. A computer keyboard.

3. What is an AI coding agent?

- A. A computer operating system.
- B. A device used for internet connectivity.
- C. An AI-powered tool that assists with software development.
- D. A computer storage device.

4. Which AI coding agent is the primary tool for this course?

- A. Photoshop.
- B. OpenCode.
- C. Microsoft Excel.
- D. CorelDRAW.

5. What is the main purpose of a database in an application?

- A. To store and manage application information.
- B. To increase screen brightness.
- C. To replace the operating system.
- D. To improve internet speed.

6. What does deployment mean?

- A. Removing an application.
- B. Deleting application files.
- C. Making an application available for users.
- D. Changing the computer password.

7. Which of the following is a mobile application development technology covered in this course?

- A. React Native.
- B. Microsoft Word.
- C. CorelDRAW.
- D. Notepad.

8. What should happen after an AI coding agent generates application code?

- A. The code should automatically be assumed correct.
- B. The application should be reviewed and tested.
- C. All project files should be deleted.
- D. The computer should be restarted.

9. Which technology will be used to build Windows desktop applications?

- A. Electron.js.
- B. HTML only.
- C. Paystack.
- D. Google Forms.

10. What is the final stage of this course primarily about?

- A. Installing computer drivers.
- B. Learning how to browse the internet.
- C. Completing projects, presenting applications and exploring commercialization.
- D. Formatting documents.

Part B: Short-Answer Questions

1. Explain application development in your own words.

2. Differentiate between web, mobile and desktop applications.

3. What is AI-assisted application development?

4. Mention four tasks an AI coding agent can help developers perform.

5. Explain why developers must review and test AI-generated code.

6. List the major stages involved in developing an application.

7. What is the purpose of the progressive project approach used in this course?

Part C: Practical Assessment

Task 1: Application Identification

Identify five applications and classify each as web, mobile or desktop.

Task 2: Application Idea

Identify one real-world problem that could be solved using an application. Describe the problem, intended users and at least three features the application should provide.

Task 3: Development Workflow

Arrange the following activities in their correct development order:

- Deployment.
- Requirements gathering.
- Testing.
- Identifying the problem.
- Application planning.
- Application development.
- Maintenance.', 11, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 1;
