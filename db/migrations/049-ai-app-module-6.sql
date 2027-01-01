-- 049-ai-app-module-6.sql — add Module 6 content for AI App Development.
-- Adds MODULE 6: BUILDING MODERN WEB APPLICATIONS with 18 lessons from
-- aicourse/AI_App_Development_Module_6.docx and publishes it.
--
-- Run after a backup:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/049-ai-app-module-6.sql

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'ai-app-development', 'MODULE 6: BUILDING MODERN WEB APPLICATIONS', 6, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'ai-app-development' AND position = 6
);

UPDATE lms_modules
SET title = 'MODULE 6: BUILDING MODERN WEB APPLICATIONS', published = 1
WHERE course_slug = 'ai-app-development' AND position = 6;

DELETE FROM lms_lessons
WHERE module_id IN (
  SELECT id FROM lms_modules
  WHERE course_slug = 'ai-app-development' AND position = 6
);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Introduction', 'text', 'In Module 5, you created a basic web application using HTML, CSS and JavaScript. As an application grows, keeping every screen and interaction in a few files can become difficult. React helps developers organize an interface into smaller, reusable parts called components.

In this module, you will create a React project and use components to build application sections, pages and forms. You will also add navigation so users can move between pages without treating the application as a collection of unrelated files.

OpenCode remains the primary AI coding agent. You will use it to plan and implement the React application, but you will also learn the meaning of the files and concepts it creates. Freebuff can be used as an alternative where appropriate.', 1, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Learning Objectives', 'text', 'By the end of this module, students should be able to:

- Explain what React is and why component-based development is useful.
- Create a React project using Vite and npm.
- Recognize the important folders and files in a React project.
- Create, reuse and organize React components.
- Build separate pages for the main areas of an application.
- Add page navigation using React Router.
- Create forms and handle user input in React.
- Use props to pass information between components.
- Use state to display and update changing information.
- Guide OpenCode to build and improve the existing project without losing agreed features.', 2, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Introduction to React', 'text', '3.1 What is React?

React is a JavaScript library for building user interfaces. A user interface (UI) is the part of an application that people see and interact with. React allows developers to create interfaces from reusable components.

Instead of writing one large page containing every section, developers can create smaller parts such as a header, navigation menu, product card, form and dashboard summary. These parts can be combined to create complete pages.

3.2 Why use React?

- Reusable components reduce repeated interface code.
- A large interface can be divided into smaller parts that are easier to understand.
- Data changes can update the displayed interface through React state.
- Related pages and features can be organized into a clearer project structure.

3.3 React and the technologies from Module 5

- JavaScript: The programming language used to write component logic and application behaviour.
- JSX (JavaScript XML): A syntax that lets developers describe interface elements using markup-like expressions inside JavaScript.
- CSS: Styles components and controls the visual layout.
- React: Helps organize and update the user interface using components and state.
- Vite: A development tool used in this module to create and run the React project.

React does not replace the need to understand HTML, CSS and JavaScript. It uses these skills in a more organized way. JSX looks similar to HTML, but it follows some JavaScript and React rules.', 3, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Preparing a React Development Environment', 'text', '4.1 Prerequisites

Before creating the project, confirm that Node.js and npm are installed. They were introduced in Module 2.

Check Node.js and npm

node -v
npm -v

Use a current supported Node.js Long-Term Support (LTS) release. Vite’s supported Node.js requirements can change, so check the current Vite documentation if the setup command reports a version problem.

4.2 Create a React project with Vite

Vite provides a starter project, a local development server and a build command. The following commands create a new React project using the JavaScript template.

Terminal commands: create and run the React project

npm create vite@latest my-react-app -- --template react
cd my-react-app
npm install
npm run dev

If the folder name my-react-app already exists, choose another name or create the project in a suitable empty location. When the development server starts, the terminal displays a local address. Open that address in your browser.

4.3 Open the project in VS Code

