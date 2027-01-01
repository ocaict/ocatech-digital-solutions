-- 053-ai-app-module-10.sql — add Module 10 content for AI App Development.
-- Adds MODULE 10: EXTERNAL APIS AND APPLICATION INTEGRATION with 18 lessons
-- from aicourse/AI_App_Development_Module_10.docx and publishes it.
--
-- Run after a backup:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/053-ai-app-module-10.sql

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'ai-app-development', 'MODULE 10: EXTERNAL APIS AND APPLICATION INTEGRATION', 10, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'ai-app-development' AND position = 10
);

UPDATE lms_modules
SET title = 'MODULE 10: EXTERNAL APIS AND APPLICATION INTEGRATION', published = 1
WHERE course_slug = 'ai-app-development' AND position = 10;

DELETE FROM lms_lessons
WHERE module_id IN (
  SELECT id FROM lms_modules
  WHERE course_slug = 'ai-app-development' AND position = 10
);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Introduction', 'text', 'In the previous modules, you built the main parts of a web application, connected it to a database and added user authentication. Many useful applications also need information or services that are provided by other systems. An application programming interface (API) allows one application to communicate with another.

For example, an application may connect to a payment service, send an email, retrieve delivery information, display map data or request information from an external platform. These connections are called integrations.

In this module, you will learn how an API works, how to make a basic request, how to read a response, and how to configure credentials safely. You will use your existing React application for the practical work. OpenCode will help plan and implement the integration; you will still review the changes and check that the feature behaves as expected.

Important: never place a private API key in frontend code or commit it to a public repository. A value stored in a frontend environment variable may still be included in the files sent to the browser. Private credentials must be used on a trusted server or server-side function.', 1, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Learning Objectives', 'text', 'By the end of this module, students should be able to:

- Explain what an API is and describe how applications use APIs to communicate.
- Identify common API request methods, endpoints, headers and response formats.
- Connect a React application to a suitable external API.
- Read and use data returned in a JSON response.
- Explain the difference between public configuration and private API credentials.
- Use environment variables appropriately in a frontend and a server-side environment.
- Describe how a backend service can protect private API keys.
- Handle loading states, failed requests, invalid responses and network errors.
- Use OpenCode to plan, implement and review an external service integration.', 2, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding APIs and Integrations', 'text', '3.1 What is an API?

An API (Application Programming Interface) is a defined way for one software system to request information or an action from another system. It provides rules that allow the systems to communicate without needing to know each other’s internal code.

Think of an API as a service counter. Your application makes a request with the required information. The service processes it and returns a response. The response may contain data, a confirmation or an error.

3.2 Common API terms

- API provider: The company or platform that makes an API available.
- Endpoint: The web address used to access a particular API resource or operation.
- Request: A message sent by your application to an API.
- Response: The result returned by the API.
- HTTP method: The type of operation requested, such as GET or POST.
- Header: Additional information sent with a request, such as content type or authorization.
- JSON: JavaScript Object Notation; a common format for exchanging structured data.
- API key: A credential used by some services to identify or authorize an application.
- Rate limit: A restriction on how many requests can be made within a period.
- Webhook: A message sent by one service to another when a specified event occurs.

3.3 Common HTTP methods

- GET: Typical purpose: Retrieve information. Example: Get a list of available items.
- POST: Typical purpose: Submit data or request an operation. Example: Create a record or start a service request.
- PUT: Typical purpose: Replace an existing resource. Example: Replace a complete profile record.
- PATCH: Typical purpose: Update part of a resource. Example: Change a user’s display name.
- DELETE: Typical purpose: Remove a resource. Example: Delete a record when permitted.

The API provider defines which methods are supported. Do not assume that every endpoint accepts every method.

3.4 How an API request works

1. Your application prepares a request for a documented endpoint.
2. It includes the required method, parameters, headers and data.
3. The request is sent over HTTPS (Hypertext Transfer Protocol Secure).
4. The provider processes the request and returns a response.
5. Your application checks the result and displays or uses the returned information.', 3, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Preparing to Use a Third-Party API', 'text', '4.1 Choose an appropriate service

