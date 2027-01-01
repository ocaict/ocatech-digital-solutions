-- 045-ai-app-module-2.sql — add Module 2 content for AI App Development.
-- Adds MODULE 2: DEVELOPMENT ENVIRONMENT SETUP with 14 lessons from
-- aicourse/AI_App_Development_Module_2.docx and publishes it.
--
-- Run after a backup:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/045-ai-app-module-2.sql

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'ai-app-development', 'MODULE 2: DEVELOPMENT ENVIRONMENT SETUP', 2, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'ai-app-development' AND position = 2
);

UPDATE lms_modules
SET title = 'MODULE 2: DEVELOPMENT ENVIRONMENT SETUP', published = 1
WHERE course_slug = 'ai-app-development' AND position = 2;

DELETE FROM lms_lessons
WHERE module_id IN (
  SELECT id FROM lms_modules
  WHERE course_slug = 'ai-app-development' AND position = 2
);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Introduction', 'text', 'Before building applications, developers need a suitable working environment. A development environment is the collection of software and tools used to create, manage and run an application.

In this module, you will install Visual Studio Code, Node.js and npm, and OpenCode. You will learn basic terminal commands, connect an AI model provider and get introduced to Freebuff as an alternative coding agent.

The practical instructions focus on Windows 10 and Windows 11. Students using macOS or Linux should follow the equivalent official instructions for their operating system.

Learning Objectives

- Install and open Visual Studio Code (VS Code).
- Install Node.js and npm and confirm that they work.
- Open and use a terminal in Windows and VS Code.
- Install and start OpenCode.
- Understand AI model providers and connect a provider.
- Recognize how Freebuff can be used as an alternative coding agent.
- Create a practice project folder and complete a basic coding-agent task.', 1, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Tools Required', 'text', 'The tools used in this module are:

- Visual Studio Code (VS Code): Code editor. Open project folders and view or edit project files.
- Node.js: JavaScript runtime. Allows JavaScript tools and development utilities to run on the computer.
- npm (Node Package Manager): Package manager. Installs and manages JavaScript tools and packages.
- OpenCode: Primary AI coding agent. Works with project files and helps build application features.
- AI model provider: AI model service. Provides access to models through an account or API key.
- Freebuff: Alternative AI coding agent. Can perform coding tasks through its supported interface.', 2, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Installing Visual Studio Code', 'text', 'Visual Studio Code (VS Code) is a code editor used to open project folders, view files and edit application code. It is not the same as an AI coding agent.

Step 1: Download

1. Visit https://code.visualstudio.com/download.
2. Choose the Windows download that matches your computer. Most standard Windows computers use the Windows x64 User Installer.
3. Wait for the installer to download.

Step 2: Install

1. Open the downloaded installer.
2. Accept the licence agreement.
3. Keep the recommended installation options.
4. If offered, enable the options to add VS Code to PATH and add “Open with Code” to the Windows context menu.
5. Complete the installation and open VS Code from the Start menu.

The User Installer is suitable for most personal computers and normally does not require administrator permission.

Step 3: Explore the interface

- Explorer: displays project folders and files.
- Editor: the main area where files are viewed and edited.
- Activity Bar: provides access to Explorer, Search, Source Control and Extensions.
- Terminal: lets you type commands without leaving VS Code.
- Extensions: adds language support and other editor features when needed.

You do not need to install many extensions now. Add them only when a project or instructor requires them.', 3, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Installing Node.js and npm', 'text', '4.1 What is Node.js?

Node.js is a program that allows JavaScript code to run outside a web browser. Many modern development tools use it.

4.2 What is npm?

npm means Node Package Manager. It is installed with Node.js and is used to download and manage tools and code packages needed by JavaScript projects.

Step 1: Download Node.js

1. Visit https://nodejs.org/en/download/.
2. Choose the version marked LTS (Long-Term Support). This is the recommended release line for most learners and projects.
3. For Windows, download the Windows Installer (.msi) that matches your computer.

Step 2: Install Node.js

1. Open the downloaded installer.
2. Follow the setup instructions and keep the recommended options.
3. Make sure the option to add Node.js to PATH remains enabled, if shown.
4. Complete the installation.
5. Close any terminals that were already open, then open a new terminal.

Step 3: Confirm the installation