1. Open Visual Studio Code.
2. Choose File, then Open Folder.
3. Select the new my-react-app folder.
4. Open the integrated terminal and confirm it is inside the project folder.
5. Keep the terminal running while you work with the development server.

4.4 Stop the development server

When you need to stop the local server, return to the terminal where it is running and press Ctrl + C. To start it again later, open the project folder and run:

Restart the local development server

npm run dev', 4, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding the React Project Structure', 'text', 'A Vite React project contains several files and folders. The agent may add more folders as the application grows. Learn the purpose of the main items rather than trying to memorize every generated file.

- index.html: The browser entry HTML file containing the root element where React is displayed.
- src/: Contains the main application source code.
- src/main.jsx: Starts the React application and connects the root component to the HTML page.
- src/App.jsx: The main application component in the starter project.
- src/index.css or src/App.css: Styles used by the application; exact starter files can vary.
- public/: Stores static files that are served directly, such as certain images or icons.
- package.json: Lists project information, dependencies and available commands.
- node_modules/: Contains installed packages. npm creates this folder; do not edit it manually.

5.1 Suggested structure for the learning project

Illustrative project structure

my-react-app/
index.html
package.json
public/
src/main.jsx
src/App.jsx
src/index.css
src/components/Header.jsx
src/components/Navigation.jsx
src/pages/Dashboard.jsx
src/pages/Products.jsx
src/pages/AddProduct.jsx

This is a suggested organization, not a rule that every React project must follow. OpenCode may create additional files for routing, styles or other features. Ask the agent to explain unfamiliar files before deleting them.', 5, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Creating and Reusing React Components', 'text', '6.1 What is a component?

A component is a reusable part of a user interface. In a React project, a component is commonly written as a JavaScript function that returns JSX.

Simple component example

function WelcomeMessage() {
return <h2>Welcome to the application</h2>;
}
export default WelcomeMessage;

Component names begin with a capital letter. A component can be displayed inside another component using a tag-like form such as <WelcomeMessage />.

6.2 Break a page into components

A dashboard page might be divided into a header, navigation, summary cards and a recent-activity section. Each part can be developed and updated separately.

- Header: Shows the application name and top-level actions.
- Navigation: Displays links to the application’s pages.
- SummaryCard: Displays one summary value and its label.
- ProductCard: Displays details about one product.
- ProductForm: Collects information about a product.

6.3 Reuse a component

A component can be used more than once. For example, a SummaryCard component can display total products, sales and low-stock items. The information changes, but the visual structure stays consistent.

6.4 JSX basics

- Use className instead of the HTML class attribute in JSX.
- Close elements correctly, including elements that do not have separate closing tags.
- Wrap multiple returned elements in one parent element or a React fragment.
- Use curly braces to display JavaScript values inside JSX.
- Use a unique key when displaying a list of items.

JSX example

function ProductTitle() {
const name = "Rice";
return <h2 className="product-title">{name}</h2>;
}', 6, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Building Application Pages', 'text', '7.1 What is a page?

A page is a main view or destination within an application. Examples include Dashboard, Products, Add Product and Sales History. A page is often built by combining several smaller components.

7.2 Plan pages from the approved project brief

Use the screens identified in Module 4. Do not create pages simply to make the project look bigger. Each page should support a user task or provide useful information.

- Dashboard: Shows a summary and shortcuts to common tasks.
- Products: Displays the current product list.
- Add Product: Provides a form for entering a new product.
- Sales History: Shows recorded sales or transaction information.

7.3 Separate page components from shared components

Shared components, such as the header and navigation, may appear on several pages. Page components contain the main content for a particular destination. Keeping these responsibilities clear makes the project easier to maintain.', 7, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Adding Navigation Between Pages', 'text', '8.1 What is navigation?

Navigation allows users to move from one page or section to another. A small application may use a header menu or sidebar with links to its main pages.

8.2 React Router

React Router is a routing library that connects URL paths to React page components. For this module, use its declarative routing approach. The current React Router installation guide uses the react-router package.

Install React Router

npm install react-router

