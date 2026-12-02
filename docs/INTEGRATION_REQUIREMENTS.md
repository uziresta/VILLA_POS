# Integration Requirements (not preconfigured)

## Google Sheets
Before live sync, choose and configure one:
- An MCP server exposing only the required spreadsheet operations; or
- A backend service using Google Sheets API with a dedicated service identity and least-privilege access.

Required safeguards:
- Keep credentials outside the repository.
- Limit access to the specific spreadsheet.
- Use stable booking/payment IDs for upserts and deduplication.
- Log sync timestamps and failures.
- Define conflict ownership: application database should normally be the source of truth.

## Gmail
Before email intake:
- Configure a Gmail MCP server or backend integration with the minimum required scopes.
- Prefer read-only access for the first prototype.
- Preserve message ID and received timestamp.
- Do not auto-send guest replies in the initial release.
- Route ambiguous extractions to manual review.

## Database
The Systems Architect must select the database and publish schema/API contracts before other agents implement against them.

## Deployment
No agent may deploy, run migrations against production, or enable live guest-facing automations without explicit owner approval.