Open Windows Terminal or PowerShell. You can also open the integrated terminal in VS Code by pressing Ctrl + ` (the backtick key). Run these commands one at a time:

node -v
npm -v

Each command should display a version number. The exact numbers may change as new releases become available. If both commands display version numbers, Node.js and npm are available.

Remember: Node.js runs JavaScript outside the browser. npm installs and manages development packages. They work together but perform different jobs.', 4, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding and Using the Terminal', 'text', 'A terminal is a text-based interface where you type commands to perform tasks on your computer. Developers use it to create folders, run applications, install tools and start coding agents.

5.1 Open the terminal

- Windows Terminal: open the Start menu, search for Windows Terminal and launch it. PowerShell is suitable for this course.
- VS Code: open VS Code and press Ctrl + ` to show the integrated terminal.
- Coding agents: OpenCode and Freebuff can also be started from a terminal when using their command-line versions.

5.2 Basic terminal commands

- pwd: Show the current folder in PowerShell. Example: pwd
- dir: List files and folders in the current location. Example: dir
- cd: Move into another folder. Example: cd Documents
- mkdir: Create a new folder. Example: mkdir PracticeApp
- cls: Clear the terminal screen. Example: cls

5.3 Create a course project folder

Run these commands in PowerShell:

mkdir $HOME\AI-App-Projects
cd $HOME\AI-App-Projects

The first command creates a folder in your Windows user folder. The second moves the terminal into it. You can also create the folder using File Explorer and open it in VS Code using File > Open Folder.', 5, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Installing and Starting OpenCode', 'text', 'OpenCode is the primary AI coding agent for this course. It can inspect a project, create and modify files, run approved commands and help implement application features. You remain responsible for giving instructions and reviewing its work.

6.1 Choose an OpenCode version

OpenCode provides a desktop application and a terminal-based version. For beginners on Windows, the desktop application is a straightforward way to get started. The terminal version is useful when working directly from a project folder.

Option A: OpenCode Desktop

1. Visit https://opencode.ai/.
2. Open the download section and select the Windows version that matches your computer: x64 for most standard Windows PCs, or ARM64 for supported ARM devices.
3. Download and run the installer.
4. Follow the installation prompts and launch OpenCode.
5. Open your course practice folder or create a new practice project when prompted.

Use the official OpenCode website for the current desktop installer. Do not download installers from unofficial file-sharing websites.

Option B: OpenCode terminal version

If you want to use OpenCode from the terminal, first confirm that Node.js and npm are installed. Then run:

npm install -g @opencode/cli

When installation finishes, check that the command is available:

opencode --version

If a version is displayed, the command-line installation is available. If Windows cannot find the command, close and reopen the terminal before troubleshooting.

6.2 Start OpenCode in a project

For the terminal version, move into your practice project folder first, then run:

opencode

OpenCode should start in that folder. Its project context matters: it should work on the folder you intended, not an unrelated location. For the desktop version, select or open the same practice folder.', 6, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding AI Model Providers', 'text', '7.1 What is an AI model provider?

An AI model provider is a service that gives an application or coding agent access to Artificial Intelligence models. The coding agent is the tool you interact with; the provider supplies the model that generates responses and helps with coding.

Some providers offer several models. Models can differ in speed, coding ability, context size, availability and cost.

7.2 Providers introduced in this course

- OpenRouter: provides access to models from different developers through one service.
- NVIDIA: provides access to AI models and services through NVIDIA’s platform.
- Groq: provides access to models through its inference service.

Available models, account requirements, usage limits and prices can change. Check each provider’s official dashboard before using a model. Do not assume every model or API request is free.

7.3 What is an API key?

API means Application Programming Interface. An API allows two software systems to communicate. An API key is a private credential used by a service to identify and authorize requests from an application or tool.

Treat an API key like a password. Never publish it, paste it into a public document, share it in a screenshot or place it directly in application code.

7.4 Create a provider account and API key

The exact screens may change, but the general process is:

1. Choose a provider that supports the model you want to use.
2. Visit its official website and create or sign in to an account.
3. Open the provider’s API key or developer settings.
4. Create a new API key and copy it when the provider displays it.
5. Store the key securely. Do not send it to another person or include it in a public file.

Official provider websites:

- OpenRouter: https://openrouter.ai/
- NVIDIA Build: https://build.nvidia.com/
- Groq Console: https://console.groq.com/

7.5 Connect a provider in OpenCode

OpenCode supports provider connections through its connection command. In the OpenCode terminal interface, enter:

/connect

1. Choose the provider from the displayed list.
2. Follow the sign-in or API-key instructions shown by OpenCode.
3. Open the model selector:

/models

1. Choose an available model from the list.

The provider and model names shown in your installation may differ from examples in class. Select a model that is actually available to your account.

