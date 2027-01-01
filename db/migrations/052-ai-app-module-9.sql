-- 052-ai-app-module-9.sql — add Module 9 content for AI App Development.
-- Adds MODULE 9: USER AUTHENTICATION with 20 lessons from
-- aicourse/AI_App_Development_Module_9.docx and publishes it.
--
-- Run after a backup:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/052-ai-app-module-9.sql

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'ai-app-development', 'MODULE 9: USER AUTHENTICATION', 9, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'ai-app-development' AND position = 9
);

UPDATE lms_modules
SET title = 'MODULE 9: USER AUTHENTICATION', published = 1
WHERE course_slug = 'ai-app-development' AND position = 9;

DELETE FROM lms_lessons
WHERE module_id IN (
  SELECT id FROM lms_modules
  WHERE course_slug = 'ai-app-development' AND position = 9
);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Introduction', 'text', 'In Module 8, you connected your React application to a database so that its records could be saved and retrieved. If an application is used by more than one person, it may also need to identify each person and control which information they can access.

User authentication is the process of verifying a user’s identity. It supports features such as registration, login and logout. Authentication is different from authorization: authorization determines what an identified user is allowed to view or do.

This module adds an authentication service to the existing application. Supabase Auth is the main example because the project already uses Supabase for its database. Firebase Authentication is introduced as an alternative service. The instructor will demonstrate the provider dashboard and configuration.

Do not create your own password-storage system. Use a trusted authentication service to manage credentials, sessions and verification. Also remember that hiding a page in React is not enough to protect data. Database policies and trusted backend checks must enforce access rules.', 1, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Learning Objectives', 'text', 'By the end of this module, students should be able to:

- Explain authentication and distinguish it from authorization.
- Describe the purpose of an authentication service.
- Configure an authentication provider for an existing React application.
- Create a registration form and submit new user details securely.
- Build a login and logout workflow.
- Understand user sessions and respond to authentication-state changes.
- Protect application pages from casual access by signed-out users.
- Connect an authenticated user to a profile record where required.
- Explain how database access policies restrict users to permitted records.
- Use OpenCode to implement and review authentication features without exposing credentials.', 2, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding User Authentication', 'text', '3.1 Authentication and authorization

- Authentication: Verifies the identity of the person using the application. Example: A user signs in with an email address and password.
- Authorization: Determines which actions or information that identified user may access. Example: A regular user can view their own orders but cannot manage another user’s account.

An application may successfully authenticate a person but still have incorrect authorization rules. For example, a signed-in user should not automatically be allowed to read every customer’s private information.

3.2 Why applications need user accounts

- Personalise the application for each user.
- Associate records with the person who created or owns them.
- Provide account-specific settings and profile information.
- Restrict private information to authorised users.
- Support workflows such as bookings, orders, dashboards and saved preferences.

3.3 What an authentication service does

An authentication service manages identity-related tasks. Depending on the provider and configuration, it can register users, verify credentials, confirm email addresses, manage sessions, support password recovery and provide identity information to the application.

The service handles password verification. Your application should not store plain-text passwords in its own tables or attempt to invent its own password encryption process.', 3, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Authentication Services', 'text', 'Authentication services in this course:

- Supabase Auth: Authentication service integrated with Supabase database features and Row Level Security. Course use: Main guided example, continuing the Supabase project from Module 8.
- Firebase Authentication: Google service with web and mobile SDKs for email/password and other sign-in methods. Course use: Alternative when a project uses Firebase services.

Use one authentication provider for the course project unless there is a clear reason to change. Do not build two separate authentication systems for the same application.

4.1 Common sign-in methods

- Email and password: The user registers or signs in with an email address and password.
- Email link or one-time code: The service sends a link or code that the user uses to verify or access the account.
- Social sign-in: The user signs in through an identity provider such as Google, subject to provider setup.
- Multi-factor authentication: The user must complete an additional verification step beyond the primary sign-in method.

This module focuses on a straightforward email-based workflow. Other methods can be explored later when a project requires them. Availability and setup requirements depend on the authentication provider.', 4, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Preparing Supabase Auth', 'text', '5.1 Use the existing Supabase project

Continue with the Supabase project created in Module 8. Do not create a second database project unless the instructor asks you to. Open the Supabase dashboard and locate the Authentication settings.

