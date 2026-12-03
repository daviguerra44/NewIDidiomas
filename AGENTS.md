# MyID

- Preserve the public site, academic records, access boundaries and existing integrations. Make changes in the layer that owns the behavior. Keep legacy MyID and local Academy sessions isolated.
- Use `public/myid-ui.js` and `public/myid-components.css` for shared interface primitives, search, lists, forms, focus, color and motion. Role-specific screens supply permissions, data and contextual actions. Keep hit targets stable during animation, honor reduced motion and test keyboard and mobile layouts.
- Keep one primary action per context. Reuse existing entity IDs and contextual links. A course template describes the curriculum. A class schedules the curriculum for a roster and teacher. An enrollment links a student to a class.
- Use the Academy policy, validation and services for backend rules. Check role and resource ownership on the server for every write and protected read. Validate input, use parameterized SQL and return stable HTTP errors. Never log credentials, session cookies or academic records.
- Keep existing routes and response fields compatible. Add database changes through ordered Drizzle migrations. Use atomic writes when rows must change together. Preserve data and applied migrations.
- Use the Code Review Graph for relationships and `rg` for exact references. Verify static, dynamic and external consumers before removing artifacts. Keep edits scoped and preserve local changes.
- Run `npm run check` for type checking and the local regression suite. Run `npm run lint` and `npm run build` for cross-cutting changes. Cover real regressions with targeted tests. Describe fixture evidence and live verification separately.
- Read the [architecture and API notes](docs/myid-maintenance.md) when crossing role, data or integration boundaries.
- For work delegated across MyID roles, use the [inspection and triage workflow](docs/myid-inspection.md). The primary Codex owns triage and integration. Give the read-only inspector the complete product journey and each implementer only the evidence and contract relevant to their fix.