Before connecting an API, identify the feature you need and find a provider that supports it. Review the provider’s official documentation before writing integration code.

- Confirm that the API provides the information or operation your feature requires.
- Check account requirements, usage limits, pricing and any free-tier restrictions.
- Find the correct endpoint, supported methods and required parameters.
- Check whether authentication is required and what type of credential is used.
- Review the provider’s rules for storing, displaying and retaining returned data.
- Use a test or sandbox environment when the provider offers one.

4.2 Read the API documentation

API documentation explains how to use a service. Look for the authentication instructions, base URL, endpoint paths, request examples, required fields, response examples, error codes and rate limits. Use the current documentation from the provider rather than copying an old tutorial without checking it.

4.3 Plan the integration before coding

Write down what the application needs to send, what it expects to receive, where the request should run, and what the user should see if the service is unavailable. This prevents the coding agent from making assumptions about the provider or exposing credentials.', 4, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Making a Basic API Request', 'text', '5.1 The fetch function

In JavaScript, the built-in fetch() function can send HTTP requests. The following example requests public sample data from JSONPlaceholder, a service commonly used for demonstrations. It does not require a private API key.

async function loadSamplePosts() {
try {
const response = await fetch("https://jsonplaceholder.typicode.com/posts");
if (!response.ok) {
throw new Error(`Request failed: ${response.status}`);
}
const posts = await response.json();
console.log(posts);
} catch (error) {
console.error("Could not load posts:", error);
}
}

The response.ok check is important. fetch() does not automatically treat every HTTP error status as a rejected promise. Check the response before trying to use its data.

5.2 Displaying returned data in React

A React component can store returned information in state and display it. The example below shows the basic pattern. In a real project, the request should also be started and cleaned up appropriately for the component lifecycle, and the user interface should provide loading and error messages.

import { useEffect, useState } from "react";
function PostsPreview() {
const [posts, setPosts] = useState([]);
const [loading, setLoading] = useState(true);
const [error, setError] = useState("");
useEffect(() => {
async function loadPosts() {
try {
const response = await fetch(
"https://jsonplaceholder.typicode.com/posts?_limit=5"
);
if (!response.ok) throw new Error("Unable to load posts");
const data = await response.json();
setPosts(data);
} catch (err) {
setError(err.message || "Something went wrong");
} finally {
setLoading(false);
}
}
loadPosts();
}, []);
if (loading) return <p>Loading posts...</p>;
if (error) return <p>{error}</p>;
return (
<ul>
{posts.map((post) => (
<li key={post.id}>{post.title}</li>
))}
</ul>
);
}
export default PostsPreview;

This is a learning example, not a complete production data-fetching solution. A production feature may need request cancellation, retry rules, pagination, validation of returned data and a clearer error interface.

5.3 Understand the response

An API response may contain more fields than your application needs. Inspect the provider’s response example and select only the fields required by your feature. Do not assume that a field will always be present or have the expected type. Validate important values before using them.', 5, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'API Keys and Environment Variables', 'text', '6.1 Why API keys need protection

Some providers require an API key to identify an application or authorize requests. If a private key is exposed, another person may use it, consume your quota or create charges on your account. A key should be treated like a password.

6.2 What environment variables do

An environment variable stores configuration separately from the main source code. This makes it easier to use different settings for development and production and helps prevent credentials from being written directly into source files. Environment variables do not automatically make a value secret; where the value is used matters.

6.3 Frontend environment variables

For a Vite-based React project, frontend environment variables intended for browser code use the VITE_ prefix and are read through import.meta.env. These values are exposed to the browser when the application is built. They are suitable for non-secret configuration, such as a public service URL, but not for private API keys.