1. Check that the project is active and that the React application can still connect to its database.
2. Open the Authentication area in the Supabase dashboard.
3. Review the available sign-in methods and enable the email method for the class exercise.
4. Review the email confirmation settings. If confirmation is enabled, users may need to open an email link before they can sign in fully.
5. Review the allowed redirect URLs and add the local development address used by the application.
6. For a deployed application later, add the correct production URL and callback address.

The dashboard layout and configuration labels can change. Follow the current official Supabase instructions during the instructor demonstration.

5.2 Configure redirect URLs

Authentication links may return a user to the application after email confirmation or another verification step. The provider must recognise the destination URL. During local development, configure the local application address. Before deployment, configure the real production address and avoid broad redirect rules that could send users to an untrusted website.

5.3 Reuse the database client

Module 8 created a reusable Supabase client, such as src/lib/supabaseClient.js. Reuse that client for authentication. Do not create a second client with different project credentials.

import { supabase } from "./lib/supabaseClient";
// Use the shared client for both database and Auth operations.

The import path depends on the existing project structure. Ask OpenCode to inspect the actual file location before adding imports.', 5, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Building User Registration', 'text', '6.1 What registration collects

A registration form creates a new account. For a basic email-based workflow, it usually collects an email address and password, and may ask the user to confirm the password. Collect only the information the application genuinely needs.

- Use an email input with a clear label.
- Use a password input so the password is not displayed as ordinary text.
- Require the password confirmation to match the password.
- Show clear validation messages without revealing sensitive account details.
- Do not ask users to send passwords to an instructor or coding agent.

6.2 Sign up with Supabase

The Supabase JavaScript client provides a signUp method. The following example shows the core request. A complete form must also validate the values and display loading, success and error feedback.

const { data, error } = await supabase.auth.signUp({
email,
password
});
if (error) {
setMessage("Registration could not be completed.");
return;
}
setMessage(
"Check your email if confirmation is required."
);

When email confirmation is enabled, a new account may be created without an active signed-in session until the user confirms their email. The application should explain the next step instead of assuming registration means the user is already signed in.

6.3 Registration validation

- Check that the email field is not empty and has a valid email format.
- Set a suitable minimum password length in line with the provider’s current requirements and the application’s security policy.
- Check that the password confirmation matches.
- Disable the submit button while the request is processing.
- Show an understandable result after the service responds.
- Do not reveal whether a particular email address already has an account unless the provider’s guidance and security design permit it.', 6, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Building User Login', 'text', '7.1 Login form

A login form allows an existing user to access their account. It usually contains an email field and a password field. Provide a link to registration and, where configured, a password recovery option.

7.2 Sign in with Supabase

const { data, error } =
await supabase.auth.signInWithPassword({
email,
password
});
if (error) {
setMessage("Unable to sign in. Check your details and try again.");
return;
}
setMessage("Sign-in successful.");

Use the authenticated session or user information returned by the service to update the application interface. Do not store the password in React state after the request or write it to browser storage.

7.3 Handle login errors carefully

- Display a clear message when the sign-in attempt fails.
- Avoid showing raw internal errors or configuration details to ordinary users.
- Do not repeatedly submit the same request while it is still processing.
- Provide a way to return to the registration or password recovery screen.
- Never log passwords or authentication tokens to the browser console.', 7, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Managing Sessions and Authentication State', 'text', '8.1 What is a session?

A session represents a period during which the authentication service recognises a user as signed in. The service manages session credentials and their renewal according to its configuration. The application listens for changes so that the interface can respond when a user signs in, signs out or the session changes.

8.2 Listen for authentication changes

Supabase provides onAuthStateChange so the application can respond to authentication events. The following simplified React example listens for changes and removes the listener when the component is no longer active.

useEffect(() => {
const {
data: { subscription }
} = supabase.auth.onAuthStateChange(
(event, session) => {
setSession(session);
setUser(session?.user ?? null);
}
);
return () => {
subscription.unsubscribe();
};
}, []);

This example assumes that useEffect, supabase, setSession and setUser are available in the component. Follow the provider’s current guidance when combining session listeners with initial session loading.

8.3 Restore the signed-in state