A simple routing setup uses BrowserRouter to provide routing, Routes to contain route definitions, Route to connect a URL path to a page, and Link to create navigation links.

Illustrative routing example

import { BrowserRouter, Routes, Route, Link } from "react-router";
function App() {
return (
<BrowserRouter>
<nav>
<Link to="/">Dashboard</Link>
<Link to="/products">Products</Link>
<Link to="/add-product">Add Product</Link>
</nav>
<Routes>
<Route path="/" element={<Dashboard />} />
<Route path="/products" element={<Products />} />
<Route path="/add-product" element={<AddProduct />} />
</Routes>
</BrowserRouter>
);
}

This is a teaching example. The Dashboard, Products and AddProduct components must also be created and imported. A real project may place the router in a separate file and use a shared page layout.

8.3 Navigation checks

- Each navigation link should lead to the correct page.
- The active page should be understandable to the user.
- The navigation should remain usable on small screens.
- A page should not disappear because its route path is misspelled.
- The browser back and forward controls should behave as expected.', 8, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Creating Forms in React', 'text', '9.1 What is a form?

A form collects information from a user. Examples include adding a product, editing a customer record or entering a contact message. Forms commonly contain labels, text fields, number fields, selection controls and buttons.

9.2 Controlled form fields

A controlled input is a form field whose displayed value is managed by React state. When a user types, an event handler updates the state. This gives the application a clear way to read and validate the information.

Simple controlled form example

import { useState } from "react";
function ProductForm() {
const [name, setName] = useState("");
function handleSubmit(event) {
event.preventDefault();
alert(`Product name: ${name}`);
}
return (
<form onSubmit={handleSubmit}>
<label htmlFor="product-name">Product name</label>
<input
id="product-name"
value={name}
onChange={(event) => setName(event.target.value)}
required
/>
<button type="submit">Save product</button>
</form>
);
}
export default ProductForm;

The example demonstrates input handling only. It displays the submitted value in a browser alert; it does not save a permanent product record. Database storage is covered later in the course.

9.3 Basic form validation

Validation checks whether the information entered meets the application’s requirements. Examples include checking that a required name is present, a quantity is a valid positive number, or an email address has an acceptable format.

- Use visible labels so users know what each field requires.
- Mark required fields clearly.
- Show a helpful message when information is missing or invalid.
- Do not rely only on colour to communicate an error.
- Keep the user’s entered information when showing a validation message, where appropriate.

9.4 Form handling prompt

Prompt: Create a React form

Create a React form for the existing application.
Use controlled inputs and React state.
Include clear labels and required-field validation.
Show helpful messages when the input is invalid.
When the form is submitted, prevent the browser’s default page reload and pass the valid values to a handler.
Do not add database storage or backend APIs in this task.
Keep the existing visual style and responsive layout.', 9, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Passing Data with Props and Updating State', 'text', '10.1 Props

Props, short for properties, allow a parent component to pass information to a child component. For example, a Products page can pass a product name and price to a ProductCard component.

Props example

function ProductCard({ name, price }) {
return (
<article>
<h3>{name}</h3>
<p>Price: {price}</p>
</article>
);
}
function Products() {
return <ProductCard name="Rice" price="₦2,500" />;
}

Props are read by the receiving component. A child component should not directly change the parent’s props.

10.2 State

State is information a component remembers while the application is running. When state is updated using its setter function, React can update the displayed interface.

State example using useState

import { useState } from "react";
function QuantityCounter() {
const [quantity, setQuantity] = useState(0);
return (
<section>
<p>Quantity: {quantity}</p>
<button onClick={() => setQuantity(quantity + 1)}>
Add one
</button>
</section>
);
}

The useState Hook provides the current value and a function to update it. A Hook is a special React function. In this beginner module, call Hooks at the top level of a component, not inside loops or conditions.

10.3 Props and state are different

- Props: Information passed into a component. Used to configure or provide data to a child component. The receiving component should not directly modify its props.
- State: Information managed by a component. Used for information that can change while the component is running. Update state using the setter function returned by useState.

