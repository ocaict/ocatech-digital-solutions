-- 051-ai-app-module-8.sql — add Module 8 content for AI App Development.
-- Adds MODULE 8: DATABASE INTEGRATION with 19 lessons from
-- aicourse/AI_App_Development_Module_8.docx and publishes it.
--
-- Run after a backup:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/051-ai-app-module-8.sql

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'ai-app-development', 'MODULE 8: DATABASE INTEGRATION', 8, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'ai-app-development' AND position = 8
);

UPDATE lms_modules
SET title = 'MODULE 8: DATABASE INTEGRATION', published = 1
WHERE course_slug = 'ai-app-development' AND position = 8;

DELETE FROM lms_lessons
WHERE module_id IN (
  SELECT id FROM lms_modules
  WHERE course_slug = 'ai-app-development' AND position = 8
);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Introduction', 'text', 'In Module 7, your application used React state to display and update records. Those changes were temporary. When the browser refreshed or the application restarted, the changes could be lost.

A database provides a structured place to store information so that an application can retrieve it later. In this module, you will connect your existing React application to a database service, save records, retrieve them, update them and delete them.

The course outline introduces Supabase, Firebase, Neon, MongoDB Atlas and local databases. These options do not all work in the same way. Supabase and Firebase provide managed backend services; Neon provides hosted PostgreSQL database infrastructure; MongoDB Atlas provides a hosted document database; and a local database runs within your development environment.

For the guided database integration, Supabase is used as the main example because it provides a hosted PostgreSQL database and a JavaScript client that can be used by a React application. The other options are introduced so students can recognise when a different database approach may be suitable.

Important security rule: a browser application must never contain a database password, service-role key or other secret credential. The examples in this module use a public client key only where the service is designed for browser use, together with database access policies. More advanced privileged operations must be handled by a trusted backend.', 1, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Learning Objectives', 'text', 'By the end of this module, students should be able to:

- Explain why an application needs a database and distinguish temporary state from persistent storage.
- Recognise the database options listed in the course outline and describe their general roles.
- Create a database project and identify its connection details.
- Design a simple table with suitable fields, data types and a primary key.
- Explain basic relationships between tables.
- Connect a React application to a database service using an appropriate client.
- Create, retrieve, update and delete records from the application.
- Apply basic validation and understand the purpose of database access policies.
- Describe why backups and recovery planning are important.
- Use OpenCode to plan and implement database features while protecting credentials and existing functionality.', 2, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding Databases', 'text', '3.1 What is a database?

A database is an organised system for storing and retrieving information. An application uses it to save information such as customer details, products, bookings, orders or support requests.

Compare temporary React state with database storage:

- Held while the application is running: Temporary React state. Stored separately from the current page session: Database storage.
- Useful for interface changes and temporary values: Temporary React state. Useful for records that must remain available: Database storage.
- May be lost when the page refreshes or the app closes: Temporary React state. Can be retrieved again when the application reconnects: Database storage.
- Managed by the running frontend: Temporary React state. Managed by a database service or database engine: Database storage.

3.2 Common database terms

- Database: An organised collection of stored information.
- Table: A structure that stores related records in rows and columns.
- Row or record: One item stored in a table.
- Column or field: A named piece of information, such as product_name or price.
- Data type: Defines the kind of value a field can hold, such as text, number or date.
- Primary key: A field, or combination of fields, that uniquely identifies a record.
- Foreign key: A field that links a record to a record in another table.
- Query: A request to retrieve or change data.
- CRUD: Create, Read, Update and Delete: the four basic data operations.
- Backup: A separate copy of data that can help restore information after loss or damage.', 3, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Database Options in This Course', 'text', 'Database options in this course:

- Supabase: A backend platform built around PostgreSQL, with database, authentication and storage services. Common use: Web applications that need a relational database and integrated backend services.
- Firebase: A Google platform with services such as Cloud Firestore and Realtime Database. Common use: Applications that need a managed document or real-time data service.
- Neon: A managed serverless PostgreSQL database service. Common use: Applications using PostgreSQL, often through a backend or server-side connection.
- MongoDB Atlas: A managed cloud service for MongoDB document databases. Common use: Applications that store flexible JSON-like documents.
- Local databases: Databases that run on the developer’s computer or alongside a local application. Common use: Learning, local development, desktop applications or projects with local data requirements.

Choose a database based on the application, its data structure, security requirements, expected usage and deployment approach. A database that is convenient for a browser demo is not automatically the best choice for every production system.

