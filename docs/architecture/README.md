# Beyond Vigintillion — Architecture Documentation

This directory is the normative design baseline for the 15-sector / 92-business architecture.

**Status:** documentation only. No engine, database, player save, branch production code, or deployment has been modified by this documentation change.

## Documents

| File | Purpose |
|---|---|
| [00-sector-business-architecture-v1.1.md](./00-sector-business-architecture-v1.1.md) | Normative 15-sector target, business catalog and operating model |
| [01-business-data-contracts-v1.0.md](./01-business-data-contracts-v1.0.md) | Canonical data contracts for business archetypes, unit economics, workforce, valuation and product flows |
| [02-save-migration-v29-v30.md](./02-save-migration-v29-v30.md) | Backward-compatible migration plan and acceptance fixtures |
| [03-decision-records-v1.0.md](./03-decision-records-v1.0.md) | Final records for freight forwarding, investment banking and food processing |
| [04-v1.0-baseline.md](./04-v1.0-baseline.md) | Historical v1.0 baseline, retained for traceability |
| [05-implementation-roadmap-v1.0.md](./05-implementation-roadmap-v1.0.md) | Phased implementation plan, acceptance gates, PR grouping and production rollout |

## Normative rules

1. Existing Business IDs are stable identifiers; display names and classifications may be corrected without changing save keys.
2. Sector grouping is strategic gameplay taxonomy. It is not a replacement for KBLI or ISIC activity classification.
3. Revenue, GMV, AUM, client funds, pass-through freight, and internal transfers are distinct measures.
4. Every physical product is produced by one explicit recipe / stage. Do not count the same unit as output in multiple stages.
5. Internal transactions are eliminated in consolidated group reporting.
6. Migration must be deterministic, idempotent, atomic, and rollback-safe.
7. This baseline is not permission to implement or deploy. Implementation requires its own scoped task and test plan.

## Versioning

- v1.0: initial 15-sector architecture direction.
- v1.1: final decisions for the three ambiguous business identities and explicit data/save contracts.
- Roadmap v1.0: dependency-ordered implementation phases, test gates and release controls.
- The Word deliverable is the formatted human-readable specification; the Markdown files in this directory are the repository-native, reviewable source.
