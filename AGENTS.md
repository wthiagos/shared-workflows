# shared-workflows agent notes

Reusable GitHub Actions workflows (`workflow_call`) and starter templates for new `wthiagos` repositories. v0.2 stays dependency-free: no third-party actions or libraries, and no `uses:` steps inside the reusable workflows. Node workflows install the latest Node 26.x LTS from nodejs.org with a verified SHA-256 checksum; .NET workflows use the runner's SDK 10+ selected by `global.json`.

## Commands

- Test suite: `node tests/run-tests.mjs`
- Workflow syntax: covered by the test suite (`bash -n` for every `run:` block)
- Lint/typecheck: not configured; the test suite is the self-test

## Layout

- `.github/workflows/`: reusable `pr-title`, `node-ci`, `dotnet-ci`, `release-node`, `release-dotnet`, plus the repository's `self-test.yml`.
- `templates/common/`: shared `.editorconfig`, `.gitattributes`, PR template, PR-title caller, release notes config, and the base `AGENTS.md`.
- `templates/node/` and `templates/dotnet/`: stack files plus an `AGENTS.md` language supplement. The supplement is appended after the common `AGENTS.md`, never used alone.
- `tests/run-tests.mjs`: checks workflow run blocks, Node installer rules, PR-title validation, version planning, AGENTS template sections/markers, and template copy output.
- `README.md` and `templates/README.md`: usage, checklist, and limits. Keep them in sync with workflow and template changes.

## Rules

- Keep the no-dependency rule: do not add third-party actions or libraries, and do not add `uses:` steps inside reusable workflows.
- Never downgrade Node 26.x LTS or .NET SDK 10+.
- Caller templates pin `wthiagos/shared-workflows@v0.2.0`; do not bump the pin casually.
- Keep `templates/common/AGENTS.md` minimal and language-agnostic. Language-specific commands and facts belong in `templates/<language>/AGENTS.md`.
- New languages follow the existing pattern: create `templates/<language>/AGENTS.md` as a supplement and document how to copy and merge it.
- Use Conventional Commits in English; never commit directly to `main`; do not push, open PRs, or change tags without explicit approval.