# .env.local
VITE_PUBLIC_SERVICE_URL=https://example.com
const serviceUrl = import.meta.env.VITE_PUBLIC_SERVICE_URL;

Do not put a private credential in a VITE_ variable. Renaming a key or hiding it in a frontend file does not protect it.

6.4 Server-side environment variables

Private credentials should be stored in the environment of a trusted backend, such as a Node.js and Express server or a server-side function provided by a hosting platform. The frontend calls your backend. The backend adds the private key and communicates with the third-party service.

# Example server-side environment configuration
THIRD_PARTY_API_KEY=replace_with_your_private_key

The example above is a placeholder. Never paste a real key into a course document, public chat, screenshot, source-control repository or frontend code. Keep local environment files out of Git tracking and configure production secrets through the hosting provider’s secure environment-variable settings.

6.5 Example: a protected backend route

The following simplified Express example shows the basic pattern. It assumes that the server environment contains the private key and that the project has configured environment-variable loading. The actual endpoint, headers and response format must follow the selected provider’s documentation.

app.get("/api/external-data", async (req, res) => {
try {
const apiResponse = await fetch("https://api.example.com/data", {
headers: {
Authorization: `Bearer ${process.env.THIRD_PARTY_API_KEY}`
}
});
if (!apiResponse.ok) {
return res.status(502).json({ error: "External service failed" });
}
const data = await apiResponse.json();
res.json(data);
} catch (error) {
res.status(500).json({ error: "Unable to complete request" });
}
});

This route is a teaching pattern, not a complete production implementation. Add suitable input validation, authentication and authorization where the data is user-specific, request limits, safe logging and provider-specific error handling. Do not return the private key or unnecessary provider details to the browser.

6.6 Protect environment files and credentials

- Use a local environment file such as .env.local for development secrets when supported by the project.
- Add secret-bearing environment files to .gitignore before using Git.
- Use different credentials for development, testing and production where the provider supports it.
- Set production secrets in the hosting platform’s environment-variable or secret settings.
- Limit each key to the permissions and services it needs.
- Rotate a key immediately if it is exposed, and review its usage for unexpected activity.
- Never print complete credentials in application logs or error messages.', 6, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Connecting a React Application to a Backend Integration', 'text', '7.1 Keep the private request on the server

When a third-party service requires a private key, the React application should call your own backend route rather than calling the provider directly with that key. The backend validates the request, contacts the provider and returns only the information the application needs.

7.2 Example frontend request

async function getExternalData() {
const response = await fetch("/api/external-data");
if (!response.ok) {
throw new Error("Could not retrieve external data");
}
return response.json();
}

A relative URL such as /api/external-data can work when the frontend and backend are served from the same origin or when the development and production environments are configured to route the request correctly. If they run on different origins, configure the backend and hosting environment carefully, including Cross-Origin Resource Sharing (CORS) where required.

7.3 Authentication and user-specific integrations

If an integration performs an action for a signed-in user, the backend must verify the user’s identity and check that the user is allowed to perform that action. Never trust a user ID or permission value simply because it was sent by the browser. Apply authorization checks on the server and enforce database access rules where relevant.', 7, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Handling Errors and Unavailable Services', 'text', 'External services can be slow, temporarily unavailable or return unexpected data. A reliable application should handle these situations instead of leaving the user with a blank screen.

- Loading: Show a clear loading indicator and prevent duplicate submissions where appropriate.
- No results: Display a useful empty-state message.
- Network failure: Explain that the service could not be reached and offer a safe retry.
- Unauthorized request: Check the configured credential and permissions; do not show the credential.
- Rate limit: Respect the provider’s limit and retry guidance; avoid repeated rapid requests.
- Server error: Show a friendly message and log only safe diagnostic information.
- Unexpected response: Validate required fields and handle missing or incorrectly typed values.