When a user reloads the page, the application should check the current authentication session rather than assuming that the user is signed out. Use the provider’s supported session methods and listener to keep the interface in sync.

- Show a loading state while the initial session is being checked.
- Show the signed-in application after a valid session is established.
- Show the public login or registration screen when no session exists.
- Respond to sign-out and session-expiry events.
- Avoid briefly displaying private page content before the authentication check completes.', 8, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Building Logout', 'text', '9.1 Sign out with Supabase

const { error } = await supabase.auth.signOut();
if (error) {
setMessage("Unable to complete sign out. Please try again.");
return;
}
// The authentication-state listener should update the UI.

The application should respond to the signed-out event and return the user to an appropriate public page. Do not simply hide the account menu while leaving private content accessible.

9.2 Logout behaviour

- Provide a visible logout action in the signed-in interface.
- Clear application-specific private data from the interface when the user signs out.
- Return the user to a public page or login screen.
- Do not treat a client-side page change as proof that the session has been securely ended.

Supabase supports different sign-out scopes. The default behaviour and available options should be checked in the current documentation before changing session behaviour for a multi-device application.', 9, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'User Accounts and Profiles', 'text', '10.1 Authentication identity versus profile information

The authentication service manages the user’s identity and sign-in credentials. An application may also need profile information such as a display name, phone number or preferred settings. Keep these concepts separate.

- Authentication account: Managed by the authentication service. Contains identity and sign-in information. Used to establish who is signed in.
- Application profile: Managed in an application table when extra profile fields are needed. Contains application-specific details such as display name or preferences. Used to personalise the application experience.

10.2 Link a profile to the authenticated user

A common design is to create a profiles table with a user_id field that references the authentication user’s unique identifier. The user_id should be unique so that each account has the intended profile relationship.

- user_id: Unique identifier linked to the authentication user.
- display_name: Name shown in the application.
- phone: Optional contact number, if the application needs it.
- created_at: Date and time the profile record was created.

Do not copy passwords into the profiles table. Avoid collecting sensitive personal information unless the application genuinely needs it.

10.3 Protect profile records

If users should access only their own profile, configure Row Level Security (RLS) policies that compare the profile’s user_id with the authenticated user’s identity. In Supabase, auth.uid() returns the identifier associated with the authenticated request.

-- Illustrative policy condition for a profile row:
auth.uid() = user_id

This is a policy condition example, not a complete policy script. The instructor should demonstrate the correct policy operations and table configuration for the project. Apply appropriate rules to reading and updating records, and restrict profile creation to the intended workflow.', 10, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Access Control and Protected Pages', 'text', '11.1 Public and protected pages

- Public page: Home page, about page or login page. Expected access: Available without signing in, subject to the application’s design.
- Protected page: Account dashboard or personal records page. Expected access: Shown only when the user has a valid signed-in session.
- Restricted action: Updating a private record or managing another user’s account. Expected access: Allowed only when the relevant authorization rule permits it.

11.2 Protect routes in React

A protected route checks whether the application has a signed-in user before displaying a page. If no user is signed in, the application can redirect to the login page. While the session is being checked, show a loading state.

This frontend check improves navigation and user experience. It is not a security boundary. A person can send requests without using your React page, so the database or trusted backend must enforce the same access rules.

11.3 Apply database access rules

Use Row Level Security policies to restrict which records an authenticated user can read or change. For example, a user’s private records should be linked to that user’s identifier, and policies should permit access only when the request identity matches the record owner.

- Enable RLS on tables containing private user data.
- Create policies for each required operation: read, insert, update and delete.
- Use the authenticated user’s identity when checking record ownership.
- Do not assume that every signed-in user is an administrator.
- Test access using more than one account to confirm that one user cannot access another user’s private records.

Never use a hidden button or a React-only role check as the sole protection for administrative actions. Sensitive operations require server-side or database-enforced authorization.', 11, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Password Recovery and Account Safety', 'text', '12.1 Password recovery

Users may forget their passwords. An authentication provider can send a recovery email or link that allows the user to establish a new password. Configure the recovery redirect URL and email settings in the provider dashboard.

Do not build a feature that emails a user’s existing password. A well-designed authentication service does not reveal stored passwords.

12.2 Basic account safety practices

