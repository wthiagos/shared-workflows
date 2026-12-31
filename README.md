# shared-workflows

Reusable GitHub Actions workflows for new `wthiagos` repositories.

v0.2 stays dependency-free in the repository sense: no third-party actions or libraries, and no `uses:` steps inside the reusable workflows. It uses Bash, Git, npm, the runner's .NET SDK (10+), and the GitHub CLI (`gh`). Node.js workflows install the latest Node 26.x LTS directly from nodejs.org with a verified SHA-256 checksum (the runner's built-in Node is only 24.x); no Node actions are used either.

Licensed under the [MIT License](LICENSE).

## Workflows

All workflows live in `.github/workflows/` and use `workflow_call`.

| Workflow | Caller trigger | What it does | Inputs |
| --- | --- | --- | --- |
| `pr-title.yml` | `pull_request` | Validates the PR title as a Conventional Commit with an allowed type. No checkout needed. | `allowed-types` (default `feat,fix,refactor,perf,test,docs,build,ci,chore,revert,style`) |
| `node-ci.yml` | `pull_request` | Checks out the PR head, installs Node 26.x LTS, runs `npm ci`, `npm run lint --if-present`, `npm run build`, `npm test`. | `working-directory` (default `.`), `node-major` (default `26`, minimum `26`) |
| `dotnet-ci.yml` | `pull_request` | Checks out the PR head, requires .NET SDK 10+, derives a build version from tags, runs `dotnet restore`, `dotnet format --verify-no-changes` (optional), `dotnet build -c Release`, `dotnet test -c Release`. | `working-directory` (default `.`), `run-format` (default `true`), `target` (optional solution/project path) |
| `release-node.yml` | `push` to `main` | Plans the next version from Conventional Commits. On a normal change it installs Node 26.x LTS, opens/updates a release PR that bumps `package.json` + `package-lock.json`. On a merged release PR it runs build/lint/test, tags `vX.Y.Z`, and creates a GitHub release with generated notes. | `initial-version` (default `0.1.0`), `working-directory` (default `.`), `node-major` (default `26`, minimum `26`) |
| `release-dotnet.yml` | `push` to `main` | Plans the next version from Conventional Commits, runs restore/format/build/test with `-p:Version=<next>`, tags `vX.Y.Z`, and creates a GitHub release with generated notes. No version file. | `initial-version` (default `0.1.0`), `working-directory` (default `.`), `run-format` (default `true`), `target` (optional solution/project path) |

This repository also runs `.github/workflows/self-test.yml` on pushes and PRs. It checks the bash run blocks, installs Node 26.x LTS with the same in-house installer, and runs `node tests/run-tests.mjs` against the PR-title and version-planning logic. The self-test job uses the same dependency-free Git checkout approach as the reusable workflows.

Permissions:

- CI and PR-title jobs use `contents: read` (title job uses no token).
- `release-node.yml` caller must grant `contents: write` and `pull-requests: write`.
- `release-dotnet.yml` caller must grant `contents: write`.

## Versioning

Squash merges mean the PR title is the commit message on `main`. The same rules are used by `pr-title.yml` and both release workflows.

| Commit type (subject) | Version bump |
| --- | --- |
| `feat` | minor |
| `fix`, `perf`, `revert` | patch |
| Any allowed type with `!` before `:` or a `BREAKING CHANGE:` / `BREAKING-CHANGE:` footer in the commit body | major |
| `refactor`, `test`, `docs`, `build`, `ci`, `chore`, `style` | none |

- Tags are `vMAJOR.MINOR.PATCH`.
- If no `vX.Y.Z` tag exists yet and at least one releasable commit is present, the first release uses `initial-version` as-is (bump type is not applied to it).
- Breaking changes before `1.0.0` follow plain SemVer: `0.1.0` + breaking becomes `1.0.0`.
- A commit titled `chore(release): vX.Y.Z` (with optional ` (#PR)` suffix) is treated as a release marker. The release workflows verify that commit, tag it `vX.Y.Z` if needed, and ensure the GitHub release exists. This is what the Node release PR uses; manually using that title also triggers a release.
- If `HEAD` is already tagged `vX.Y.Z`, the release workflows only ensure the GitHub release exists (safe re-runs after a partial failure).

### Release flow details

**Node (`release-node.yml`)**

1. On a normal push to `main`, compute the bump since the latest `vX.Y.Z` tag.
2. If a bump is due, force-push branch `release/next` with a `chore(release): vX.Y.Z` commit that updates `package.json` and `package-lock.json`, then create or update the open PR from that branch.
3. Squash-merge the release PR. The workflow sees the release marker, runs `npm ci`, optional `npm run lint`, `npm run build`, `npm test`, then tags the HEAD commit and creates the GitHub release.
4. If the build/test fails, no tag is created; fix and merge again.

**C#/.NET (`release-dotnet.yml`)**

1. On each push to `main`, compute the bump since the latest `vX.Y.Z` tag. A releasable commit is tagged directly, with no release PR (no version files are changed).
2. Before tagging, restore, optional `dotnet format --verify-no-changes`, build with `-p:Version=<next> -p:ContinuousIntegrationBuild=true`, and test with `-c Release`.
3. If the version calculation finds no releasable commits, nothing happens.

