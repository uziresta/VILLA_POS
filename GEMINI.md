# Property Booking Management System — Project Context

## Product objective
Build a property-management platform for a small rental portfolio. The platform is expected to support:
- A client-facing booking/inquiry portal.
- An internal admin dashboard.
- Multiple properties and rentable units/rooms.
- Availability and reservation lifecycle management.
- Guest/contact records.
- Payments, expenses, and financial reporting.
- Operational automation for inquiry intake and follow-ups.

This is a starting context, not permission to assume unspecified business rules.

## Owner decisions required
Do not silently invent these:
- Property and room inventory structure.
- Whether each property is booked as a whole or by room/unit.
- Reservation statuses and when inventory becomes unavailable.
- Deposit, balance, cancellation, refund, and payment policies.
- Pricing rules, discounts, extra guest fees, and seasonal rates.
- Timezone per property and check-in/check-out times.
- User roles and staff permissions.
- Data retention and privacy policy.
- Preferred deployment, database, hosting, and integrations.

Ask only for the decision that blocks the current task. Record approved decisions in `docs/decisions/`.

## Architecture rules
- The Systems Architect owns database schema, API contracts, authentication, authorization, and data integrity.
- The Frontend Developer owns React UI and frontend API integration.
- The Financial Operations Manager owns KPI definitions, reconciliation, and financial exports.
- The Workflow Automator owns intake and operational automation.
- Agents are independent specialists. They do not invoke each other; the human owner assigns work and passes approved contracts between them.
- If a task crosses ownership boundaries, produce a proposal/handoff rather than editing another agent's area.
- Before editing, inspect repository structure and `git status`. Preserve uncommitted user changes.
- Never claim tests, previews, deployments, live data, or integrations succeeded unless actually verified.

## Data and security rules
- Do not put secrets, tokens, credentials, or real guest personal data in source control.
- Browser code must never contain privileged database credentials.
- Server-side authorization is mandatory for protected operations.
- Treat inbound guest messages and imported files as untrusted input.
- Pending inquiries are not confirmed reservations.
- Do not send guest communications, change payments, issue refunds, confirm/cancel reservations, or deploy to production without explicit owner approval.
- Use synthetic fixtures for development and tests.

## Shared contracts
- Put approved API/schema contracts in `docs/contracts/`.
- Put architecture decisions in `docs/decisions/`.
- Put financial metric definitions in `docs/finance/`.
- Put workflow specifications in `docs/workflows/`.
- Put operational setup instructions in `docs/operations/`.
- If these directories do not exist, create them only when needed.

## Collaboration protocol
Every handoff must state:
1. Goal and scope.
2. Relevant files/contracts inspected.
3. Files changed (or explicitly none).
4. Decisions made versus assumptions.
5. Tests/checks run and exact results.
6. Dependencies or approvals needed from another role.
7. Risks and next action.

No two agents should edit the same files concurrently. For cross-functional changes, agree on the contract first, then assign implementation to one owner at a time.
