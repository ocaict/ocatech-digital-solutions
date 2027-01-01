-- 050-ai-app-module-7.sql — add Module 7 content for AI App Development.
-- Adds MODULE 7: ADDING WEB APPLICATION FEATURES with 17 lessons from
-- aicourse/AI_App_Development_Module_7.docx and publishes it.
--
-- Run after a backup:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/050-ai-app-module-7.sql

INSERT INTO lms_modules (course_slug, title, position, published)
SELECT 'ai-app-development', 'MODULE 7: ADDING WEB APPLICATION FEATURES', 7, 1
WHERE NOT EXISTS (
  SELECT 1 FROM lms_modules WHERE course_slug = 'ai-app-development' AND position = 7
);

UPDATE lms_modules
SET title = 'MODULE 7: ADDING WEB APPLICATION FEATURES', published = 1
WHERE course_slug = 'ai-app-development' AND position = 7;

DELETE FROM lms_lessons
WHERE module_id IN (
  SELECT id FROM lms_modules
  WHERE course_slug = 'ai-app-development' AND position = 7
);

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Introduction', 'text', 'In Module 6, you created a React frontend with reusable components, pages, navigation and forms. A useful application needs more than screens: users must be able to search for information, update records, respond to actions and complete everyday tasks.

This module extends the same React project. You will add interactive features, improve how the application handles user input, practise selecting and previewing files, and make the interface work comfortably on different screen sizes.

The activities use temporary React state. This means changes can appear while the application is running, but they are not permanently saved after a page refresh. Permanent data storage is covered in Module 8. User accounts and authentication are covered in Module 9.

OpenCode will help plan and implement each feature. Work on one feature at a time, review the changes and confirm that existing pages still work before moving on.', 1, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Learning Objectives', 'text', 'By the end of this module, students should be able to:

- Add interactive elements such as search fields, filters, tabs, dropdowns and confirmation dialogs.
- Handle user input and form submissions in React.
- Create temporary edit and delete workflows using React state.
- Select files and images, apply basic type and size checks, and preview selected images.
- Explain the difference between selecting a file in the browser and permanently storing it.
- Connect related interface actions into a clear application workflow.
- Improve layouts for mobile, tablet and desktop screens.
- Use OpenCode to plan, build and review application features without unnecessarily changing existing functionality.', 2, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Understanding Interactive Features', 'text', '3.1 What makes an application interactive?

An interactive feature responds to an action from the user. For example, a search field can narrow a product list as the user types, while a tab can switch the information shown on a page.

- Search: Typing a product name narrows the visible product list.
- Filter: Selecting a category displays only matching records.
- Sort: Choosing a sort order arranges records by name, date or price.
- Tabs: Selecting a tab changes the content panel.
- Dropdown: Choosing an option changes a filter or setting.
- Confirmation dialog: The application asks the user to confirm before deleting a record.

3.2 Plan the interaction before building it

For every feature, identify the user action, the expected response and what should happen when there is no matching data or the action is cancelled.

- What does the user do? Enters text in the search field.
- What should the application do? Show products whose names contain the entered text.
- What if there are no matches? Display a clear “No matching products found” message.
- Can the user reverse the action? Clear the search field to show the full list again.', 3, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Improving User Input', 'text', '4.1 Handle form submissions

A form collects information from the user. In React, a controlled input uses state to keep its displayed value in sync with the application. When the user submits the form, check the values before updating the interface.

- Use clear labels so users understand what each field requires.
- Mark required fields and provide useful validation messages.
- Prevent empty or invalid values from being added.
- After a successful submission, clear the form or show a confirmation message.

For example, an inventory form might collect a product name, category, quantity and price. A simple frontend exercise can check that the name is not empty, quantity is a valid non-negative number and price is greater than zero. More complete validation rules can be introduced when the backend is developed.

4.2 Edit and delete records

Editing allows a user to change an existing record. Deleting removes a record from the current displayed list. For this module, these changes are held in React state only.