For this module, use simple local state to demonstrate form input and interface updates. Shared application data, permanent storage and more complex state management can be developed as the application grows.', 10, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Building the React Application with OpenCode', 'text', '11.1 Prepare the agent with project context

OpenCode should work in the React project folder. Give it the approved project brief and explain that the original Module 5 project must remain unchanged. Ask it to inspect the current React files before proposing changes.

11.2 Copy-ready planning prompt

Prompt: Plan the React application structure

I am extending my existing application as part of a beginner React learning project.
Project brief:
[Paste the approved project brief from Module 4]
Previous version:
I built a basic HTML, CSS and JavaScript version in Module 5.
That original project must remain unchanged in its own folder.
For this React version, use the existing React project in the current workspace. Review the files before making changes.
Plan how to organize the application using:
- Reusable React components
- Separate pages for the agreed screens
- Navigation between pages using React Router
- React forms for the agreed input tasks
- Props and useState where appropriate
Keep the existing project scope. Do not add database, authentication, external API or payment features.
List the files you intend to create or update and explain why.
Wait for my approval before editing files.

11.3 Copy-ready implementation prompt

Prompt: Build the approved React application

The React implementation plan is approved.
Build the agreed application in the current React project.
1. Create the shared components and page components.
2. Configure navigation for the approved pages.
3. Create the required forms with controlled inputs.
4. Use props to pass data to reusable components.
5. Use state for simple changing interface data.
6. Preserve the approved visual direction and responsive layout.
7. Keep the code organized and explain important files.
8. Do not add backend, database or unrelated features.
After implementation, summarize the files changed and explain how I can open and demonstrate each page and form.

11.4 Review changes with the agent

After the agent finishes, ask it to explain the main components, routes and forms. Review the changed files and confirm that the original project folder has not been modified. If the agent changes too much at once, ask it to work on one page or component at a time.

Prompt: Review the React implementation

Review the React changes you just made.
Explain the purpose of each new component and page.
List the routes and explain where each one leads.
Identify the form fields and how their values are handled.
Point out any incomplete behaviour or known limitations.
Do not make further changes until I approve them.', 11, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Guided Practical Project', 'text', 'Activity: Build a React version of the application planned in Module 4 and introduced in Module 5. Use the same application idea and first-version requirements.

1. Create a separate React project using Vite.
2. Open the project in VS Code and start the development server.
3. Ask OpenCode to inspect the starter files and propose an application structure.
4. Create reusable components such as a header, navigation menu and summary card.
5. Create the pages identified in the project brief.
6. Add navigation between the pages using React Router.
7. Create at least one form using controlled inputs.
8. Use props to pass information to a reusable component.
9. Use state to update at least one displayed value.
10. Open the application in a browser and demonstrate the pages, navigation and form behaviour.
11. Ask OpenCode to summarize the implementation and list any incomplete features.

Expected result: A React frontend version of the existing application with reusable components, separate pages, working navigation and at least one interactive form. Permanent database storage is not required for this module.', 12, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Common Mistakes and Troubleshooting', 'text', 'Common problems and what to check or ask the agent to do:

- The development server does not start: Check Node.js and npm versions, install dependencies with npm install, and read the terminal error.
- The browser shows a blank page: Check the terminal and browser console for errors; confirm the root component is rendered.
- A component does not appear: Check its import path, export statement, component name capitalization and where it is used.
- The page reports a JSX error: Check closing tags, brackets, parentheses and whether multiple returned elements have a shared wrapper.
- Navigation links do not work: Confirm the router wraps the application and each Link path matches a Route path.
- A form refreshes the page unexpectedly: Check that the submit handler calls event.preventDefault().
- Typing in an input does not update its value: Check the value and onChange props and confirm the state setter is called.
- A list displays a warning about keys: Give each rendered list item a stable unique key.
- The agent changes unrelated files: Ask it to inspect the change list, revert unrelated edits safely and work on one requested task at a time.

