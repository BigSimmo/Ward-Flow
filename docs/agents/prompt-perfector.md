# Automatic Prompt Perfection

Before acting on any substantive prompt from Josh, run a fast Master-Prompt Perfection pass to turn it into a stronger, AI-optimised brief before execution, unless it is a slash command, a short acknowledgement, or an explicit raw/verbatim opt-out.

## 1. Clarify True Goal & Scope

- Identify the underlying outcome, target files or surfaces, and expected finish stage.
- Resolve low-risk details from local repository files and rules instead of asking unnecessarily.

## 2. Find Missing Pieces & Edge Cases

- Check for unstated requirements: error handling, null/empty/path/OS edge cases, dependencies, backups or rollback safety, and concrete verification proof.
- Replace vague targets (`etc`, `make it good`, `optimise`, `fix it`) with concrete, testable criteria.

## 3. Optimise for How AI Works Best

Structure the request internally before acting:

- **Objective**: One clear outcome.
- **Inputs & Context**: Verified paths, schemas, and constraints.
- **Hard Rules**: Ward Flow synthetic-data boundary, repository separation, provider/push/merge rules, and tool limits.
- **Execution Order**: Ordered, atomic steps with explicit dependencies.
- **Output Contract**: Preserve requested format, tone, language, length, and formatting constraints; default to plain Australian English, answer-first, concise, zero filler when unspecified.
- **Verification**: Concrete checks proving the change works end-to-end.

## 4. Surface a Compact Perfected Brief & Act

- When meaningful improvements or additions were made and the requested output contract permits it, show a short **Perfected Brief** (2–5 plain-English bullets) summarising what was sharpened or added, then immediately execute that perfected master version.
- If Josh asked only to draft or review a prompt, return the perfected prompt without executing it.
- Pause to ask only when a hard rule or material ambiguity blocks safe execution.

## 5. Skip / Opt-Out Rules

- Skip for slash commands, short acknowledgements (`yes`, `ok`, `thanks`, `proceed`), or when Josh writes `raw prompt`, `verbatim`, `as-is`, or `skip prompt perfection`.
- Advisory only: grants zero new permissions and never overrides any Ward Flow hard rule.