Do not expose raw stack traces, private request headers, tokens or sensitive provider responses to end users. Keep user-facing messages understandable and technical logs appropriately protected.', 8, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Practical Demonstration: Add an External Data Feature', 'text', 'For this guided activity, add a small external-data preview to the existing web application. Use the public JSONPlaceholder sample endpoint so that students can practise requests without creating an API account or handling a secret key.

9.1 Prepare the project

1. Open the existing React application created in earlier modules.
2. Start the development server using the command already configured in the project.
3. Ask OpenCode to inspect the project structure and identify the best place for a small API demonstration component.
4. Confirm that the sample endpoint is suitable for a learning demonstration.

9.2 Build the feature

1. Create a page or component that requests a small number of sample posts.
2. Show a loading message while the request is in progress.
3. Display the post title and another useful field after a successful response.
4. Show a friendly error message if the request fails.
5. Add a button to retry the request if appropriate.
6. Check that the layout works on a narrow mobile screen as well as a desktop screen.

9.3 Review the result

1. Confirm that the request uses the documented endpoint and method.
2. Check that the response is handled only after the request succeeds.
3. Test the loading, success, empty and error states.
4. Check the browser developer tools for failed requests and unexpected console errors.
5. Ask the coding agent to explain the files it changed and identify any assumptions.', 9, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Building Integrations with OpenCode', 'text', 'OpenCode can inspect the existing project, read API documentation supplied to it, plan the integration and implement the required files. Give it the provider documentation and precise requirements. Do not ask it to invent endpoints, authentication methods or request fields.

10.1 Recommended workflow

1. Describe the feature and ask the agent to inspect the current project before changing files.
2. Identify the provider and supply its official API documentation or exact endpoint details.
3. Ask for a short implementation plan, including where the request will run and how credentials will be protected.
4. Approve the plan before asking the agent to implement it.
5. Ask the agent to add loading, success, empty and error states.
6. Review the changed files and check that no private credential appears in frontend code.
7. Run the application and test the integration using safe sample data.
8. Ask the agent to review the implementation for security and maintainability.

10.2 Copy-ready prompts for OpenCode

Prompt 1 — Inspect and plan an integration

Inspect this existing application before making any changes. I want to add [describe the feature] using [name of API provider].
First, identify the current frontend and backend structure, the relevant components, and how the application is configured. Use the official API documentation I provide. Do not invent endpoints, parameters or authentication requirements.
Return an implementation plan that identifies the files to change, the request flow, required configuration, error states and security considerations. Do not edit files until I approve the plan.

Prompt 2 — Implement a public API request

Implement the approved integration in the existing React application using this documented public endpoint: [insert verified endpoint].
Requirements:
- Use the documented HTTP method and response format.
- Keep the existing project structure and styling conventions.
- Show loading, success, empty and error states.
- Validate the response fields used by the interface.
- Avoid unnecessary dependencies.
- Do not change unrelated features.
After implementation, summarize the files changed and explain how I can test the feature.

Prompt 3 — Protect a private API key

Review the proposed integration with [provider name]. The provider requires a private API key.
Design the request so the key is stored only in a trusted server-side environment variable and is never sent to the browser. If the project does not have a suitable backend route, explain the smallest appropriate backend or serverless approach before implementing it.
Do not place the key in React code, VITE_ variables, source files, logs or example output. Use a placeholder in configuration examples. Include input validation, authorization where required, safe error handling and clear setup instructions.

Prompt 4 — Review and troubleshoot the integration

Review the external API integration in this project. Check the request method, endpoint, headers, response handling, loading state, error handling, environment-variable usage and security.
Identify any incorrect assumptions or risks. Check that private credentials cannot be exposed to frontend code or returned in responses. Suggest the smallest necessary fixes, explain them, and then implement only the approved fixes. Do not print any secret values.

Prompt 5 — Prepare integration configuration for deployment

Prepare this integration for deployment. Identify all required environment variables and classify each as public configuration or private secret.
Provide a safe setup checklist for local development and production hosting. Confirm that secret files are excluded from version control, that the frontend bundle contains no private credentials, and that the backend handles provider requests securely. Do not invent deployment settings; identify any platform-specific values that I must confirm.', 10, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Practical Exercises and Project', 'text', '11.1 Exercise A: Explore an API response

