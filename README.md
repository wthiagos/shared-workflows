# shared-workflows

Reusable GitHub Actions workflows for new `wthiagos` repositories.

v1 is deliberately dependency-free: no third-party actions or libraries, and no `uses:` steps inside the reusable workflows. They run only tools already present on GitHub-hosted `ubuntu-latest` runners: Bash, Git, Node.js/npm, the .NET SDK, and the GitHub CLI (`gh`).

Licensed under the [MIT License](LICENSE).

## Workflows

All workflows live in `.github/workflows/` and use `workflow_call`.

| Workflow | Caller trigger | What it does | Inputs |
| --- | --- | --- | --- |
| `pr-title.yml` | `pull_request` | Validates the PR title as a Conventional Commit with an allowed type. No checkout needed. | `allowed-types` (default `feat,fix,refactor,perf,test,docs,build,ci,chore,revert,style`) |
| `node-ci.yml` | `pull_request` | Checks out the PR head, runs `npm ci`, `npm run lint --if-present`, `npm run build`, `npm test`. | `working-directory` (default `.`) |
| `dotnet-ci.yml` | `pull_request` | Checks out the PR head, derives a build version from tags, runs `dotnet restore`, `dotnet format --verify-no-changes` (optional), `dotnet build -c Release`, `dotnet test -c Release`. | `working-directory` (default `.`), `run-format` (default `true`) |
| `release-node.yml` | `push` to `main` | Plans the next version from Conventional Commits. On a normal change it opens/updates a release PR that bumps `package.json` + `package-lock.json`. On a merged release PR it runs build/lint/test, tags `vX.Y.Z`, and creates a GitHub release with generated notes. | `initial-version` (default `0.1.0`), `working-directory` (default `.`) |
| `release-dotnet.yml` | `push` to `main` | Plans the next version from Conventional Commits, runs restore/format/build/test with `-p:Version=<next>`, tags `vX.Y.Z`, and creates a GitHub release with generated notes. No version file. | `initial-version` (default `0.1.0`), `working-directory` (default `.`), `run-format` (default `true`) |

This repository also runs `.github/workflows/self-test.yml` on pushes and PRs. It checks the bash run blocks and runs `node tests/run-tests.mjs` against the PR-title and version-planning logic. The self-test job uses the same dependency-free Git checkout approach as the reusable workflows.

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

Build version on pull requests is derived from tags without a version file: an exact tag builds as `X.Y.Z`; otherwise `X.Y.(Z+1)-alpha.0.<commits-since-tag>`, or `0.0.1-alpha.0.<commit-count>` before the first tag. No `uses:` steps are used, so the runner's preinstalled Node.js/.NET SDK are used.

## Using a template for a new repo

Copy `templates/common` and then either `templates/node` or `templates/dotnet` into the new repository root. The templates reference `wthiagos/shared-workflows/...@v0.1.0`.

PowerShell:

```powershell
$dest = "C:\path\to\new-repo"
Get-ChildItem -Force "templates\common" | Copy-Item -Destination $dest -Recurse -Force
Get-ChildItem -Force "templates\node" | Copy-Item -Destination $dest -Recurse -Force
```

Bash:

```bash
cp -R templates/common/. /path/to/new-repo/
cp -R templates/node/. /path/to/new-repo/
```

### New repo checklist

- Default branch is `main`.
- Merge settings: allow **squash merge** only; default squash commit title should be the PR title. If you rely on `BREAKING CHANGE:` footers, include the PR description in the squash commit body (setting **Default to pull request title and description**); otherwise use `!` in the PR title.
- Settings → Actions → General → Workflow permissions: enable **Allow GitHub Actions to create and approve pull requests** so the Node release workflow can open its release PR with `GITHUB_TOKEN`.
- Enable Dependabot alerts and security updates.
- Make sure the repo has at least one test project/test script so `npm test` / `dotnet test` is meaningful.
- On GitHub Free private repos, PR checks are advisory; enforcing required status checks needs a paid plan (Pro for a personal account or Team for an org).
- Optional but recommended: labels for release notes (`enhancement`, `bug`, `documentation`, `dependencies`) because `.github/release.yml` categorizes generated notes by labels.

## Important limits and caveats

- **No external dependencies in v1**: no third-party actions, no GitHub-maintained `actions/*` either, no ESLint/Prettier, no MinVer, no release-please. Node lint only runs a repo's own `npm run lint` if present; C# uses the SDK's built-in `dotnet format`.
- **Runner-provided versions**: Node and .NET SDK versions are whatever `ubuntu-latest` provides. There is no `setup-node`, `setup-dotnet`, or dependency caching in v1.
- **Single package per repo**: release workflows manage one version for the repository. `working-directory` points at the package/solution directory; CI can point elsewhere, but the release branch always bumps that directory's `package.json`/`package-lock.json`.
- **`GITHUB_TOKEN` does not trigger follow-up workflows**: PRs, tags, and releases created with `GITHUB_TOKEN` will not trigger other workflows (for example a tag-push publish workflow). Publish inside the release workflow or use a GitHub App/fine-grained PAT later.
- **Release PRs need the Actions setting** above. Without it, `gh pr create` fails.
- **Tags are not immutable by default**: a repository admin can move/delete a tag. These workflows check that an existing tag points at HEAD before using it.
- **GitHub Actions limits**: public repos use free standard runners; private repos draw from the account's monthly included compute. Scheduled/cron automation is not part of this repo (GitHub Actions is not an app-hosting platform).
- **Branch names**: caller workflows must use `main` (the release workflows fetch `refs/heads/main`).
- **No release artifacts**: releases contain the tag and generated notes only.

## Upgrading callers

Callers pin `@v0.1.0`. When this repository releases a new tag, update the `uses:` lines in consuming repos deliberately (tag or full commit SHA). New releases of `shared-workflows` use the same versioning rules.
