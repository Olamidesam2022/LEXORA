# Wigbook UI/UX Designer Handoff

## 1. Purpose

This brief describes the product and interface currently present in Wigbook, and records the advisory-request behavior requested for the next design pass. Use it as the starting point for a UI/UX review and redesign; confirm any workflow changes with the product owner before treating them as implemented behavior.

Wigbook is a legal practice management workspace for Zyph Legal LP. It brings client records, matters, advisory requests, documents and approvals, deadlines, billing, and activity history into one role-based workspace. The system covers corporate and commercial work, mergers and acquisitions, technology and intellectual property, contracts, regulatory compliance, corporate secretarial services, alternative dispute resolution, and litigation.

## 2. Users and permissions

The product has three account roles:

| Role | Main purpose | Current access and notable actions |
|---|---|---|
| Legal Officer | Work on legal matters and requests | Dashboard, clients, billing navigation entry, matters, advisory, document vault, calendar, progress, records, archive, settings. Can open matters, create advisory requests, upload documents, and work with assigned matter records. Billing currently displays an access explanation rather than the billing workspace for this role. |
| Operations Manager | Coordinate legal operations | The common workspace plus Billing and Audit Trail. Can assign matters to approved Legal Officers and close matters. |
| Managing Partner | Lead the firm and control workspace access | The common workspace plus Billing, Audit Trail, and User Management. Can approve/reject signups, manage user roles/status, inspect the workspace as another user, and make final document decisions in the documented approval workflow. Can also close matters. |

New signups are provisioned as pending Legal Officers and need Managing Partner approval before accessing the workspace. The Managing Partner is the only role with User Management in the application navigation. “View as user” is a read-only workspace preview; a persistent banner identifies the preview and provides an Exit view action.

**Design implication:** permission differences should be visible through role-appropriate navigation, actions, and clear explanatory states. In particular, Billing is currently shown in the sidebar to Legal Officers even though its content is not available to them; consider either hiding it or making the restricted state intentional and informative.

## 3. Current experience map

### Public and account-access screens

1. **Landing page (`/`)**
   - Wigbook brand header, section navigation (Platform, Workflow, Capabilities), theme toggle, and Sign in.
   - Hero statement and calls to action to enter the workspace or explore capabilities.
   - Static dashboard preview showing navigation, global search, sample statistics, shortcuts, and upcoming deadlines. Sample names and metrics are illustrative, not live product data.
   - Platform capability cards, document approval steps, trust points, bottom call to action, and footer.
2. **Sign in (`/login`)**
   - Email and password inputs, password visibility toggle, sign-in loading/error feedback, a password-reset prompt that currently directs the user to contact an administrator, and a link to request access.
3. **Request access (`/signup`)**
   - Full name, email, and password. New accounts request Legal Officer access; a note explains approval is required.
4. **Awaiting approval (`/awaiting-approval`)**
   - Confirmation that a Managing Partner must validate the account, with submitted name/email where available and links to Login or Home.
5. **Not found**
   - A simple 404 state.

### Authenticated workspace shell

- Persistent left sidebar with Wigbook brand, role-filtered navigation, active item, desktop collapsed/expanded states, mobile slide-in drawer and backdrop, account identity/role, and Logout.
- Navigation sections currently include Dashboard, Clients, Billing, Matters, Advisory Workflow, Document Vault, Calendar, Progress Bar, Records, Archive, Audit Trail, User Management, and Settings. Audit Trail is restricted to Operations Managers and Managing Partners; User Management is restricted to Managing Partners.
- Sticky header with current section title and date, global search across clients/matters/documents, notification control, theme control, account/settings access, and help/onboarding access. The sidebar Calendar item can show an overdue-deadline count.
- Main content scrolls independently. A page loading state appears during section changes.
- Theme support is present in light and dark modes.
- Responsive behavior includes a mobile navigation drawer and compact layouts; design work should explicitly cover phone, tablet, and desktop.

## 4. Workspace screen inventory

### Dashboard

- Personalized time-of-day greeting.
- Quick filters/shortcuts for Firm, Matters, Documents, Calendar, and (for Managing Partners) Users.
- Four headline metrics: active matters, outstanding fees, documents on file, upcoming deadlines.
- Links/tiles to matters, documents, calendar, and Managing Partner user tools.
- Upcoming deadlines for the next seven days, with a route to Calendar.
- Recent activity and a route to Audit Trail for authorized roles.
- Retention review warning for matters at or approaching the five-year threshold.
- Managing Partner-only pending signup approvals with Approve and Reject actions.
- Empty, loading, and data/error states should remain legible and actionable.

### Clients — Client 360

- Searchable client directory and create-client flow.
- Client record combines client identity and contact information with related matters, documents, fee notes, payments, notes, tasks, deadlines, document versions, and recent activity.
- Client actions include viewing a consolidated record, editing client details, assigning a client, and deleting a client (with confirmation).
- Entry from global search opens the matching client record.
- This is a high-density screen: prioritize a clear client identity/header, summary metrics, and well-labelled related-record sections.

### Billing