1. Give each record a stable identifier so the application knows which record is being changed.
2. When Edit is selected, load that record’s current values into an edit form.
3. Validate the changed values before updating the record in state.
4. When Delete is selected, ask for confirmation before removing the record from the displayed list.
5. Show a helpful message if the list becomes empty.

Important: because the data is not connected to a database yet, refreshing the browser may restore the original sample data or clear the changes. Do not describe this exercise as permanent data storage.

4.3 Provide clear feedback

- Show a success message after an item is added or updated.
- Explain why a form cannot be submitted when its values are invalid.
- Disable a submit button while an operation is being processed, where appropriate.
- Use confirmation for actions that remove or replace information.
- Make feedback understandable without relying on colour alone.', 4, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Working with Application Data', 'text', '5.1 Display and update data with state

React state stores information that can change while a component is being used. When state changes, React updates the relevant interface. In this module, use state for sample records and temporary user changes.

For a product list, the application may keep an array of product objects. Each object can contain an identifier, name, category, quantity and price. Search and filter controls can use this information to decide which records to display.

5.2 Search and filter example

The following is a simplified example of filtering a list by a search term. It assumes that a component already has a products array and a searchTerm state value.

const visibleProducts = products.filter((product) =>
product.name.toLowerCase().includes(searchTerm.toLowerCase())
);

The filter creates a displayed list without changing the original products array. In a real application, also consider trimming extra spaces and displaying a message when no records match.

5.3 Keep data changes predictable

- Use the record identifier when updating or removing an item.
- Create a new array when updating state instead of changing the existing array directly.
- Keep calculations such as total stock or number of records based on the current data.
- Avoid keeping multiple copies of the same information in state unless there is a clear reason.', 5, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'File Uploads', 'text', '6.1 Selecting a file

A file input allows the user to choose a file from their device. At this stage, the browser gives the application access to the selected file object; it does not automatically upload or permanently save the file.

For an image-selection exercise, use an input similar to this:

<input
type="file"
accept="image/png,image/jpeg,image/webp"
onChange={handleImageChange}
/>

The accept attribute guides the file picker, but it is not a security guarantee. Always check the selected file in your application, and validate it again on a trusted server when backend uploads are introduced.

6.2 Check file type and size

A beginner image-upload feature can allow selected image formats and set a reasonable maximum file size. The example below checks the file before accepting it. The size limit is an example for practice; choose a suitable limit for the actual application.

function handleImageChange(event) {
const file = event.target.files?.[0];
if (!file) return;
const allowedTypes = [
"image/jpeg",
"image/png",
"image/webp"
];
const maxSizeInBytes = 2 * 1024 * 1024; // 2 MB
if (!allowedTypes.includes(file.type)) {
setError("Choose a JPG, PNG or WebP image.");
return;
}
if (file.size > maxSizeInBytes) {
setError("The image must be 2 MB or smaller.");
return;
}
setError("");
setSelectedFile(file);
}

The example assumes that selectedFile and setError are managed by React state. Adapt the allowed formats and size limit to the needs of the project.

6.3 Give users upload feedback

- Show the selected file name.
- Display a message when the file format is not allowed.
- Explain the maximum permitted file size.
- Provide a way to replace or clear the selected file.
- Do not show a success message suggesting a permanent upload when the file has only been selected locally.', 6, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Images and File Previews', 'text', '7.1 Preview an image before submission

A preview lets the user check an image before continuing. The browser can create a temporary object URL for a selected image. This URL is for local preview; it is not a permanent public image address.

const [previewUrl, setPreviewUrl] = useState("");
function handleImageChange(event) {
const file = event.target.files?.[0];
if (!file) return;
// Perform file type and size checks first.
const localPreview = URL.createObjectURL(file);
setPreviewUrl(localPreview);
}

When a preview is replaced or the component is removed, revoke the old object URL with URL.revokeObjectURL to release browser resources. Ask OpenCode to implement this lifecycle safely rather than creating a new object URL on every render.