OpenRouter has a built-in provider integration in OpenCode. Other providers may appear in the provider list or require provider-specific configuration. Follow the current OpenCode provider documentation rather than guessing a model ID or endpoint.

For NVIDIA or any provider not shown in the connection list, ask the instructor to demonstrate the supported custom-provider configuration for the selected model. Do not copy configuration values from an unrelated model or service.

7.6 Check the connection

After selecting a model, send a simple test request:

Explain what a web application is in two short sentences.

If the agent returns a response, the model connection is working. If it reports an authentication, model or usage error, check the provider account, selected model and connection settings.', 7, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Introducing Freebuff', 'text', 'Freebuff is an alternative AI coding agent. It can work with project files and run development tasks through its supported desktop, terminal or browser experiences. In this course, it is introduced as an alternative to OpenCode, not a replacement for the primary tool.

8.1 Install Freebuff using npm

Confirm that Node.js and npm are installed. Open a new terminal and run:

npm install -g freebuff

After installation, check whether the command is available:

freebuff --version

If the version command is not supported by the installed release, use the command shown in the current Freebuff documentation to verify the installation.

8.2 Start Freebuff in a project folder

Move into your practice folder or another project folder, then run:

freebuff

Follow the sign-in or first-run instructions shown by the application. Describe a small task and review the changes it proposes or makes.

Freebuff also offers a desktop application for supported operating systems. Use its official project page for current installation choices: https://github.com/CodebuffAI/freebuff.

8.3 OpenCode and Freebuff

- OpenCode: Primary coding agent. Use it for the main course demonstrations and project development.
- Freebuff: Alternative coding agent. Use it to understand another way to work with an AI coding agent.

Students do not need to run both agents at the same time. Learn the main workflow with OpenCode first.', 8, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Working Safely with AI Coding Agents', 'text', 'Coding agents can make changes to files and may run commands. Before allowing an agent to work, make sure you understand which project folder it is using.

- Work inside a dedicated project folder, not your entire Documents or Windows folder.
- Read the agent’s proposed actions and review file changes.
- Do not approve commands you do not understand. Ask the instructor when unsure.
- Keep API keys, passwords and database credentials private.
- Do not place secrets in public repositories or screenshots.
- Keep a separate copy of important files before major changes.
- Test the result instead of assuming generated code is correct.

An AI coding agent is an assistant, not an authority. You decide what it is allowed to change and whether its work is acceptable.', 9, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Practical Demonstration: Your First Coding-Agent Task', 'text', 'This activity confirms that the development environment is ready. It is not yet the main application project.

Step 1: Create a practice folder

Create a folder named Module2-Practice inside your AI-App-Projects folder. Open that folder in VS Code and OpenCode.

Step 2: Give OpenCode a small task

Enter the following instruction in OpenCode:

I am a beginner learning AI-assisted application development.
In this empty practice folder, create a simple welcome page using
HTML and CSS only.
Requirements:
1. Create an index.html file.
2. Create a styles.css file and link it to the HTML file.
3. Display the heading “My First AI-Assisted Project”.
4. Add a short paragraph explaining that this is a practice page.
5. Use a clean, readable layout that works on a phone and computer.
6. Do not add JavaScript, frameworks, external libraries or extra files.
7. Explain which files you created and how I can preview the page.
Before running any command, explain what it will do and wait for my approval.

Step 3: Review the result

1. Read the agent’s explanation.
2. Check that the expected files are present in the project folder.
3. Open index.html in a web browser to view the page. If the agent offers a preview command, review it before approving.
4. If something is missing, ask the agent to explain or correct it.

The purpose is to confirm that the coding agent can access the intended folder and respond to a clear task. Detailed prompt-writing techniques will be taught in Module 3.', 10, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Common Problems and Basic Troubleshooting', 'text', 'Common problems and what to check:

- ‘node’ is not recognized: Confirm Node.js installation completed. Close and reopen the terminal. Check that Node.js was added to PATH.
- ‘npm’ is not recognized: Confirm Node.js installation included npm. Open a new terminal and try npm -v again.
- ‘code’ is not recognized: Open VS Code from the Start menu. Re-run the installer and ensure its PATH option is enabled, then reopen the terminal.
- ‘opencode’ is not recognized: Confirm the CLI installation completed, or open the OpenCode desktop application. Reopen the terminal after installation.
- ‘freebuff’ is not recognized: Check the npm installation output, then reopen the terminal. Confirm npm’s global command directory is available in PATH.
- Provider authentication failed: Check that the correct provider was selected and the API key is valid. Reconnect if necessary. Never share the key when asking for help.
- Model is unavailable: Return to /models and select a model currently offered to your account. Check provider availability and usage limits.
- Agent is working in the wrong folder: Stop before approving changes. Close the session and open the correct project folder.

