# SHIORI repository instructions

SHIORI 栞 — Your Cinema. Your People.

## Scope and authority

Implement approved frontend milestones and project documentation directly in this workspace. Manual copy-paste is no longer the default workflow. Inspect the affected code first and preserve approved functionality. In a documentation-only task, do not change application code or apply historical correction bundles as a side effect.

- Backend source changes require explicit authorization.

- Destructive operations, commits, pushes and merges require approval. Contributor-handbook examples do not grant that approval.

- Major dependencies and architectural changes need justification and approval. Resolve routine implementation errors independently; ask only about material unresolved product or architecture choices.

- Never invent endpoints, authenticated sessions, production voting rules or completed work. Keep credentials out of source, logs and documentation; do not read secret files for routine inspection.

## Read the relevant knowledge first

| Document | Owns |
|---|---|
| [PRODUCT](docs/PRODUCT.md) | Product intent, target navigation and Arena business rules |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Verified structure, stack and implementation boundaries |
| [DESIGN-SYSTEM](docs/DESIGN-SYSTEM.md) | Approved visual identity and interaction requirements |
| [API-CONTRACTS](docs/API-CONTRACTS.md) | Existing frontend boundaries and unagreed server contracts |
| [ROADMAP](docs/ROADMAP.md) | Milestone sequence, completion provenance and prerequisites |
| [DECISIONS](docs/DECISIONS.md) | Approved choices, proposals and unresolved decisions |
| [ACCEPTANCE](docs/ACCEPTANCE.md) | Evidence, reported acceptance, checkout discrepancies and checks |
| [Documentation hub](docs/README.md) | Knowledge ownership and sustainable maintenance |
| [Repository map](docs/REPOSITORY-MAP.md) | Actual important paths, responsibilities and retained/generated classifications |
| [Setup](docs/SETUP.md) | Shared developer tooling and configuration limitations |
| [Naming](docs/NAMING.md) | Plain project names and compatibility identifiers |
| [Changelog](CHANGELOG.md) | Concise Unreleased changes; never fabricated release history |

Read this file and the relevant documents before each milestone, then inspect only the affected implementation. Latest explicit approved instructions govern scope; document a source/specification disagreement rather than silently choosing one. Do not repeat a full audit when a focused check answers the question.

## Development and verification

- Use Bun, TypeScript, React and the existing CSS/theme architecture. Treat `frontend/bun.lock` as the current Bun lockfile; the legacy npm lock is not proof of the current dependency set.

- Coordinate frontend/backend contracts before implementing functional application modules. Isolate and label any mock adapter; never let a demonstration establish a real session or authoritative result.

- Preserve approved interaction designs, accessibility and reduced-motion alternatives. Authentication uses a dark matte style; this does not authorize simplifying the member app or retained landing glass visual.

- Use approved names from [Naming](docs/NAMING.md) in user-facing labels and active product documentation. Preserve existing internal component names, filenames, CSS selectors, storage keys, Java packages, routes and API contracts unless a separately approved change requires renaming them.

- Run focused checks and fix errors within the approved milestone. For frontend code changes, run `bun run typecheck` and `bun run build` from `frontend/`, plus relevant behavioral checks. Documentation-only changes need link, coverage and source-preservation checks; do not imply a fresh app build was run.

- Browser appearance, animation, keyboard, screen-reader and device behavior require suitable runtime evidence. Source inspection or a passing build does not prove those behaviors. Record unavailable checks as UNVERIFIED.

- Update the documents that own the changed knowledge. Return a concise handover with changed files, actual checks, limitations and browser acceptance gaps. No automatic deployment or release is authorized by milestone completion.

## Evidence language

**Source-confirmed** means inspected in this checkout. **Approved specification** means agreed intent, not necessarily implemented. **Reported acceptance** means acceptance reported by the project owner, with its stated scope. **Proposed** is not approved. **Pending/UNVERIFIED** is not complete. Record date, source and verification scope in [ACCEPTANCE](docs/ACCEPTANCE.md).

## Living documentation

Every implementation milestone maintains only affected knowledge. Add important source files to the repository map; update renamed/removed paths and changed responsibilities. Update Architecture for flows/ownership, Design System for tokens/interactions, API Contracts for service boundaries, Decisions for meaningful choices, Roadmap for honest status, Acceptance for scoped evidence and Changelog for a concise Unreleased entry. Do not regenerate every document for every minor change.

Run `bun run docs:check` from the root to verify relative links/headings, important-source map coverage and owned SVG structure/safety. Run `bun run docs:test` when changing the validator. Add/update checks when a real documentation failure exposes a missing case. Keep credentials, private local paths, generated output and personal configuration out of published documentation. Do not turn a proposal into team policy or close a visual/backend gap using source inspection.

The repository handover explicitly permits read-only Git status/tracked-file/history/diff inspection. It prohibits staging, commits, pushes, pulls/fetches, branch changes, merges/rebases/resets/stashes, remote changes, PR creation and deployment. Leave existing dirty work intact for the owner; contribution examples and the PR template grant no additional authority. Future tasks follow their explicit Git scope.

## Hard milestone boundaries

Keep backend integration, frontend source completion, browser acceptance, licensing and production readiness separate. Authentication is not operational until server integration is verified. Onboarding requires its supplied and approved interactive design specification. Production Arena thresholds/ranking/tie rules and membership plans remain unresolved; see [DECISIONS](docs/DECISIONS.md).

The product and repository handover documents retain the historical MySQL context; the original academic scope file was removed earlier and is not recreated here. The owner-created integration checkout 14435fd contains restored backend source; earlier bf3dee2 documentation-only and origin/backend snapshots remain historical evidence in [the backend guide](backend/README.md). The [repository map](docs/REPOSITORY-MAP.md#backend) distinguishes current local paths from pinned branch links. Source presence does not establish frontend integration or database connectivity. Documentation never authorizes backend/database work or Git writes. [Contributing](CONTRIBUTING.md) retains team context and proposed conventions.