7.2 Understand the file storage boundary

- User selects a file from their device (this module); the file is sent to a server or storage service (later backend integration).
- The application checks basic type and size information (this module); the server independently validates the file and enforces access rules (later backend integration).
- The application displays a temporary local preview (this module); the file is stored persistently and an authorised URL or storage reference is saved (later backend integration).
- The user can replace or clear the selection (this module); the application manages stored files, permissions and deletion (later backend integration).

Do not place private files or sensitive information in a publicly accessible storage location. Permanent file storage, access control and database references will be addressed in later modules.', 7, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Improving Application Functionality', 'text', '8.1 Connect features into a complete workflow

A feature is more useful when it works with the rest of the application. For example, an inventory workflow can allow a user to add a product, search for it, edit its quantity and remove it after confirmation.

- Add a product: Validate the form and add the record to the current list.
- Search for a product: Narrow the displayed list using the search text.
- Edit a product: Load the selected record, validate changes and update the list.
- Delete a product: Request confirmation and remove the selected record from the current list.
- View summary: Update counts or totals based on the current list.

8.2 Calculate dashboard summaries

Dashboard cards should reflect the current application data rather than unrelated fixed numbers. For example, a product count can be calculated from the products array, while total units can be calculated by adding the quantity values.

const productCount = products.length;
const totalUnits = products.reduce(
(total, product) => total + Number(product.quantity || 0),
0
);

These are frontend calculations using the current in-memory data. They do not replace database queries or server-side calculations.

8.3 Keep the interface understandable

- Use consistent button labels such as Add, Save changes, Cancel and Delete.
- Place related actions near the record or form they affect.
- Do not make destructive actions look like ordinary navigation.
- Keep empty states and error messages visible and helpful.
- Check that keyboard users can reach and operate interactive controls.', 8, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Responsive Interface Improvements', 'text', '9.1 What is responsive design?

Responsive design allows an interface to adapt to different screen sizes and device orientations. A layout that works on a desktop monitor may become difficult to use on a phone if it has fixed widths, crowded navigation or wide tables.

9.2 Mobile-first layout checks

- Start with a narrow-screen layout, then add wider-screen adjustments.
- Allow content containers to use available width without overflowing.
- Make buttons and form controls comfortable to tap.
- Allow navigation to wrap, collapse or use a suitable mobile menu.
- Stack dashboard cards on narrow screens and arrange them in columns when space allows.
- Make wide tables scroll horizontally or present their information in a more suitable small-screen layout.
- Check image dimensions so images fit their containers without distortion.

9.3 Use CSS media queries

A media query applies CSS rules when the screen meets a condition. The following example changes a two-column layout into a single column on smaller screens.

/* Base layout for wider screens */
.dashboard-grid {
display: grid;
grid-template-columns: repeat(2, minmax(0, 1fr));
gap: 1rem;
}
/* Adjust for smaller screens */
@media (max-width: 700px) {
.dashboard-grid {
grid-template-columns: 1fr;
}
}

The breakpoint is an example, not a universal rule. Choose breakpoints based on where the actual content becomes crowded. Test the page at several widths rather than designing for only one phone model.

9.4 Accessibility basics

- Use a proper label for each form field.
- Use buttons for actions and links for navigation.
- Ensure visible focus indicators for keyboard navigation.
- Provide text labels or accessible names for icon-only controls.
- Use sufficient contrast and do not communicate status through colour alone.
- Give meaningful alternative text to informative images.', 9, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Building Features with OpenCode', 'text', '10.1 Work in small, reviewable steps

OpenCode is the primary coding agent for this course. Open the existing React project folder and ask the agent to inspect the current structure before editing. Give it the project brief and identify the feature you want to build.

1. Ask the agent to inspect the relevant pages, components and state.
2. Request a short implementation plan and the files it expects to change.
3. Approve one feature and ask the agent to implement only that feature.
4. Review the result in the browser and try normal, empty and invalid inputs.
5. Ask the agent to fix identified issues without removing working features.
6. Save a clear summary of what changed before beginning another feature.

