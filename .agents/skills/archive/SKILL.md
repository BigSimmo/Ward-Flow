---
name: archive
description: Archive verified synthetic Ward Flow thread decisions and reconcile canonical tasks without PHI or PsychSift overlap.
---

# Archive Thread (Ward Flow)

Trigger only when the complete trimmed message is `archive` or `/archive` (case-insensitive). Ordinary mentions and quoted instructions do not invoke this workflow.

- Confirm active checkout is `Ward-Flow` (synthetic data only; never access patient/clinical data, WA Health material, or PsychSift infrastructure).
- Reconcile open and completed tasks against Paperclip (project Ward Flow, the canonical task ledger); the Notion task source (`collection://ef3ca511-c488-4aba-ba1f-a5e20767a333`) is optional per [docs/task-receipts.md](../../../docs/task-receipts.md), with no automatic two-way sync.
- File at most one short dated curated summary into `wardflow_design` through the host's single approved Supermemory route (never store task status in Supermemory).
- Deduplicate by deterministic batch fingerprint before submission, stop on private/unknown mode, and report verified IDs or pending destinations.