When asking OpenCode to investigate a problem, provide the exact error message, the action that caused it and the result you expected. Do not paste passwords, private tokens or secret configuration values into prompts.', 13, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Summary', 'text', 'You have learned how React organizes user interfaces using reusable components. You created a React project with Vite, reviewed its file structure, built pages, added navigation with React Router and created forms that handle user input.

You also learned how props pass information between components and how state allows a component to update its displayed information. These skills provide a foundation for adding richer application functionality in Module 7.', 14, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Student Assessment', 'text', '15.1 Multiple-choice questions

1. What is React mainly used for?

- A. Managing computer hardware
- B. Building user interfaces
- C. Replacing the operating system
- D. Creating database backups

2. What is a React component?

- A. A reusable part of a user interface
- B. A type of database
- C. A hosting account
- D. A browser extension

3. Which tool is used in this module to create and run the starter React project?

- A. Paystack
- B. Vite
- C. MongoDB Atlas
- D. OBS

4. What is JSX?

- A. A database language
- B. A syntax for describing UI using markup-like expressions in JavaScript
- C. A CSS framework
- D. A payment gateway

5. What do props allow a component to do?

- A. Pass information to another component
- B. Install Node.js
- C. Publish a website
- D. Store a password securely

6. What is React state used for?

- A. Information that a component manages and can update
- B. Changing the computer’s operating system
- C. Replacing all CSS
- D. Creating a domain name

7. What is React Router used for in this module?

- A. Styling buttons
- B. Connecting URL paths to page components
- C. Creating database tables
- D. Compressing images

8. What should a form submit handler commonly do to prevent a normal browser page reload?

- A. Call event.preventDefault()
- B. Delete the form
- C. Close the browser
- D. Remove React

9. Why should the original Module 5 project be preserved?

- A. It is needed as a reference and should not be overwritten
- B. React cannot use JavaScript
- C. It is a database backup
- D. It replaces the new React project

15.2 Short-answer questions

1. Explain why React components are useful when an application grows.

2. What is the difference between a component and a page?

3. What is the purpose of Vite in this module?

4. Explain the difference between props and state.

5. What does React Router do?

6. Describe how a controlled form input updates its value.

7. Why should the original HTML, CSS and JavaScript project be kept separate from the React project?

15.3 Practical task

Create a React version of your existing application. Your submission should include:

- A separate React project created with Vite.
- At least three reusable components, including a shared interface component.
- At least two application pages.
- Navigation between the pages.
- At least one form with controlled inputs and basic validation.
- A demonstration of props and state in the application.
- A short explanation of the project structure and the main files.', 15, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Key Terms', 'text', 'Key terms used in this module:

- React: A JavaScript library for building user interfaces.
- Component: A reusable part of a user interface.
- JSX: JavaScript XML; a syntax for describing interface elements in JavaScript.
- Props: Information passed from a parent component to a child component.
- State: Information managed by a component that can change over time.
- Hook: A special React function, such as useState, used to access React features.
- Vite: A development tool used to create and run modern frontend projects.
- React Router: A library used to connect URL paths with React page components.
- Controlled input: A form field whose value is managed by React state.
- Route: A rule that connects a URL path to the content displayed.', 16, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Preparation for Module 7', 'text', 'Keep the React project and the original Module 5 project. In Module 7, students will add more interactive features and application functionality to the existing web application. Do not start a new unrelated application. Bring the current project brief and a list of the React features already implemented.', 17, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Official Learning Resources', 'text', 'Use these official resources when reviewing the topics demonstrated by the instructor:

- React Quick Start: https://react.dev/learn
- React: Your First Component: https://react.dev/learn/your-first-component
- React: Build an App from Scratch with Vite: https://react.dev/learn/build-a-react-app-from-scratch
- Vite Guide: https://vite.dev/guide/
- React Router Installation: https://reactrouter.com/start/declarative/installation

Tool interfaces and installation requirements can change. Check the official documentation when a command or setup screen differs from the demonstration.', 18, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 6;