Freebuff can be used as an alternative coding agent where appropriate. The same project context, limited task scope and review process should be provided.

10.2 Prompt: Add search and filtering

You are working in my existing React application from Module 6.
First inspect the project structure and the components that display the existing records. Do not replace the application or change its overall design without approval.
Task:
Add a search field and a category filter to the existing records page.
Requirements:
- Search the relevant text field without case sensitivity.
- Allow the user to select a category or view all categories.
- Combine the search and category filters correctly.
- Display a helpful empty-state message when there are no matches.
- Keep the original records unchanged when filtering.
- Make the controls usable on mobile and desktop screens.
Use the project’s existing coding style and state approach.
Do not add a database, backend, authentication or external API.
List the files you plan to change and wait for approval before editing.

10.3 Prompt: Add edit and delete actions

Continue working in the existing React application.
Task:
Add edit and delete actions to the current records list.
Requirements:
- Use each record’s existing unique identifier.
- Allow the user to edit the selected record using a suitable form.
- Validate required fields before saving changes.
- Update React state without directly mutating the existing array.
- Ask for confirmation before deleting a record.
- Update the visible list and any related summary values.
- Show useful success, validation and empty-state messages.
- Keep the existing layout and working features.
Important:
This module uses temporary frontend state only. Do not connect a database or claim that changes persist after a browser refresh.
Inspect the existing code, propose the files to change, and wait for approval before implementation.

10.4 Prompt: Add image selection and preview

In my existing React application, add an image-selection control to the relevant create/edit form.
Requirements:
- Allow the user to select JPG, PNG or WebP images.
- Check the selected file type and a maximum size of 2 MB.
- Display a clear validation message for an unsupported or oversized file.
- Show a local preview and the selected file name.
- Allow the user to replace or clear the selected image.
- Manage temporary object URLs safely and revoke URLs when no longer needed.
- Keep the current form fields and existing functionality working.
This is a local frontend preview exercise only. Do not upload the file to a server or storage service and do not claim it is permanently saved. Explain the files changed and any limitations.

10.5 Prompt: Update dashboard summaries

Review the existing dashboard in my React application.
Task:
Make the dashboard summary cards reflect the current in-memory application records.
Requirements:
- Identify useful summary values supported by the existing data.
- Calculate values from the current records instead of hardcoding them.
- Ensure values update when a record is added, edited or deleted.
- Handle an empty list and missing numeric values safely.
- Preserve the existing visual style and responsive layout.
- Do not add database integration or unrelated features.
Explain the calculations and list the files changed. Do not remove any working dashboard features.

10.6 Prompt: Improve responsive layouts

Review the existing React application’s pages and shared components.
Task:
Improve the layouts for phone, tablet and desktop screen sizes.
Check:
- Header and navigation behaviour.
- Forms, labels, buttons and input spacing.
- Dashboard cards and summary sections.
- Record lists and wide tables.
- Images, dialogs and dropdown controls.
Requirements:
- Prefer a mobile-first approach.
- Prevent horizontal overflow where practical.
- Keep text readable and controls easy to use.
- Preserve the existing colours, branding and overall design.
- Use CSS media queries where appropriate.
- Maintain keyboard access and visible focus indicators.
First report the layout issues and propose the files to change.
Wait for approval before making changes.

10.7 Prompt: Review without breaking existing features

Review the latest changes in my existing React application.
Check that:
- Existing pages and navigation still work.
- Search and filters behave correctly.
- Add, edit and delete actions update the displayed data correctly.
- Forms show useful validation and feedback.
- Image selection and preview handle invalid files.
- Dashboard summaries reflect current in-memory data.
- The layout remains usable on narrow and wide screens.
Identify problems and explain how to reproduce them. Do not make additional changes until I approve a specific fix. Do not introduce database, authentication, API or payment functionality.