4.1 Relational and document databases

A relational database organises information into tables. Tables can be connected using keys. PostgreSQL, used by Supabase and Neon, is a relational database.

A document database stores records as documents, often with nested fields. MongoDB and Cloud Firestore are examples of document-oriented approaches. The data model should fit the way the application needs to store and retrieve information.

- Relational example: A products table stores product records. A categories table stores categories. A category_id field links a product to its category.
- Document example: A product document may contain its name, price and a category value, or a nested category object.', 4, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Planning the Database Structure', 'text', '5.1 Start with the application data

Before creating tables, list the information your application needs to save. Use the forms and records already built in Module 7. Do not create fields simply because they might be useful one day.

For an inventory application, a simple products table could contain the following fields:

- id: Suggested type: UUID or generated identifier. Purpose: Unique identifier for each product.
- name: Suggested type: Text. Purpose: Product name.
- category: Suggested type: Text. Purpose: Product category for the beginner exercise.
- quantity: Suggested type: Integer. Purpose: Number of units available.
- price: Suggested type: Numeric / decimal. Purpose: Product price.
- image_url: Suggested type: Text, optional. Purpose: Reference to an image stored by an appropriate storage service.
- created_at: Suggested type: Timestamp. Purpose: Date and time the record was created.

Use the data fields that match your own project. A school application, booking system or customer management application will need a different structure.

5.2 Primary keys and relationships

A primary key uniquely identifies a record. It allows the application to update or delete the intended record without relying on its position in a displayed list.

A relationship connects information stored in different tables. For example, an order may contain a customer_id field that refers to a customer record. This avoids repeatedly storing the customer’s full details on every order.

- One-to-one: A user has one profile record.
- One-to-many: One customer can have many orders.
- Many-to-many: Many students can enrol in many courses; a linking table records each enrolment.

5.3 Plan before asking the coding agent to build

- Identify the records the application must save.
- List each field and its expected data type.
- Identify which fields are required and which may be empty.
- Choose a primary key for each table.
- Identify relationships between records.
- Decide which users or roles should be allowed to read or change the data.
- Avoid storing passwords, payment card details or other sensitive information as ordinary application fields.', 5, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Creating a Supabase Database', 'text', '6.1 Create a project

The instructor will demonstrate the current Supabase dashboard. The general setup process is:

1. Open the official Supabase website and sign in or create an account.
2. Create a new project and choose an appropriate project name and database password.
3. Store the database password securely. Do not paste it into the React source code or a public prompt.
4. Wait for the database project to finish provisioning.
5. Open the table editor and create the table structure planned for your application.
6. Locate the project’s API settings and identify the project URL and publishable client key intended for browser use.

Dashboard labels and account limits can change. Follow the current official setup screens during the instructor demonstration.

6.2 Create a simple table

For the inventory example, create a products table with fields that match the plan in Section 5. Set the id field as the primary key and use suitable types for quantity and price.

Add a small number of sample records through the table editor. Check that the values appear with the correct types before connecting the React application.

6.3 Understand Row Level Security

Row Level Security (RLS) is a database feature that controls which rows a user or application can access. In Supabase, RLS policies define which operations are permitted.

A table exposed to a client application should not be left open to unrestricted access. Enable RLS and create policies that match the intended access rules. A temporary classroom exercise may use a restricted demonstration policy, but it must not be copied into a real production application without reviewing the risks.

Do not solve access problems by disabling RLS or allowing every user to read, insert, update and delete all records. Access rules must be designed for the actual users and data.

6.4 Keep credentials safe

- Project URL: May be used by the browser client when the service design permits it.
- Publishable / anonymous client key: May be used in a browser when protected by correctly configured access policies.
- Secret or service-role key: Server-side trusted environment only. Never include it in React code, browser bundles or public repositories.
- Database password: Secure project administration or server-side configuration only. Never expose it to the browser.', 6, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Connecting React to Supabase', 'text', '7.1 Install the client library

Open the existing React project folder in Visual Studio Code (VS Code) and open its terminal. Install the Supabase JavaScript client:

npm install @supabase/supabase-js

The command uses npm (Node Package Manager) to add the client library to the project.

7.2 Configure environment variables

Create a .env.local file in the root of the React project. For a Vite-based project, browser-exposed environment variables use the VITE_ prefix.

VITE_SUPABASE_URL=your-project-url
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key

