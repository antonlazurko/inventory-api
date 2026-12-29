## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues for `antonlazurko/inventory-api`, using the `gh` CLI. See `docs/agents/issue-tracker.md`.

When the reason for an implementation is unclear, check `docs/adr/` first, then find the issue number with `git blame` or `git log` and read that issue and its parent with `gh issue view`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket workflow

After `implement`, the ticket stays open and awaits the user's review. The agent's own `code-review` does not count as that review.

Complete the ticket only when the user says the review has passed:

1. Commit all of the ticket's uncommitted changes.
2. Close it out in the tracker it lives in:
   - **Markdown file**: set its status to `done`, commit that change, then push the commits.
   - **GitHub Issues**: push the commits, then close the issue.

Write commit messages in English, in Conventional Commits format, and identify the ticket in each of its commits:

- **Markdown file**: number and name, e.g. `feat(01-register): add registration endpoint`.
- **GitHub Issues**: issue number, e.g. `feat: add registration endpoint (#12)`.

## Feature branches

Each feature (a parent issue and its sub-issues) is built on one branch, `feat/<parent-issue>-<slug>`, created from an up-to-date `master`. Never commit feature work to `master`.

- Before implementing a ticket, switch to its feature's branch, creating it if it does not exist.
- Completing a ticket pushes the feature branch and closes the ticket. It does not merge anything.
- When every sub-issue is closed, open a pull request into `master` with `Closes #<parent>` in its body.
- Merge only when the user approves and CI passes. Use a merge commit, then delete the branch.

## Architecture

Code is grouped by domain in `src/features/<domain>/`: routes, logic, tables (`<domain>.schema.ts`) and tests live together. `src/shared/` holds technical code without business logic.

- A feature imports another feature only through its `index.ts`.
- `src/shared/` depends only on itself and external packages, never on `src/features/`.
