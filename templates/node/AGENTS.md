<!-- Language supplement for Node.js repositories. Append this file to the AGENTS.md copied from templates/common; do not use it as the only AGENTS.md. -->

## Node.js

> TEMPLATE: replace every `{{NODE_...}}` placeholder before the first commit, then delete this note. Use `not applicable` when a field does not apply.

- Runtime: Node.js 26.x LTS; the shared workflows reject older majors. Use the latest 26.x LTS locally.
- Package manager and lockfile: {{NODE_PACKAGE_MANAGER}} (example: `npm` with `package-lock.json` committed).
- Repository-specific Node rules: {{NODE_REPOSITORY_RULES}}

### Command examples

Use these only when they match the repository, and put the final exact commands in the Commands section of `AGENTS.md`:

- Install: `npm ci` (requires a committed `package-lock.json`)
- Lint: `npm run lint` (only if the repository defines that script)
- Test: `npm test`
- Build: `npm run build`