If a problem continues, record the exact error message and show it to the instructor. Do not post API keys, passwords or private account information.', 11, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Summary', 'text', 'In this module, you prepared the basic tools required for AI-assisted application development. You installed Visual Studio Code, Node.js and npm, learned how to use the terminal, and installed or accessed OpenCode.

You also learned what AI model providers and API keys are, how to connect a provider and select a model, and how Freebuff can be used as an alternative coding agent.

You completed a small practice task to confirm that an AI coding agent can work inside a project folder. In the next module, you will learn how to write effective instructions and guide coding agents through development tasks.', 12, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Student Assessment', 'text', 'Part A: Multiple-Choice Questions

Choose the correct answer for each question.

1. What is the main purpose of Visual Studio Code?

- A. To provide internet access.
- B. To open and edit project files.
- C. To replace the computer operating system.
- D. To create API keys.

2. What does Node.js allow developers to do?

- A. Run JavaScript outside a web browser.
- B. Design computer hardware.
- C. Manage Wi-Fi connections.
- D. Create user passwords automatically.

3. What is npm?

- A. A database.
- B. A web browser.
- C. Node Package Manager.
- D. A mobile operating system.

4. Which command checks the installed Node.js version?

- A. node -v
- B. check node
- C. version node
- D. node install

5. What is a terminal used for?

- A. Typing commands to perform development tasks.
- B. Increasing monitor brightness.
- C. Charging a laptop.
- D. Editing photographs only.

6. Which AI coding agent is the primary tool in this course?

- A. Freebuff.
- B. OpenCode.
- C. Microsoft Word.
- D. PowerPoint.

7. What does API mean?

- A. Application Programming Interface.
- B. Automatic Program Installation.
- C. Application Project Information.
- D. Advanced Personal Internet.

8. Why must an API key be kept private?

- A. It is a type of image file.
- B. It can authorize access to a provider account or service.
- C. It improves screen resolution.
- D. It is used to rename folders.

9. Which command opens the OpenCode provider connection flow in its terminal interface?

- A. /connect
- B. /folder
- C. /install
- D. /startkey

10. What should you do before approving a coding agent’s command?

- A. Approve every command immediately.
- B. Check what the command will do and ask for help if unsure.
- C. Close the project folder.
- D. Share your API key in a public message.

Part B: Short-Answer Questions

1. Explain the difference between Node.js and npm.

2. What is the purpose of a code editor in application development?

3. What is an AI model provider?

4. Explain what an API key is and why it must be protected.

5. State two differences between OpenCode and Freebuff in the context of this course.

6. Why should you open an AI coding agent in the correct project folder?

7. List three basic terminal commands and explain what each one does.

Part C: Practical Assessment

Task 1: Environment Verification

Demonstrate that VS Code, Node.js and npm are installed. Show the instructor the result of node -v and npm -v.

Task 2: Project Folder

Create a folder named Module2-Practice inside your course project folder and open it in VS Code.

Task 3: Coding-Agent Demonstration

Use OpenCode to create a simple HTML welcome page and its CSS file. Review the generated files and open the page in a browser.

Task 4: Provider Connection

Connect an available AI model provider in OpenCode, select an available model and send a short test request. Do not display or submit your API key.', 13, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Official Documentation and Downloads', 'text', 'Use official websites when downloading tools or checking updated installation instructions.

- Visual Studio Code download: https://code.visualstudio.com/download
- Visual Studio Code Windows installation: https://code.visualstudio.com/docs/setup/windows
- Node.js downloads: https://nodejs.org/en/download/
- npm installation guidance: https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/
- OpenCode official website and downloads: https://opencode.ai/
- OpenCode installation and getting started: https://opencode.ai/docs/
- OpenCode providers: https://opencode.ai/docs/providers/
- OpenRouter: https://openrouter.ai/
- NVIDIA Build: https://build.nvidia.com/
- Groq Console and documentation: https://console.groq.com/docs/
- Freebuff official project: https://github.com/CodebuffAI/freebuff

Installation screens, supported versions, provider options and pricing may change. Check the official documentation if a screen or instruction differs from the one shown in class.

END OF MODULE 2

Next Module: Prompt Engineering for App Development', 14, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 2;
