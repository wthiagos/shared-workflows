# shared-workflows templates

Copy `common` plus either `node` or `dotnet` into a new repository root:

- PowerShell:
  - `Get-ChildItem -Force templates\common | Copy-Item -Destination <repo> -Recurse -Force`
  - `Get-ChildItem -Force templates\node | Copy-Item -Destination <repo> -Recurse -Force`
  - `Get-Content templates\common\AGENTS.md, templates\node\AGENTS.md | Set-Content <repo>\AGENTS.md`
- Bash:
  - `cp -R templates/common/. <repo>/`
  - `cp -R templates/node/. <repo>/`
  - `{ cat templates/common/AGENTS.md; echo; cat templates/node/AGENTS.md; } > <repo>/AGENTS.md`

For `.NET`, use `dotnet` in place of `node`. Each language directory has an `AGENTS.md` supplement that must be appended to the common `AGENTS.md`, never used alone. Replace every `{{PLACEHOLDER}}` in the merged file before the first commit and remove the template notes.

The workflow callers pin `wthiagos/shared-workflows` at `v0.2.0`. Adjust `initial-version` in `.github/workflows/release.yml` if the first release should be `1.0.0` or another `X.Y.Z`.

To add another language, create `templates/<language>/AGENTS.md` as a supplement following the same pattern; Python can be added when its workflows exist. Keep language-specific commands and facts out of `templates/common/AGENTS.md`.

Node workflows install the latest Node 26.x LTS from nodejs.org and reject older majors. .NET workflows require SDK 10+ (from the runner; `global.json` selects the project SDK).

After copying, complete the new repo checklist in the main [README](../README.md), especially:

- enable **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests**
- set the repo to squash-merge only, with the PR title as the default squash title
- enable Dependabot alerts/security updates
- make sure `main` is the default branch
- fill in the merged `AGENTS.md` and remove all `{{PLACEHOLDER}}` markers before the first commit

V1 has no external dependencies and bundles no ESLint/Prettier. `node-ci` runs `npm run lint --if-present`, so a Node repo can define its own lint script later. `.NET` uses the SDK's `dotnet format`.
