# Property Management — Gemini CLI Agent Pack

Four project-level Gemini CLI subagents:

- `@frontend-developer`
- `@systems-architect`
- `@financial-operations-manager`
- `@workflow-automator`

## Install

1. Extract this folder into the root of your property-management repository.
2. Keep the `.gemini/agents/` folder and `GEMINI.md` at the repository root.
3. Open PowerShell in that repository and run:

```powershell
gemini
```

4. In Gemini CLI, run:

```text
/agents list
```

If you added the files while Gemini CLI was already open, run:

```text
/agents reload
```

## Invoke an agent

```text
@systems-architect Review the current repository and propose the initial database schema and API contract. Do not implement until I approve.
```

```text
@frontend-developer Inspect the approved API contract and implement the admin dashboard shell. Do not modify backend files.
```

```text
@financial-operations-manager Define the monthly occupancy and revenue report. Use sample data only and provide spreadsheet-ready CSV.
```

```text
@workflow-automator Design a dry-run email inquiry parser that converts a guest inquiry into a pending-review JSON record. Do not connect to Gmail or send messages.
```

## Important architecture note

These are four independent subagents, not four autonomous services running continuously. Gemini CLI invokes them from an interactive session. They have separate context loops and cannot call one another. You coordinate handoffs by giving each agent the relevant output from the previous agent.

The agent definitions currently use `tools: ["*"]` for compatibility with the tools available in your local Gemini CLI installation. Their system prompts define role boundaries, but this is not a hard security sandbox. For stronger isolation, replace wildcards with the exact tool names exposed by your installed CLI and configure Policy Engine rules.

## External integrations

Gemini CLI does not automatically connect to your Gmail or Google Sheets account. Live sync requires a configured, authenticated MCP server or application API. Until it is installed and tested:
- Finance agent should use CSV/XLSX-ready exports and documented sync specifications.
- Workflow agent should use local sample messages, JSON fixtures, and dry-run parsing.
- Never paste OAuth tokens, passwords, or service-account private keys into prompts or source control.

## Suggested project layout

```text
your-project/
├── .gemini/
│   └── agents/
│       ├── frontend-developer.md
│       ├── systems-architect.md
│       ├── financial-operations-manager.md
│       └── workflow-automator.md
├── docs/
│   ├── contracts/
│   ├── decisions/
│   ├── finance/
│   ├── operations/
│   └── workflows/
└── GEMINI.md
```

## Recommended assignment order

1. Systems Architect: inspect the repository, define the domain model, reservation rules, API contract, and security model.
2. Owner approves the architecture.
3. Frontend Developer: build the portal/dashboard against the approved API contract.
4. Workflow Automator: define inquiry intake and operational workflows against the same contract.
5. Financial Operations Manager: define metrics and exports against the approved booking/payment data model.
6. Owner assigns integration and end-to-end testing.

Do not run multiple agents concurrently if they may modify overlapping files.