- Use the authentication provider’s supported password and recovery flows.
- Require email confirmation when appropriate for the application.
- Use secure production website connections (HTTPS).
- Do not store passwords in application tables, logs or browser storage.
- Do not expose secret keys or privileged server credentials in frontend code.
- Use clear, generic sign-in error messages where revealing account existence could create a security risk.
- Review provider settings for session lifetime, email templates, redirect URLs and available security features.
- Collect only the personal information needed by the application and protect it with appropriate access policies.', 12, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Building Authentication Features with OpenCode', 'text', '13.1 Recommended workflow

1. Open the React project from Module 8 and confirm that database features still work.
2. Ask OpenCode to inspect the existing Supabase client, routing and application layout.
3. Explain which pages should be public and which should require a signed-in user.
4. Ask for an authentication and access-control plan before code changes.
5. Review the plan, including registration, login, logout, session handling and database policies.
6. Implement the shared authentication state first, then add forms and protected pages.
7. Test with separate user accounts and verify that private records are isolated.
8. Ask the agent to review the implementation for credential exposure and missing authorization checks.

Freebuff may be used as an alternative coding agent. Give it the same project context and security boundaries.

13.2 Prompt: Plan authentication for the existing application

You are working in my existing React application from Modules 5–8.
The project already uses Supabase for database integration.
Task:
Inspect the current project and prepare a user authentication plan.
Requirements:
- Use Supabase Auth as the authentication provider.
- Identify the pages that should be public and protected.
- Plan registration, login, logout and session-state handling.
- Include a password recovery flow if appropriate.
- Identify whether the application needs a separate user profile table.
- Explain how profile records and private application records should be linked to the authenticated user’s ID.
- Propose Row Level Security rules for the required operations.
- Preserve existing pages and database functionality.
Security:
- Do not create a custom password storage system.
- Do not store passwords in application tables.
- Never request or expose secret keys, service-role keys, database passwords or user passwords.
- Do not rely on frontend route hiding as the only access control.
- Do not grant every signed-in user access to all private records.
Do not edit files yet. Present the design, files likely to change, security rules and implementation sequence for approval.

13.3 Prompt: Implement registration and login

Implement the approved registration and login design in my existing React application using the existing Supabase client.
Requirements:
- Create a registration form with email, password and confirmation.
- Validate the form before submitting.
- Create accounts using the Supabase Auth client.
- Create a login form for existing users.
- Handle loading, success and error states.
- Explain email confirmation when it is enabled.
- Provide a route or link between registration and login.
- Keep the current application design and database features working.
Do not store passwords in application tables, local storage or logs.
Do not expose privileged keys. Inspect the existing files first and list the changes before implementation.

13.4 Prompt: Manage session state and logout

Add shared authentication-state handling to my existing React app.
Requirements:
- Use the existing Supabase client.
- Check the current session when the application starts.
- Listen for authentication-state changes.
- Keep the signed-in user and session state consistent.
- Show a loading state while the initial session is checked.
- Add a logout action.
- Update the interface after sign-out.
- Clean up authentication subscriptions correctly.
- Avoid flashing private page content before the session check.
Do not create a second Supabase client or store passwords.
Preserve the existing application routes and database features.
Explain the files changed and how to verify the behaviour.

13.5 Prompt: Protect pages and user records

Review and implement the approved access-control design.
Requirements:
- Identify public pages and pages that require authentication.
- Redirect signed-out users away from protected pages.
- Show a loading state while authentication is being checked.
- Link private records to the authenticated user’s unique ID.
- Review Row Level Security policies for read, insert, update and delete operations.
- Ensure one ordinary user cannot read or change another user’s private records.
- Keep the existing database features working.
Important:
Frontend route protection is for user experience only.
Enforce data access in the database or trusted backend.
Do not treat a hidden button or client-side role check as security.
Do not disable RLS or create unrestricted policies.
First report the required policy and code changes for review.
Do not weaken existing security settings.

13.6 Prompt: Review authentication security

