# shared-workflows templates

Copy `common` plus either `node` or `dotnet` into a new repository root:

- PowerShell: `Get-ChildItem -Force templates\common | Copy-Item -Destination <repo> -Recurse -Force` (then the same for `node` or `dotnet`)
- Bash: `cp -R templates/common/. <repo>/` then `cp -R templates/node/. <repo>/` (or `dotnet`)

The workflow callers pin `wthiagos/shared-workflows` at `v0.2.0`. Adjust `initial-version` in `.github/workflows/release.yml` if the first release should be `1.0.0` or another `X.Y.Z`.

Node workflows install the latest Node 26.x LTS from nodejs.org and reject older majors. .NET workflows require SDK 10+ (from the runner; `global.json` selects the project SDK).

After copying, complete the new repo checklist in the main [README](../README.md), especially:

- enable **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests**
- set the repo to squash-merge only, with the PR title as the default squash title
- enable Dependabot alerts/security updates
- make sure `main` is the default branch

V1 has no external dependencies and bundles no ESLint/Prettier. `node-ci` runs `npm run lint --if-present`, so a Node repo can define its own lint script later. `.NET` uses the SDK's `dotnet format`.