Build version on pull requests is derived from tags without a version file: an exact tag builds as `X.Y.Z`; otherwise `X.Y.(Z+1)-alpha.0.<commits-since-tag>`, or `0.0.1-alpha.0.<commit-count>` before the first tag. No `uses:` steps are used. Node 26.x comes from nodejs.org (SHA-256 checked); .NET uses the runner's preinstalled SDK, which must be 10+ and is selected by `global.json` when present.

## Using a template for a new repo

Copy `templates/common` and then either `templates/node` or `templates/dotnet` into the new repository root. The templates reference `wthiagos/shared-workflows/...@v0.2.0`.

Both the common and language templates include an `AGENTS.md`. After copying, combine `templates/common/AGENTS.md` with the chosen language `AGENTS.md` into the new repository root `AGENTS.md`, then replace every `{{PLACEHOLDER}}` before the first commit and delete the template notes.

PowerShell (use `templates\dotnet` instead of `templates\node` for .NET):

```powershell
$dest = "C:\path\to\new-repo"
Get-ChildItem -Force "templates\common" | Copy-Item -Destination $dest -Recurse -Force
Get-ChildItem -Force "templates\node" | Copy-Item -Destination $dest -Recurse -Force
Get-Content "templates\common\AGENTS.md", "templates\node\AGENTS.md" | Set-Content "$dest\AGENTS.md"
```

Bash (use `templates/dotnet` instead of `templates/node` for .NET):

```bash
cp -R templates/common/. /path/to/new-repo/
cp -R templates/node/. /path/to/new-repo/
{ cat templates/common/AGENTS.md; echo; cat templates/node/AGENTS.md; } > /path/to/new-repo/AGENTS.md
```

To add another language template, create `templates/<language>/AGENTS.md` as a supplement to the common file, using the same pattern as `node` and `dotnet`. Keep language-specific commands and facts out of `templates/common/AGENTS.md`; Python can follow this pattern when Python workflows are added.

### New repo checklist

- Default branch is `main`.
- Merge settings: allow **squash merge** only; default squash commit title should be the PR title. If you rely on `BREAKING CHANGE:` footers, include the PR description in the squash commit body (setting **Default to pull request title and description**); otherwise use `!` in the PR title.
- Settings → Actions → General → Workflow permissions: enable **Allow GitHub Actions to create and approve pull requests** so the Node release workflow can open its release PR with `GITHUB_TOKEN`.
- Enable Dependabot alerts and security updates.
- Fill in the new root `AGENTS.md`: replace every `{{PLACEHOLDER}}` in the common and language sections before the first commit, remove the template notes, and use `not applicable` where needed.
- Make sure the repo has at least one test project/test script so `npm test` / `dotnet test` is meaningful. Node repos run on Node 26.x LTS; .NET repos need SDK 10+ (use `global.json` to pin the exact SDK available on `ubuntu-latest`).
- `.vscode/` is ignored by the node/dotnet `.gitignore` templates; keep personal launch/tasks files out of git unless you want to share them.
- On GitHub Free private repos, PR checks are advisory; enforcing required status checks needs a paid plan (Pro for a personal account or Team for an org).
- Optional but recommended: labels for release notes (`enhancement`, `bug`, `documentation`, `dependencies`) because `.github/release.yml` categorizes generated notes by labels.

## Important limits and caveats

- **No external dependencies in v0.2**: no third-party actions, no GitHub-maintained `actions/*` either, no ESLint/Prettier, no MinVer, no release-please. Node lint only runs a repo's own `npm run lint` if present; C# uses the SDK's built-in `dotnet format`. The only download is the official Node 26.x LTS tarball from nodejs.org (SHA-256 verified).
- **Toolchain rules**: Node.js workflows install the latest Node 26.x LTS and reject older majors (`node-major` must be at least 26). .NET workflows require SDK 10+ from the runner, selected by `global.json`; they do not install SDKs. There is no dependency caching in v0.2.
- **Single package per repo**: release workflows manage one version for the repository. `working-directory` points at the package/solution directory; CI can point elsewhere, but the release branch always bumps that directory's `package.json`/`package-lock.json`.
- **`GITHUB_TOKEN` does not trigger follow-up workflows**: PRs, tags, and releases created with `GITHUB_TOKEN` will not trigger other workflows (for example a tag-push publish workflow). Publish inside the release workflow or use a GitHub App/fine-grained PAT later.
- **Release PRs need the Actions setting** above. Without it, `gh pr create` fails.
- **Tags are not immutable by default**: a repository admin can move/delete a tag. These workflows check that an existing tag points at HEAD before using it.
- **GitHub Actions limits**: public repos use free standard runners; private repos draw from the account's monthly included compute. Scheduled/cron automation is not part of this repo (GitHub Actions is not an app-hosting platform).
- **Branch names**: caller workflows must use `main` (the release workflows fetch `refs/heads/main`).
- **No release artifacts**: releases contain the tag and generated notes only.

## Upgrading callers

Callers pin `@v0.2.0`. When this repository releases a new tag, update the `uses:` lines in consuming repos deliberately (tag or full commit SHA). New releases of `shared-workflows` use the same versioning rules.