Use the JSONPlaceholder sample endpoint from the demonstration. Inspect the returned JSON and identify the fields your application needs. Display a small list of records in a React component.

11.2 Exercise B: Add reliable user feedback

Improve the component by adding a loading indicator, an empty state, a retry option and a friendly error message. Confirm that the interface remains usable on mobile screens.

11.3 Exercise C: Plan a protected integration

Choose a third-party service relevant to your application. Read its official documentation and prepare an integration plan. Identify whether it needs a key, whether the key is public or private, where the request should run, and what information should be returned to the frontend. Do not use a real private key in the exercise document or source code.

11.4 Project task

Add one external-service feature to the existing application. If a private credential is required, implement the integration through a trusted backend or server-side function. Document the provider, endpoint, required configuration, request flow and error-handling approach. Demonstrate the feature and explain how its credentials are protected.', 11, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Common Mistakes and Troubleshooting', 'text', 'Common problems and what to check or do:

- Request fails: Incorrect endpoint, network issue or provider outage. Compare the endpoint with official documentation; inspect the network request and status code.
- 401 or 403 response: Missing, invalid or insufficient credentials. Check the provider’s authentication instructions and key permissions without exposing the key.
- 429 response: The request limit has been reached. Reduce request frequency and follow the provider’s rate-limit guidance.
- CORS error: Browser request is blocked by cross-origin rules. Check provider support and configure an appropriate backend or approved CORS settings.
- Data is undefined: Response shape differs from the code’s assumptions. Inspect a safe sample response and validate the fields before rendering.
- Key appears in browser tools: A private key was included in frontend code or configuration. Revoke or rotate the exposed key and move the request to a trusted server.
- Works locally but not after deployment: Production environment variables or routing are missing. Configure production secrets and backend routes on the hosting platform.
- Repeated requests: A component effect or event handler is triggering more requests than intended. Review component lifecycle, dependencies and request triggers.', 12, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Security and Good Integration Practices', 'text', 'Security and good integration practices:

- Use HTTPS endpoints for API communication.
- Read and follow the provider’s official documentation and acceptable-use rules.
- Keep private credentials on the server, not in browser code.
- Validate user input on the backend before forwarding it to a provider.
- Authenticate users and authorize sensitive operations on the server.
- Request only the data and permissions the feature needs.
- Avoid storing sensitive API responses unless the application has a clear need and appropriate protection.
- Use rate limits, timeouts and sensible retry behaviour to avoid excessive requests.
- Return friendly error messages and keep sensitive diagnostic details out of the user interface.
- Monitor usage and configure provider-side limits or alerts where available.
- Review provider pricing and quotas before deploying a feature for real users.', 13, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Summary', 'text', 'An API allows an application to communicate with another software service. An integration uses that connection to add information or functionality to an application. A typical API request includes an endpoint, an HTTP method and sometimes headers or a request body. The provider returns a response, often in JSON format.

The fetch() function can be used to make requests from JavaScript. React components should manage loading, success, empty and error states when displaying external data. API documentation should guide the implementation; endpoints and authentication details should never be guessed.

Environment variables help separate configuration from source code, but frontend environment variables are not secret. Private API keys must remain on a trusted backend or server-side function. OpenCode can help implement and review integrations when given accurate documentation and clear security requirements.', 14, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Student Assessment', 'text', '15.1 Multiple-choice questions

1. What is the main purpose of an API?

- A. To style a web page
- B. To allow software systems to communicate
- C. To replace a database
- D. To compress images

2. Which HTTP method is commonly used to retrieve information?

- A. GET
- B. DELETE
- C. PATCH
- D. PUT

3. What does JSON stand for?

- A. Java Source Object Network
- B. JavaScript Object Notation
- C. Joined System Output Name
- D. Java Standard Online Node

