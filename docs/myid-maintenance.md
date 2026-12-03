# MyID architecture and API

| Layer | Source of truth |
| --- | --- |
| Browser UI | `public/integrated.js` selects the portal; `myid-ui.js` and `myid-components.css` provide shared controls. `dashboard.js` displays the student's workspace and `academy.js` displays the staff workspace. |
| Local academic records | D1 `academy_*` tables. Templates describe courses, classes reference templates and teachers, enrollments link students to classes, and lessons, attendance and assessments belong to specific classes or enrollments. |
| Original MyID | `app/legacy/` handles authorized sessions and parses the original portal. Imported state stays scoped to the connected account. |
| File storage | R2 stores protected academic files. Download routes authorize access against the owning account or class. Inherited materials may reference a shared object. |

## HTTP conventions

- `GET /api/academy/auth` restores the local session. `POST` signs in and `DELETE` signs out. `GET /api/academy/data` returns the role-scoped workspace. `GET /api/academy/student-state` projects records for the student dashboard.
- Local writes use the established `/api/academy/<resource>` methods. JSON is the default for structured requests and multipart is reserved for files. Server-side checks enforce session, role, origin and record scope. Successful responses preserve existing entity fields; errors expose an `error` message and an appropriate HTTP status.
- `/api/myid/connection`, `/api/myid/<resource>` and `/api/myedi/data` implement the existing legacy session, sync and personal data contracts. Keep the upstream cookie sealed on the backend. File and authentication responses never belong in shared caches.
- Keep schema migrations additive where possible. Validate the existing data and document recovery before changing the shape of records. Leave deployed migration files immutable.

## Verification

Use `npm run check` for isolated fixtures and `npm run lint` for the repository rules. Use an isolated local D1/R2 state and test accounts for browser or HTTP smoke tests. The fixture suite exercises authorization, persistence, interface flows and intercepted legacy responses. A real legacy sync requires an already authorized official session and is verified separately.