- Available as a working workspace to Operations Managers and Managing Partners; Legal Officers currently receive an availability message.
- Summary metrics for outstanding balance, fee-note count, and recorded-payment count.
- Fee-note creation fields include client, matter, reference, description, amount, currency, due date, and optional associated document.
- Payment entry fields include client, matter, optional fee note, amount, currency, payment method, reference, and optional proof document.
- Fee notes and payments are shown as separate record lists; payment amounts are applied against associated fee notes to calculate outstanding balances.

### Matters

- The navigation label is “Matters”; the page heading in the app shell is also “Matters” (some internal component/type names still use “Litigation”).
- Search by matter/client-work terms or practice area; filter by practice area and, for litigation matters, procedural stage.
- Rows show matter title, practice area or litigation party/suit information, status/stage, counsel, and next hearing where present.
- New/edit matter form captures client, practice area, title, description, and optional assignment; litigation-specific fields include suit number, opposing party, court, procedural stage, hearing/filing deadlines, and initial note.
- Legal Officers, Operations Managers, and Managing Partners can create matters. Matter assignment to Legal Officers is currently exposed to Operations Managers, not Managing Partners, in the current UI logic.
- Users can view and edit permitted matters; delete/archive and close actions are role/permission dependent. Closing is available to Operations Managers and Managing Partners.
- Matter details/progress modal supports navigating to an individual matter and its progress.
- Practice areas represented: Corporate & Commercial; Mergers & Acquisitions; Technology & Intellectual Property; Commercial Transactions & Contracts; Regulatory & Compliance; Corporate Secretarial; Alternative Dispute Resolution; Litigation; Needs Review.

### Advisory Workflow

- Searchable request list with status filters and counts: All, Urgent, Pending, In Progress, Completed.
- Each request displays its reference, title, status, priority, department, requester, due-date state (including overdue/due today), and assignee.
- Request detail dialog; the current create/edit dialog includes title, requester, department, status, priority, due date, assignee, and description.
- Current statuses: Pending, In Progress, Completed, Urgent. Current priorities: Low, Medium, High, Critical.
- Current implementation detail to account for in the redesign: the same generic create/edit form is wired for all roles, and its “Assign To” field is free text. The desired role-specific flow below is a new design requirement, not a description of the current interface.

#### Requested advisory behavior and UX requirement

Interpret the requested workflow as follows; confirm terminology with the product owner if “Legal Partners” was intended to mean a different role:

1. A Legal Officer can see requests the Managing Partner has assigned to that Legal Officer.
2. A Legal Officer can send a new advisory request to the Managing Partner. This is a request *for the Managing Partner’s attention*, not an assignment to a Legal Officer; it should remain unassigned until the Managing Partner acts.
3. The Managing Partner can see incoming requests from Legal Officers and assign appropriate work to a Legal Officer.
4. Only the Managing Partner account should have the **Assign** control. Do not show an assignment control to Legal Officers. Operations Manager assignment behavior should not be added without a separate product decision.
5. Make direction and ownership explicit in the UI. Recommended views/filters are **Assigned to me** and **Sent by me** for Legal Officers, and **Needs review** plus **Assigned work** for Managing Partners. Clearly label request creator/sender, recipient or assigned owner, status, priority, and due date.
6. On submission by a Legal Officer, use a clear **Send to Managing Partner** action and show a confirmation state such as “Request sent to Managing Partner” with the new request reference. Do not imply the request was assigned to a Legal Officer.
7. On the Managing Partner’s review screen, provide an intentional assignment step: choose an approved Legal Officer, confirm assignment, and show the resulting owner/status. Preserve a visible unassigned/awaiting-review state until assignment.

Design and prototype the three paths: Legal Officer sends a request; Managing Partner reviews and assigns it; Legal Officer sees the assigned request and its status. Include empty lists, validation errors, submission/assignment success, overdue state, and role-based hidden/disabled actions.

### Document Vault

- Search by filename, matter, or uploader; filter by document type; switch between list and grid views; paginate long lists.
- Types include MoU, Court Process, Legal Opinion, Contract, and Correspondence.
- Each item carries a workflow status: Draft, Submitted, In Operations Review, Awaiting Partner Approval, or Approved.
- Upload flow links a document to a matter where applicable. Users can view details and download; deletion is permission-dependent.
- Document detail includes version/uploader/timestamps and related matter information where available. Records retain unique version filenames, integrity hashes, and activity history according to the product overview.
- The advertised review route is Legal Officer prepares/submits → Operations Manager reviews/routes → Managing Partner gives final approval. Make ownership, current step, next action, and decision history easy to scan.

### Calendar

- Month, week, and day modes with previous/next navigation.
- Current calendar events are matter next-hearing dates; an upcoming-hearings list highlights the next items and opens matter details.
- Distinguish hearings from other deadlines in design. Dashboard also surfaces upcoming matter deadlines, but the current Calendar view is principally driven by next-hearing data.
- Plan for no-hearings, no-results, and dense-calendar states, as well as clear date/time and matter identification.

### Progress Bar