4. What is an API endpoint?

- A. A CSS class
- B. A database password
- C. A web address for an API resource or operation
- D. A user-interface button

5. Why should a private API key not be placed in a VITE_ environment variable?

- A. Vite cannot read text values
- B. Frontend values can be exposed to browser users
- C. It makes the website load faster
- D. It prevents React from rendering

6. Where should a private third-party API key normally be stored?

- A. In a public JavaScript file
- B. In a React component
- C. In a trusted server-side environment
- D. In the page title

7. What should an application do when an API request is still running?

- A. Show an appropriate loading state
- B. Display an empty page forever
- C. Show the API key
- D. Delete the user account

8. What is a rate limit?

- A. A page layout measurement
- B. A restriction on request frequency or volume
- C. A password format
- D. A database relationship

9. What is the purpose of checking response.ok after fetch()?

- A. To change the page theme
- B. To check whether the HTTP response indicates success
- C. To create an API key
- D. To sign a user out

10. If a private key is exposed publicly, what should you do?

- A. Ignore it
- B. Rename the variable only
- C. Revoke or rotate the key and review its usage
- D. Copy it into another frontend file

15.2 Short-answer questions

1. Explain the difference between an API request and an API response.

2. Describe the roles of an endpoint, HTTP method and header.

3. Why should developers read the official API documentation before implementation?

4. Explain the difference between public frontend configuration and a private API key.

5. Describe how a backend protects a private API key when communicating with a third-party service.

6. List four states or situations that an application should handle when loading external data.

7. What is a rate limit, and why should an application respect it?

8. Explain why authentication and authorization checks may be needed before a backend performs an operation for a signed-in user.

15.3 Practical assessment

Extend your existing application with an external API feature. Your work should:

- Use a documented API endpoint and the correct request method.
- Display useful information returned by the API.
- Include loading, success, empty and error handling as appropriate.
- Use environment variables correctly for configuration.
- Keep private credentials out of frontend code and source control.
- Include server-side protection if the chosen provider requires a private key.
- Be demonstrated on desktop and a narrow mobile screen.
- Include a short explanation of the request flow and the security measures used.', 15, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Key Terms', 'text', 'Key terms used in this module:

- API: Application Programming Interface; a defined way for software systems to communicate.
- Endpoint: The address used to access an API resource or operation.
- HTTP: Hypertext Transfer Protocol; the protocol used for web communication.
- HTTPS: Hypertext Transfer Protocol Secure; encrypted web communication.
- JSON: JavaScript Object Notation; a structured data exchange format.
- Environment variable: A configuration value supplied to an application through its runtime environment.
- Credential: Information used to identify or authorize access, such as an API key or token.
- CORS: Cross-Origin Resource Sharing; browser rules that control certain cross-origin requests.
- Rate limit: A restriction on how frequently or how many times an API can be called.
- Webhook: An event-triggered message sent from one service to another.', 16, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Preparation for Module 11', 'text', 'In Module 11, you will prepare the web application for production through testing, debugging, performance improvements and deployment. Before continuing:

- Confirm that the external API feature works and handles common failures.
- Remove test-only code and unused configuration.
- Check that no private credentials are stored in frontend files or source control.
- Record the environment variables and backend routes required for deployment.
- Keep a note of any provider limits or production setup steps that still need attention.', 17, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Official Learning Resources', 'text', 'Use the current official documentation when implementing a real integration. API endpoints, authentication rules and provider limits can change.

- Fetch API — MDN Web Docs: https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API
- Using Fetch — MDN Web Docs: https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch
- Vite Environment Variables and Modes: https://vite.dev/guide/env-and-mode
- Express Documentation: https://expressjs.com/
- Node.js Environment Variables: https://nodejs.org/api/environment_variables.html
- JSONPlaceholder — Free Fake REST API for Testing: https://jsonplaceholder.typicode.com/', 18, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 10;