Replace the example values with the project URL and publishable key from the Supabase dashboard. Do not put a database password, secret key or service-role key in this file.

Vite exposes variables with the VITE_ prefix to the browser bundle. Treat these values as public. Add local environment files containing project-specific values to .gitignore so they are not accidentally committed, while remembering that excluding a file from version control does not make browser-exposed values secret.

7.3 Create a reusable database client

Ask the coding agent to create a small shared client file, for example src/lib/supabaseClient.js. A basic example is shown below:

import { createClient } from "@supabase/supabase-js";
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!supabaseUrl || !supabaseKey) {
throw new Error("Supabase environment variables are missing.");
}
export const supabase = createClient(
supabaseUrl,
supabaseKey
);

The client can then be imported by the parts of the application that need database access. Avoid creating a separate database client in every component.

7.4 Restart the development server

After creating or changing environment variables, stop the Vite development server and start it again so the new values are loaded:

npm run dev

If the application reports that environment variables are missing, check the file name, location, variable names and whether the development server was restarted.', 7, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Performing Database Operations', 'text', '8.1 Read records

Reading data means requesting records from a table. The following example retrieves product records:

const { data, error } = await supabase
.from("products")
.select("*");
if (error) {
throw error;
}
setProducts(data ?? []);

This example assumes that supabase and setProducts are already available in the component or data-access function. In a complete React feature, handle loading, error and empty states so users understand what is happening.

8.2 Create a record

const { data, error } = await supabase
.from("products")
.insert({
name: form.name,
category: form.category,
quantity: Number(form.quantity),
price: Number(form.price)
})
.select()
.single();
if (error) {
throw error;
}

Validate the form before sending data. The database should also enforce suitable constraints because browser-side validation can be bypassed.

8.3 Update a record

const { data, error } = await supabase
.from("products")
.update({
name: form.name,
quantity: Number(form.quantity),
price: Number(form.price)
})
.eq("id", productId)
.select()
.single();
if (error) {
throw error;
}

The filter on id is important. Without a suitable filter, an update may affect more records than intended. Use the primary key of the record being edited.

8.4 Delete a record

const { error } = await supabase
.from("products")
.delete()
.eq("id", productId);
if (error) {
throw error;
}

Ask the user to confirm before deleting. After a successful operation, update the interface or retrieve the latest records so the displayed list matches the database.

8.5 Handle loading, errors and empty results

- Loading: A clear indication that records are being retrieved or saved.
- Success: The updated information or a confirmation message.
- Error: A useful message that does not expose secrets or internal system details.
- Empty result: A message explaining that no records are available yet, with a suitable next action.

Do not show a success message before the database confirms that an operation succeeded. Handle errors returned by the client and keep technical details out of public messages.', 8, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Data Validation and Data Integrity', 'text', '9.1 Validate at more than one level

Frontend validation improves the user experience, but it is not enough to protect stored data. A user can bypass a browser form or send a request outside the application.

- React form: Guide the user and catch common mistakes early. Example: Require a product name and check that quantity is not negative.
- Database constraints: Protect the stored data regardless of which client sends it. Example: Set a field as NOT NULL or add a CHECK constraint.
- Access policies: Control who may perform an operation on particular records. Example: Allow a user to access only records permitted by the policy.

9.2 Example validation rules

- Product name must not be blank.
- Quantity must be a whole number greater than or equal to zero.
- Price must be a valid number and must not be negative.
- Required dates must contain valid date values.
- Related records must refer to an existing record where a relationship is required.

The exact rules depend on the application. Do not assume that every project needs the same fields or restrictions.

9.3 Avoid common data problems

- Use suitable data types instead of storing every value as text.
- Use unique identifiers rather than names as record identifiers.
- Avoid storing the same information in several places without a clear reason.
- Use database constraints for important rules.
- Handle failed network requests and prevent accidental duplicate submissions where appropriate.', 9, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding Data Relationships', 'text', '10.1 Example: customers and orders

A simple sales application may have a customers table and an orders table. One customer can have several orders. The orders table can contain a customer_id field that refers to the customer who placed each order.

customers table:

- id: primary key
- full_name
- email
- created_at

orders table:

- id: primary key
- customer_id: foreign key
- order_date
- total_amount

This is a one-to-many relationship: one customer can be linked to multiple orders. The foreign key helps the database maintain the connection.

10.2 Why relationships matter

- They reduce unnecessary duplication.
- They help keep related records consistent.
- They make it possible to retrieve connected information.
- They support more complex features such as customer order history.