- A separate workspace destination showing active matters as progress cards, with matter title, practice area or litigation suit number, current status, status bar, and a completion percentage.
- Litigation cards also display next hearing and court. **Open Progress** opens the individual matter progress modal.
- The current percentage is derived from matter status rather than a task-by-task completion calculation; do not present it as precise task completion or assume this section is equivalent to a Gantt chart.
- Matter progression is also supported by notes, tasks, priorities, assignees, and due dates in the broader matter workflow. Clarify the intended source of progress in the redesign.

### Records

- Searchable historical view centred on closed matters.
- Pulls together closed-matter information and related notes, tasks, documents, and audit activity, with summary counts and matter detail/progress access.
- Intended for finding the record of completed work, not creating new matters.

### Archive

- Searchable list of closed matters with document counts and matter metadata.
- Selecting a matter opens a detail dialog with matter facts and associated documents; users can view/download archived documents.
- Empty state explains that closed matters appear here automatically.
- Records and Archive both use closed matter data today; clarify their distinct user purposes and avoid redundant screens during redesign.

### Audit Trail

- Restricted to Operations Managers and Managing Partners; unavailable during “view as” mode.
- Summary metrics include total events, today, unique users, and resources accessed.
- Search by user/resource/details; filter by action and date range (today, week, month, all).
- Paginated event table and CSV export of the filtered audit data.
- Events include action, user, resource, resource ID, timestamp, details, and IP address when available.

### User Management

- Managing Partner-only section.
- Summary cards for administrators, staff, and total users.
- Search by name/email, filter by role, and paginate the user list.
- User row identifies role and number of assigned clients; action menu supports editing access, viewing as user, and deleting.
- Add-user flow, editing role/account approval status, and delete confirmation are present.
- Pending signup approval is also surfaced on the Managing Partner dashboard.

### Settings

- Account details: name, email, role, department, and account ID.
- Notification preferences: email notifications, push notifications, hearing reminders, and deadline alerts.
- Save/reset controls; current preferences are stored per user in local browser storage.
- Password reset email action.
- Theme toggle is available from the shared shell/header.

## 5. Reusable interactions and overlays

The app uses dialogs/drawers for creating and editing matters, creating/editing advisory requests, uploading documents, adding users, editing user access, and viewing matter/advisory/document details. Destructive or high-impact actions use confirmation dialogs. Success/error feedback uses toast notifications and inline error states. Preserve clear focus, keyboard dismissal, scroll behavior on smaller screens, and form validation/disabled/loading states when redesigning these patterns.

Other shared patterns include searchable dropdown results, filters with active states/counts, status and priority badges, table/list pagination, empty states, and responsive list/grid presentation.

## 6. Current visual language

- **Typography:** Manrope throughout the app.
- **Core palette:** deep evergreen/green primary and sidebar, warm ivory/off-white page background, white cards, muted neutral surfaces, and restrained warm gold/accent styling.
- **Semantic colors:** green for success/completed, amber for pending/warning, red for urgent/destructive, and blue for informational states.
- **Shape and density:** rounded cards and controls, compact status pills, light borders, generally restrained elevation; list-first operational screens with cards for summaries and detail.
- **Dark theme:** supported; current tokens shift the app to near-black surfaces, green accents, and light text.
- **Brand tone:** calm, orderly, trustworthy, discreet, and professional. Prefer clarity and hierarchy over decorative effects; avoid consumer-app playfulness or visual clutter.

This describes the implementation’s current visual baseline, not a fixed rebrand mandate. A designer may recommend adjustments, but should preserve contrast, readable status distinctions, and the legal-workplace tone.

## 7. Design priorities and handoff deliverables

Recommended priorities for the redesign:

1. Establish a consistent page hierarchy: page title, concise context, primary action, key filters, content, then secondary detail.
2. Reduce friction in high-frequency tasks: finding a client/matter, seeing due/overdue work, sending/assigning advisory requests, and understanding document approval ownership.
3. Make role boundaries understandable without exposing actions users cannot take.
4. Clarify the distinction between Matters, Progress, Records, and Archive.
5. Improve scanability of dense lists and data while retaining useful metadata and mobile usability.
6. Design a consistent state system: loading, empty, error, success, pending approval, overdue, restricted access, and destructive confirmation.
7. Cover responsive behavior, keyboard/focus accessibility, text zoom, and dark mode for core screens.

Suggested design deliverables:

- Updated information architecture and role-specific navigation map.
- Desktop and mobile layouts for the dashboard, client 360, matters, advisory, document vault, calendar, billing, and user management.
- Advisory workflow prototypes for both roles and all handoff states.
- Reusable component/state specifications for tables/lists, filters, badges, forms, dialogs, toasts, empty/loading/error states, and permission messaging.
- A compact visual system: typography, color tokens, spacing, surfaces, icon use, and interactive states.
- An interaction/permission matrix that product and engineering can use to validate the intended role behavior.

## 8. Product references

- Product and development overview: [README.md](./README.md)
- Fresh Supabase setup and role onboarding: [SUPABASE_SETUP.md](./SUPABASE_SETUP.md)
