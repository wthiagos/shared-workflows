# {{PROJECT_NAME}} agent notes

{{ONE_SENTENCE_PROJECT_SUMMARY}}

> TEMPLATE: replace every `{{PLACEHOLDER}}` before the first commit, then delete this note. Use `not applicable` when a field does not apply; do not leave placeholders in a real repository.

## Commands

- Install: `{{INSTALL_COMMAND}}`
- Lint: `{{LINT_COMMAND}}`
- Test: `{{TEST_COMMAND}}`
- Build: `{{BUILD_COMMAND}}`
- Run locally: `{{RUN_COMMAND}}`

Use the exact commands for this repository. Language templates (see below) include examples that may be used only when they match the repository.

## Git and pull requests

- Never commit directly to `main` or `master`; work on a topic branch such as `feat/<short-name>` or `fix/<short-name>`.
- Use Conventional Commits in English (`type(scope): summary`) and stage only files related to the task.
- Run the relevant tests and lint checks before committing; report anything skipped.
- Keep `.env`, credentials, generated output, dependencies, and build artifacts out of git.
- Do not push, force-push, rewrite history, or change tags without explicit approval.

## Security

- Never print, log, or commit secrets, tokens, or `.env` contents; redact values in output.
- Ask before adding dependencies or changing shared configuration.

## Repository facts

{{REPOSITORY_FACTS}}

## Architecture and constraints

{{ARCHITECTURE_AND_CONSTRAINTS}}
