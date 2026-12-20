# Contributions

Exam Duties Allocation System, the Complex Engineering Problem for SEN-311 Software Construction, BSE-5B, Bahria University Karachi, Fall 2026. The project was built by a team of four. Each member owns one or more feature modules and builds them end to end (API, screens and tests) from their own GitHub account.

Repository: https://github.com/Amaanullah92/exam-duties-allocation

## How we worked

- Each task was done on its own branch named after its module, for example `foundation/auth`, `schema/initial`, `allocation/engine-core`, `masterdata/api`, `publishing/ci-workflow` and `staffportal/cancellations`.
- After the first commit (this file), every change reached `main` through a pull request. Pull requests #1 to #17 were merged this way.
- Branch protection on `main` requires a pull request with one approving review and, from pull request #4 on, a passing "Lint, test, build" CI check.
- The CI workflow was added in pull request #4. From then on every pull request ran it: format check, lint, typecheck, tests, build and Docker image build.
- Each pull request was reviewed and merged by a member other than its author.
- Changes to a shared file (`core/`, shared UI, the engine, or another member's module) were approved by the owner of that file before they were made.

## Muhammad Amanullah (02-131242-108)

Modules owned: foundation (monorepo, Docker, API core, authentication, layouts, shared UI), allocation (rule engine, draft roster API and screen), coordinator dashboard.

Pull requests:

- #1 Set up monorepo with workspaces, Docker and tooling.
- #3 Add authentication, core API structure, layouts and shared UI.
- #5 Add allocation engine with eligibility rules, greedy allocation, replacements and version diff.
- #7 Move the required invigilator count into the engine.
- #8 Add draft roster API with generate, vacancies, candidates and validated manual changes.
- #9 Add draft roster screen with grid, conflicts, candidates and workload.
- #17 Move shared helpers into core, fix Jest open handles, add coordinator dashboard, app icon, Docker seed service and demo-day instructions.

Refactorings: R1 (in #3), R2 (in #7), R3 and R4 (in #8), R8 (in #17, approved by Zaid Ali Khan as masterdata owner).

Reviewed and merged: #2, #4, #6, #10, #11, #12, #13, #14, #15, #16.

## Zaid Ali Khan (02-131242-123)

Modules owned: database schema (Prisma schema, migrations, base seed), master data (staff, unavailability, rooms, sessions and session rooms, API and screens), demo and performance data.

Pull requests:

- #2 Add Prisma schema, first migration and base seed.
- #6 Add master data API for staff, unavailability, rooms and sessions.
- #12 Move ConfirmButton into shared UI and add master data screens.
- #13 Add demo seed, shortage add-on and performance dataset.

Refactorings: R5 (in #12, approved by Muhammad Amanullah as shared UI owner).

Reviewed and merged: #18 (this file).

## Huzaifa Nawaid (02-131242-090)

Modules owned: CI workflow, publishing (publish, revise, versions, change log), roster views and exports (CSV, Excel, PDF, print).

Pull requests:

- #4 Add CI workflow for lint, test, build and Docker.
- #10 Add publishing API with publish, revise, versions, change log and immutability guard.
- #14 Add versions, version detail with roster views, change log screens and publish button.
- #15 Add CSV, Excel and PDF roster exports and print page.

Refactorings: none. Approved R6 and R7 as publishing owner.

Reviewed and merged: #3, #5, #7.

## Jalal Gul (02-131242-078)

Modules owned: staff portal (my duties, cancellation requests, approval and rejection, standby activation), real-time notifications (Socket.IO events and notification screens).

Pull requests:

- #11 Add real-time notifications, My duties and notifications screens.
- #16 Add cancellation requests and standby activation, with the quickRevision and in-transaction conflict check refactorings.

Refactorings: R6 and R7 (in #16; R6 approved by Huzaifa Nawaid as publishing owner, R7 approved by Muhammad Amanullah and Huzaifa Nawaid).

Reviewed and merged: #1, #8, #9, #17.

## Refactorings

| ID  | Owner              | Summary                                                                                            |
| --- | ------------------ | -------------------------------------------------------------------------------------------------- |
| R1  | Muhammad Amanullah | Split the API entry file into core modules (config, app, errors, validation, auth, Prisma client). |
| R2  | Muhammad Amanullah | Moved the required invigilator count (`requiredFor`) from master data into the engine.             |
| R3  | Muhammad Amanullah | One shared validation step for manual add and replace in the draft roster.                         |
| R4  | Muhammad Amanullah | Moved the standby-activation exception into one engine helper, `checkCandidate`.                   |
| R5  | Zaid Ali Khan      | Moved `ConfirmButton` from the draft screen into shared UI.                                        |
| R6  | Jalal Gul          | Extracted revise and publish steps into one `quickRevision` helper.                                |
| R7  | Jalal Gul          | One conflict check inside the transaction for publish and quick revision.                          |
| R8  | Muhammad Amanullah | Moved shared validation and database-error helpers from master data into core.                     |

## Shared work

- SRS, UML diagrams, report and viva preparation.