For the first practical exercise, keep the database structure simple. Add extra tables and relationships only when the application genuinely needs them.', 10, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Database Backups and Recovery', 'text', '11.1 Why backups matter

A backup is a separate copy of stored data. It can help recover information after accidental deletion, an application error, a failed migration or another incident. A database being hosted by a provider does not remove the application’s responsibility to plan for data recovery.

11.2 Basic backup practices

- Understand what backup and restore options are included in the chosen database plan.
- Know how frequently backups are created and how long they are retained.
- Keep important exports or backups in a secure location with controlled access.
- Do not store backup files in a public website folder or public code repository.
- Test the restore process in a safe environment where practical.
- Before making major schema changes, plan how to recover if the change causes a problem.

Backup frequency, retention and point-in-time recovery depend on the provider and subscription plan. Check current official documentation and do not assume that every feature is included in every plan.', 11, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Building Database Features with OpenCode', 'text', '12.1 Recommended workflow

1. Open the existing React project from Module 7.
2. Ask OpenCode to inspect the current data model, forms and record components.
3. Describe the database choice and the records the application must store.
4. Ask for a database schema and security-policy proposal before implementation.
5. Review the proposal and confirm that it matches the project requirements.
6. Provide only the project URL and publishable browser key through the intended local configuration. Never provide secret keys or database passwords.
7. Ask the agent to implement one operation at a time: read, create, update and delete.
8. Run the application and verify that records remain available after a browser refresh.
9. Review access policies and confirm that unauthorised access is not permitted.

Use Freebuff as an alternative where appropriate. Give it the same project context and security boundaries.

12.2 Prompt: Inspect and plan database integration

You are working in my existing React application developed in the previous course modules.
First inspect the project structure, current data model, forms, record lists and existing application workflows.
Task:
Prepare a database integration plan using Supabase and PostgreSQL.
Requirements:
- Identify the data the application needs to store.
- Propose tables, fields, data types and primary keys.
- Identify any necessary table relationships and foreign keys.
- Identify required fields and suitable validation rules.
- Propose Row Level Security policies based on the intended users.
- Explain which operations the frontend needs: read, create, update and delete.
- Preserve the existing interface and working features.
Security boundaries:
- Never request or expose a database password, service-role key or other secret credential.
- Treat browser-exposed Vite environment variables as public.
- Do not recommend disabling Row Level Security or opening all records to unrestricted access.
Do not edit files yet. Present the proposed schema, access rules, files likely to change and implementation steps for approval.

12.3 Prompt: Connect the React project

Implement the approved Supabase connection plan in my existing React application.
Requirements:
- Install and use @supabase/supabase-js.
- Create one reusable client module.
- Read the project URL and publishable client key from Vite environment variables.
- Add a safe example environment file if useful, but do not insert real credentials into source code.
- Ensure local environment files containing values are excluded from version control.
- Provide a clear message if required configuration is missing.
- Keep existing pages, components and styles working.
Never use a database password, secret key or service-role key in frontend code. Do not disable Row Level Security.
Before editing, list the files to change. After implementation, explain how I should configure the local environment and verify the connection.

12.4 Prompt: Add database read and create operations

Continue with the approved database integration in my React app.
Task:
Connect the existing records page and form to the approved database table.
Requirements:
- Retrieve and display stored records.
- Add a loading state, useful error state and empty state.
- Validate form values before submission.
- Insert a new record and update the interface only after success.
- Prevent accidental duplicate submissions where appropriate.
- Keep the existing search and responsive layout working.
- Handle database errors without displaying secrets.
Use the approved table and field names. Do not create new tables, change the security policies or add unrelated features without asking first. Explain the files changed and how to verify the feature.

12.5 Prompt: Add update and delete operations

Add update and delete operations to the existing database-backed records page.
Requirements:
- Use the record’s primary key to identify the target.
- Load the selected record into the existing edit form.
- Validate changes before saving.
- Apply updates only to the selected record.
- Ask for confirmation before deletion.
- Handle loading, success and error states.
- Refresh or update the visible records after a successful operation.
- Preserve the existing search, filters and interface.
Do not use an unfiltered update or delete request. Do not weaken database access policies. Do not add authentication in this task; user authentication is covered in the next module.
Inspect the relevant code and explain the implementation.

12.6 Prompt: Review database security and data handling

