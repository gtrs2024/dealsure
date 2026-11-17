# DEALSURE production application plan

## Goal
Deploy the existing React dashboard and campaign workflows behind the secure Neon-backed account session, replacing the public account-only shell.

## Design
- **Design movement:** restrained editorial SaaS dashboard with monochrome surfaces and high-signal status colors.
- **Core principles:** clarity over decoration, role-specific focus, visible workflow state, and trustworthy auditability.
- **Color philosophy:** black and white establish seriousness and control; green, blue, yellow, orange, and red are reserved for state meaning.
- **Layout paradigm:** persistent role sidebar with a spacious task canvas and stacked workflow cards.
- **Signature elements:** compact DEALSURE wordmark, rounded card surfaces, and status badges/activity timeline.
- **Interaction philosophy:** every campaign action should produce an explicit state change and activity entry.
- **Animation:** restrained loading states and short state-transition feedback only; no decorative motion.
- **Typography:** system sans for a practical product feel, with tight bold display headings and quiet metadata.
- **Brand essence:** a structured collaboration ledger for brands and creators; clear, protected, accountable.
- **Voice:** direct and operational. Example: “Review the deliverables before accepting.” / “Funds stay secured until approval.”

## Implementation
1. Use the existing Vite/React routes and dashboard components as the public app.
2. Make AuthContext restore the secure HTTP-only session from `/api/me` and make Sidebar logout call `/api/logout`.
3. Persist campaigns, proposals, submissions, profiles, and settings in Neon PostgreSQL.
4. Add authenticated Vercel Functions for campaigns, campaign lookup, profiles, settings, password update, and account deletion.
5. Enforce role and ownership checks in API handlers and record activity server-side.
6. Build the React app, deploy the built assets plus API functions to the existing public Vercel project, and verify routes/API health.

## Structure
- `src/`: existing React UI, contexts, dashboards, workflow cards, profiles, and settings.
- `api/`: Vercel serverless API routes and shared Neon/session helpers.
- `public/manus-routes.json`: declared page routes for the deployed site.
- `plan.md` and `TODO.md`: approved scope and outcome criteria.