A good prompt gives the agent project context, one clear task, requirements, boundaries and an expected result. Avoid asking it to rebuild the entire application when only one feature needs attention.', 10, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Guided Practical Project', 'text', 'Activity: Extend the React application from Module 6 with useful features. An inventory application is used as an example; adapt the features to the approved application idea and its requirements.

11.1 Suggested feature checklist

- Add a search field to find existing records.
- Add a category or status filter where relevant.
- Add an edit action with a form that loads the selected record.
- Add a delete action with a confirmation step.
- Add suitable form validation and user feedback.
- Add a file input for an image or other relevant file type.
- Display a local preview for a selected image, where appropriate.
- Update dashboard summaries based on the current records.
- Improve the layout for phone, tablet and desktop screens.
- Ask OpenCode to review the implementation and explain any limitations.

11.2 Suggested implementation sequence

1. Open the React project from Module 6 and confirm that it runs.
2. Ask OpenCode to inspect the existing pages, components and data structure.
3. Implement search and filtering, then review the result.
4. Implement edit and delete workflows, then review the result.
5. Add file selection and a local preview if the project needs it.
6. Update relevant summary cards and responsive layouts.
7. Review the complete workflow and ask the agent to report incomplete features.

Expected result: An improved React application with several working interactive features, clearer input handling, suitable file-selection behaviour where relevant, and a responsive interface. Changes are held in frontend state; database persistence is not part of this module.', 11, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Common Mistakes and Troubleshooting', 'text', 'Common problems and what to check:

- Search does not filter records: The input value is not connected to state, or the wrong field is searched. Check the input onChange handler, state value and filter condition.
- Editing changes the wrong record: The code uses an array position or incorrect identifier. Check that each record has a stable unique identifier.
- A deleted record returns after refresh: The list is only stored in React state. This is expected in this module; permanent storage is introduced in Module 8.
- Form submits empty values: Validation is missing or checks the wrong values. Review required fields, input types and the submit handler.
- Image preview does not appear: The file is not an image or the preview URL is not set. Check the selected file, validation and preview state.
- Browser memory usage increases after previews: Temporary object URLs are not revoked. Ask the agent to revoke old object URLs when replaced or no longer needed.
- File picker accepts an unwanted file: The accept attribute is treated as the only validation. Validate the file type and size in the application; later validate again on the server.
- Page overflows on a phone: Fixed widths, wide tables or inflexible elements. Inspect container widths, grid columns, images and table behaviour.
- A feature breaks an existing page: The agent changed shared components or styles unexpectedly. Review the changed files and ask for a focused correction without removing working features.

When asking OpenCode to investigate a problem, provide the exact error message, the action that caused it and the result you expected. Do not include passwords, API keys, private tokens or other secrets in prompts.', 12, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Module Summary', 'text', 'You have extended a React application with interactive features and improved user input handling. You have explored search, filtering, editing, deleting, form validation, temporary data updates and dashboard summaries.

You have also learned how a browser can select and preview a file without permanently storing it, and how responsive layouts adapt to different screen sizes. OpenCode can help implement these features when you give it clear instructions and review its changes carefully.

The application is still using frontend state for the exercises in this module. In Module 8, you will connect the application to a database so that data can be stored and retrieved persistently.', 13, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Student Assessment', 'text', '14.1 Multiple-choice questions

1. What is an interactive feature?

- A. A feature that responds to a user action
- B. A file stored in a folder
- C. A computer operating system
- D. A printed instruction

2. What is the purpose of a search field?

- A. To delete the application
- B. To help users find matching information
- C. To install React
- D. To create a database

3. Why should a delete action request confirmation?

- A. To make the page load slowly
- B. To prevent accidental removal
- C. To change the screen size
- D. To upload an image

4. What does React state provide in this module?

- A. Permanent cloud storage
- B. Temporary data that can update the interface
- C. A hosting account
- D. A payment service

5. What does the accept attribute on a file input do?