Perform a security review of the authentication implementation in my existing React application.
Check:
- Passwords are handled only by the authentication provider.
- No password, access token or secret is written to logs.
- No service-role or other privileged key is exposed in frontend code.
- Session state is checked before protected content is displayed.
- Logout updates the application correctly.
- Public and protected routes behave as intended.
- Database policies restrict users to permitted records.
- A user cannot access another user’s private records by changing a URL, record ID or browser request.
- Error messages do not expose sensitive technical information.
- Existing application and database features still work.
Do not disable security controls to make tests pass.
Report findings and recommended fixes before changing code.

When using an AI coding agent, never paste a real user’s password, session token, secret key or private personal information into the prompt.', 13, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Guided Practical Project', 'text', 'Activity: Add user authentication to the React application and database created in the previous modules. Use Supabase Auth for the guided project.

14.1 Project tasks

- Configure the email sign-in method in the existing Supabase project.
- Create a registration form with suitable validation.
- Create a login form for existing users.
- Handle email confirmation if it is enabled.
- Display the signed-in user’s account information.
- Add a logout action and respond to the signed-out state.
- Keep the session state available as the application loads.
- Protect at least one private page from signed-out access.
- Link a profile or private record to the authenticated user’s unique ID where the project requires it.
- Configure database policies so users can access only permitted records.
- Test with two separate accounts and verify that private records remain isolated.

14.2 Suggested implementation order

1. Confirm the database-backed application from Module 8 still works.
2. Review the public and private pages in the application.
3. Configure Supabase Auth and the allowed redirect URLs.
4. Build registration and login forms.
5. Add shared session handling and logout.
6. Protect the appropriate pages.
7. Review profile and record ownership rules in the database.
8. Test registration, login, logout, refresh and access using separate accounts.

Expected result: A user can register, sign in and sign out. The application can recognise the current user, show protected pages appropriately and use database policies to restrict private records. The project must not rely only on frontend checks to protect data.', 14, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Common Mistakes and Troubleshooting', 'text', 'Common problems and what to check:

- Registration does not complete: Invalid input, provider settings or a rejected request. Check form validation, the provider’s email method and the returned error.
- User registers but is not signed in: Email confirmation is enabled and has not been completed. Show the user a confirmation message and check the email/redirect configuration.
- Login fails for a valid user: Wrong credentials, unconfirmed account or provider configuration. Check the sign-in method, account status and provider response without exposing sensitive details.
- User is sent to the login page after refreshing: The application does not restore or check the current session correctly. Review initial session loading and the authentication-state listener.
- Private page briefly appears before redirect: The page renders before the authentication check completes. Use a loading state until the initial session status is known.
- Logout button changes the page but session remains active: Only the interface changed; the provider sign-out was not completed. Call the provider sign-out method and respond to the signed-out event.
- A signed-in user can see another user’s records: Database policies do not correctly restrict record ownership. Review RLS policies and test with separate user accounts.
- Profile record is not linked to the user: The profile table does not use the correct authentication user ID. Check the user_id field, relationship and profile creation workflow.
- Authentication redirect fails: The requested destination is not allowed by provider settings. Review local and production redirect URLs.
- A secret appears in browser code: A privileged credential was placed in a frontend file or environment variable. Remove it, rotate the exposed credential and move privileged operations to a trusted backend.

When troubleshooting, share only the non-sensitive error message and relevant code with OpenCode. Never share passwords, tokens, secret keys or private user records.', 15, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Summary', 'text', 'You have learned the difference between authentication and authorization and why applications use authentication services. You have explored Supabase Auth as the main provider and Firebase Authentication as an alternative.

You have followed the main steps for registration, login, session handling and logout. You have also learned how profiles can be linked to authenticated users, how React pages can be protected for navigation, and why database policies must enforce access to private records.

Your application now has the foundation for user accounts. In Module 10, you will connect external APIs and third-party services while protecting API keys and other sensitive configuration.', 16, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Student Assessment', 'text', '17.1 Multiple-choice questions

1. What is authentication?

- A. Verifying a user’s identity
- B. Changing a page layout
- C. Saving an image
- D. Publishing a website

2. What is authorization?

- A. Deciding what an identified user is allowed to access
- B. Creating a CSS file
- C. Installing React
- D. Changing a password field into a text field

3. Why should an application use an authentication service?

- A. To manage identity and sign-in securely
- B. To replace all database tables
- C. To avoid validating forms
- D. To make every page public

4. Which provider is the main guided example in this module?