Review the database integration in my existing React application.
Check:
- No database password, secret key or service-role key is exposed in frontend source code or browser bundles.
- Browser configuration uses only the intended publishable key.
- Row Level Security is enabled where required.
- Policies do not grant unrestricted access unintentionally.
- Forms validate data and database constraints protect important rules.
- Read, create, update and delete operations handle errors.
- User-facing messages do not reveal sensitive technical details.
- Existing application features still work.
Do not disable security controls to make a test pass. Report findings, their impact and recommended fixes. Do not make changes until I approve the proposed fixes.

12.7 Prompt: Review backup and recovery readiness

Review the database backup and recovery arrangements for this application.
Identify:
- The database provider and current backup options.
- What backup frequency and retention are available on the current plan, based on the provider’s current documentation.
- How an authorised administrator can create or obtain a backup.
- Where backups should be stored securely.
- A safe way to test restoration without damaging production data.
- Any limitations or recovery risks that need attention.
Do not claim a backup exists unless it has been verified. Do not export, upload or expose private data. Present a practical checklist for the project owner.

AI-generated database code must be reviewed. In particular, inspect table names, filters, access policies and credential handling before using the application with real information.', 12, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Guided Practical Project', 'text', 'Activity: Connect the React application developed in Modules 5–7 to a database. The inventory example can be used as a guide, but students should use the records and fields required by their own application.

13.1 Project tasks

- Create a database project using the instructor-approved service.
- Design a table that matches the application’s data.
- Set a primary key and suitable field types.
- Configure basic access rules appropriate to the exercise.
- Connect the React application using the approved client library.
- Retrieve and display saved records.
- Create a new record through the application form.
- Edit an existing record using its unique identifier.
- Delete a record only after confirmation.
- Check that saved changes remain available after refreshing the browser.
- Record the backup and recovery options available for the selected service.

13.2 Suggested implementation order

1. Confirm the existing application works before changing its data layer.
2. Plan the table structure and review it with the instructor.
3. Create the database table and add a few sample records.
4. Configure the client connection and environment variables.
5. Implement reading records and handle loading and error states.
6. Implement creating, updating and deleting records one operation at a time.
7. Test the application after a refresh and review the database contents.
8. Review security policies and document backup arrangements.

Expected result: The application can save and retrieve its main records through a database. The interface continues to support the useful features from Module 7. Authentication and user-specific access are not the focus of this module; they are introduced in Module 9.', 13, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Common Mistakes and Troubleshooting', 'text', 'Common problems and what to check:

- The application cannot connect: Incorrect URL or key, missing environment variables, or server not restarted. Check the environment file name, variable names, project URL and development server restart.
- The browser reports missing configuration: The variables are not available to the Vite application. Confirm the VITE_ prefix and restart the development server.
- A database request returns an access error: The table policy does not allow the requested operation. Review Row Level Security and the policy for the exact operation.
- Records do not appear: Wrong table or field names, failed query or no records exist. Check the table, query, error response and empty-state handling.
- Insert operation fails: A required field is missing or a value has the wrong type. Compare submitted values with table columns, data types and constraints.
- Update changes an unintended set of records: The update request has no correct identifier filter. Use the primary key and verify the filter before sending the request.
- Delete does not remove the intended record: The wrong identifier is used or the policy blocks deletion. Check the record ID, confirmation flow and database policy.
- Changes are not visible after saving: The interface is not refreshed or updated after success. Retrieve the latest records or update local state after the database confirms success.
- A secret key appears in browser code: A privileged key was placed in a Vite variable or frontend file. Remove the secret from frontend code, rotate the exposed key and move privileged operations to a trusted backend.
- Data disappears or cannot be recovered: No verified backup or recovery procedure exists. Check provider backup options and establish a tested recovery process.

When troubleshooting, provide OpenCode with the exact error, the operation being attempted and the relevant non-secret code. Remove keys, passwords, personal records and private data before sharing logs or screenshots.', 14, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Summary', 'text', 'You have learned why applications use databases and how persistent storage differs from temporary React state. You have reviewed the database options in the course outline and explored tables, fields, data types, primary keys and relationships.

You have also followed the main steps for creating a Supabase project, connecting a React application, and performing Create, Read, Update and Delete operations. You have considered validation, Row Level Security, credential protection, backups and recovery.

Your application can now store and retrieve its main records through a database. In Module 9, you will add user authentication so that people can register, log in and access the parts of the application permitted to them.', 15, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Student Assessment', 'text', '16.1 Multiple-choice questions

