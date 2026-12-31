<!-- Language supplement for .NET repositories. Append this file to the AGENTS.md copied from templates/common; do not use it as the only AGENTS.md. -->

## .NET

> TEMPLATE: replace every `{{DOTNET_...}}` placeholder before the first commit, then delete this note. Use `not applicable` when a field does not apply.

- SDK and target framework: {{DOTNET_SDK_AND_TARGET}} (example: `global.json` pinning SDK 10+ and the project target framework).
- Solution or project path: {{DOTNET_TARGET}}
- Repository-specific .NET rules: {{DOTNET_REPOSITORY_RULES}}

### Command examples

Use these only when they match the repository, and put the final exact commands in the Commands section of `AGENTS.md`:

- Restore: `dotnet restore <target>`
- Format check: `dotnet format <target> --verify-no-changes --no-restore`
- Build: `dotnet build <target> -c Release`
- Test: `dotnet test <target> -c Release`