- A. Supabase Auth
- B. Netlify
- C. Electron.js
- D. Capacitor

5. What should happen when email confirmation is required?

- A. The user should be told to complete the confirmation step
- B. The application should ignore the confirmation
- C. The password should be emailed to the instructor
- D. The user should be added as an administrator

6. What is a session?

- A. A period in which the authentication service recognises a signed-in user
- B. A CSS media query
- C. A database table name
- D. A file upload setting

7. Why should an application listen for authentication-state changes?

- A. To update the interface when the user signs in or out
- B. To change the database password
- C. To compress images
- D. To create a new React project

8. Is hiding a protected page in React enough to secure its data?

- A. Yes, always
- B. No, database or backend access rules must enforce permissions
- C. Yes, if the button is small
- D. No, because React cannot display pages

9. How should a private profile record normally be linked to its owner?

- A. By the authenticated user’s unique identifier
- B. By the browser window size
- C. By the user’s current page title
- D. By a random display colour

10. Where should application passwords be stored?

- A. In a trusted authentication service, not in an ordinary application table
- B. In a public JavaScript file
- C. In a page heading
- D. In a browser console log

17.2 Short-answer questions

1. Explain the difference between authentication and authorization.

2. Describe the purpose of an authentication service.

3. What is the difference between registration, login and logout?

4. Why might a newly registered user need to confirm an email address before signing in?

5. What is a session, and why should the application check it when a page is refreshed?

6. Explain why protecting a React route is not enough to secure private database records.

7. How can a profile table be linked to an authenticated user?

8. Give four practices that help protect user accounts and private information.

17.3 Practical task

Extend your existing React application with user authentication. Demonstrate the following:

- A registration form connected to the authentication provider.
- A login form for existing users.
- Suitable validation and clear feedback for authentication requests.
- Session handling when the application loads and when the user signs in or out.
- A logout action that ends the provider-managed session.
- At least one protected page.
- Database access rules that prevent one user from reading or changing another user’s private records.
- Testing with two separate user accounts.
- Confirmation that no passwords or privileged credentials are stored in frontend code or ordinary application tables.', 17, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Key Terms', 'text', 'Key terms used in this module:

- Authentication: The process of verifying a user’s identity.
- Authorization: The process of deciding what an identified user is allowed to access.
- Authentication provider: A service that manages user identity and sign-in processes.
- Registration: The process of creating a new user account.
- Login / sign in: The process of starting an authenticated user session.
- Logout / sign out: The process of ending the current signed-in session.
- Session: The period and associated state in which a service recognises a user as signed in.
- Profile: Application-specific information associated with a user account.
- Protected route: A page route that the interface makes available only to users who meet an access condition.
- Row Level Security (RLS): A database feature that controls which rows a user or request may access.
- Multi-factor authentication (MFA): A sign-in process that requires more than one verification factor.', 18, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Preparation for Module 10', 'text', 'Keep the updated React project and Supabase configuration. Confirm that registration, login, logout and protected-page behaviour work as expected. Keep the database access policies in place and do not weaken them to make later integrations easier.

Prepare a list of external services that your application may need, such as maps, email delivery, currency information or another service relevant to the project. Do not obtain or paste secret API keys into source code.

Module 10 will introduce external APIs and application integration, including API connections, third-party services, API keys, environment variables and secure integrations.', 19, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Official Learning Resources', 'text', 'Use the official documentation for current setup steps and provider behaviour. Authentication dashboard labels, supported sign-in methods and account settings may change.

- Supabase Auth Documentation — https://supabase.com/docs/guides/auth
- Supabase React Authentication Quickstart — https://supabase.com/docs/guides/auth/quickstarts/react
- Supabase JavaScript signUp — https://supabase.com/docs/reference/javascript/auth-signup
- Supabase JavaScript signOut — https://supabase.com/docs/reference/javascript/auth-signout
- Supabase Users — https://supabase.com/docs/guides/auth/users
- Supabase Row Level Security — https://supabase.com/docs/guides/database/postgres/row-level-security
- Firebase Authentication for Websites — https://firebase.google.com/docs/auth/web/start
- Firebase Email and Password Authentication — https://firebase.google.com/docs/auth/web/password-auth', 20, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 9;