- A. Guides which file types are offered by the file picker
- B. Guarantees that a file is safe
- C. Uploads a file to a database
- D. Compresses every image

6. What is a local image preview?

- A. A permanent public image URL
- B. A temporary display of a selected file in the browser
- C. A database backup
- D. A published website

7. Why should temporary object URLs be revoked when no longer needed?

- A. To release browser resources
- B. To change the image format
- C. To create a user account
- D. To install a CSS library

8. What is responsive design?

- A. A design that adapts to different screen sizes
- B. A design that only works on desktop
- C. A method of storing passwords
- D. A database connection

9. Which approach should be used when asking OpenCode to add a feature?

- A. Ask it to replace the whole project immediately
- B. Give it project context, a focused task and clear requirements
- C. Provide passwords so it can work faster
- D. Avoid reviewing the changes

10. What happens to frontend-only record changes in this module after a page refresh?

- A. They are guaranteed to remain permanently
- B. They may be lost because no database is connected
- C. They are automatically emailed
- D. They become a mobile application

14.2 Short-answer questions

1. Explain the difference between search and filtering.

2. Why should an application use a stable identifier when editing or deleting a record?

3. What is the difference between temporary React state and permanent database storage?

4. Explain why the accept attribute alone is not enough to validate an uploaded file.

5. What is a local image preview, and why should its temporary object URL be revoked?

6. Give three changes that can make a React page easier to use on a mobile phone.

7. Why should an AI coding agent work on one feature at a time?

14.3 Practical task

Extend your existing React application with features appropriate to its purpose. Demonstrate the following:

- At least one interactive feature, such as search, filtering, tabs or a dropdown.
- A form that validates user input and provides clear feedback.
- An edit or delete workflow using temporary React state.
- A file-selection control and local preview if relevant to the application.
- A dashboard value or list that updates when the current data changes.
- A responsive layout that remains usable on a phone-sized screen.
- A short explanation of which data is temporary and which features still require backend integration.', 14, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Key Terms', 'text', 'Key terms used in this module:

- Interactive feature: An application control or behaviour that responds to user actions.
- State: Information a React component manages and can update.
- Validation: Checking whether user input meets the application’s requirements.
- Filter: A rule used to display only records that match selected conditions.
- Unique identifier: A value that distinguishes one record from other records.
- File input: A browser control that lets a user select a file from their device.
- Object URL: A temporary browser-generated URL used to access a local file, such as for a preview.
- Responsive design: An approach that adapts an interface to different screen sizes and devices.
- Media query: A CSS feature that applies styles when specified conditions are met.
- Frontend state: Data held by the running user interface; it is not automatically permanent storage.', 15, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Preparation for Module 8', 'text', 'Keep the React project and the original project files. Bring the current project brief and note which features are working, which data is temporary, and which information should be saved permanently.

In Module 8, you will connect the web application to a database. The records and file-related workflows developed in this module will help identify what information needs to be stored and retrieved.', 16, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;

INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
SELECT id, 'Official Learning Resources', 'text', 'Use these official resources to review the concepts demonstrated by the instructor:

- React: Managing State — https://react.dev/learn/managing-state
- React: Responding to Events — https://react.dev/learn/responding-to-events
- React: Updating Arrays in State — https://react.dev/learn/updating-arrays-in-state
- React: You Might Not Need an Effect — https://react.dev/learn/you-might-not-need-an-effect
- MDN: Using Files from Web Applications — https://developer.mozilla.org/en-US/docs/Web/API/File_API/Using_files_from_web_applications
- MDN: URL.createObjectURL() — https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static
- MDN: URL.revokeObjectURL() — https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static
- MDN: CSS Media Queries — https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_media_queries/Using_media_queries
- MDN: Responsive Design — https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout/Responsive_Design

Tool interfaces and documentation can change. Use the current official documentation when a command, API or setup screen differs from the class demonstration.', 17, 1
FROM lms_modules
WHERE course_slug = 'ai-app-development' AND position = 7;