1. What is the main purpose of a database?

- A. To store and retrieve organised information
- B. To style a web page
- C. To replace the browser
- D. To design application icons

2. Which set correctly describes CRUD?

- A. Create, Read, Update and Delete
- B. Copy, Run, Upload and Download
- C. Connect, Reset, Use and Deploy
- D. Create, Remove, Undo and Debug

3. What is the purpose of a primary key?

- A. To uniquely identify a record
- B. To change a page colour
- C. To store every password
- D. To connect to Wi-Fi

4. What does a foreign key help establish?

- A. A relationship between records in tables
- B. A responsive layout
- C. A browser theme
- D. A file preview

5. Which database service is used as the main guided example in this module?

- A. Supabase
- B. Electron.js
- C. Capacitor
- D. Netlify

6. What does Row Level Security help control?

- A. Which rows users or applications may access
- B. The width of a table on a phone
- C. The colour of database fields
- D. The speed of the browser animation

7. Which value must never be placed in frontend React code?

- A. A service-role secret key
- B. A public page title
- C. A visible button label
- D. A CSS class name

8. Why is frontend validation not enough on its own?

- A. Browser checks can be bypassed
- B. It makes the page responsive
- C. It automatically creates backups
- D. It replaces database constraints

9. What should an update request use to identify the intended record?

- A. The record’s primary key
- B. The browser window width
- C. The page heading
- D. The current date only

10. Why are database backups important?

- A. They can help recover data after loss or damage
- B. They make forms more colourful
- C. They remove the need for access policies
- D. They guarantee an application has no errors

16.2 Short-answer questions

1. Explain the difference between temporary React state and persistent database storage.

2. What is the difference between a primary key and a foreign key?

3. Describe one difference between a relational database and a document database.

4. Why should Row Level Security be considered when a React application connects directly to a database service?

5. Explain why a publishable client key and a service-role key must be treated differently.

6. Why should important data rules be checked in the database as well as in the frontend?

7. Describe a one-to-many relationship using an example.

8. List three practices that can help protect database information and support recovery.

16.3 Practical task

Use your existing React application to complete a basic database integration. Demonstrate the following:

- A database table designed for the application’s main records.
- A primary key and suitable data types.
- A working database connection using environment configuration.
- A page that retrieves and displays stored records.
- A form that creates a new record.
- An edit operation and a confirmed delete operation.
- Useful loading, error and empty states.
- Evidence that saved data remains available after refreshing the browser.
- A brief explanation of the database access rules and backup options.
- Confirmation that no privileged secret is exposed in the frontend.', 16, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Key Terms', 'text', 'Key terms used in this module:

- Database: An organised system for storing and retrieving information.
- Table: A structure containing related records in rows and columns.
- Primary key: A field that uniquely identifies a record.
- Foreign key: A field that links a record to another table.
- Relational database: A database that organises information into related tables.
- Document database: A database that stores information as documents.
- CRUD: Create, Read, Update and Delete.
- Row Level Security (RLS): A database feature that controls access to individual rows.
- Environment variable: A configuration value supplied to an application through its environment.
- Publishable key: A client key intended for use in browser applications when access policies are correctly configured.
- Service-role key: A privileged secret key that must remain in a trusted server-side environment.
- Backup: A separate copy of data used to support recovery.', 17, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Preparation for Module 9', 'text', 'Keep your updated React project and database project. Make sure you can explain how the application connects to the database, which records it stores, and which operations it supports.

Prepare a short note describing who should be able to use the application and whether different users should see or manage different records. Do not create your own password system or store passwords in the application database.

Module 9 will introduce user registration, login and logout, authentication services, user accounts and access control. The database and application built in this module will provide the foundation for those features.', 18, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Official Learning Resources', 'text', 'Use the official documentation alongside the instructor’s demonstrations. Dashboard labels, available features and pricing limits may change.

- Supabase Documentation — https://supabase.com/docs
- Supabase JavaScript Client — https://supabase.com/docs/reference/javascript/introduction
- Supabase Row Level Security — https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase Database Backups — https://supabase.com/docs/guides/platform/backups
- Firebase Documentation — https://firebase.google.com/docs
- Neon Documentation — https://neon.com/docs
- MongoDB Atlas Documentation — https://www.mongodb.com/docs/atlas/
- Vite Environment Variables and Modes — https://vite.dev/guide/env-and-mode
- PostgreSQL Documentation — https://www.postgresql.org/docs/', 19, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 8;
