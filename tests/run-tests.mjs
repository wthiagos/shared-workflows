import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workflowsDir = join(root, '.github', 'workflows');
const templatesDir = join(root, 'templates');
const agentTemplates = {
  common: [
    '## Commands',
    '## Git and pull requests',
    '## Security',
    '## Repository facts',
    '## Architecture and constraints',
  ],
  node: ['## Node.js', '### Command examples'],
  dotnet: ['## .NET', '### Command examples'],
};
const languageTemplates = ['node', 'dotnet'];
const bash =
  process.env.BASH_BIN ||
  (process.platform === 'win32' && existsSync('C:\\Program Files\\Git\\bin\\bash.exe')
    ? 'C:\\Program Files\\Git\\bin\\bash.exe'
    : 'bash');

function readLines(workflowName) {
  return readFileSync(join(workflowsDir, workflowName), 'utf8').split(/\r?\n/);
}

function indentOf(line) {
  return line.match(/^(\s*)/)[1].length;
}

function extractRunStep(workflowName, stepName) {
  const lines = readLines(workflowName);
  const stepIndex = lines.findIndex((line) => line.trim() === `- name: ${stepName}`);
  assert.notEqual(stepIndex, -1, `step "${stepName}" not found in ${workflowName}`);

  let runIndex = -1;
  for (let i = stepIndex + 1; i < lines.length; i++) {
    if (/^\s*run:\s*\|\s*$/.test(lines[i])) {
      runIndex = i;
      break;
    }
    if (/^\s*-\s+name:/.test(lines[i])) {
      break;
    }
  }
  assert.notEqual(runIndex, -1, `run block for "${stepName}" not found in ${workflowName}`);

  const baseIndent = indentOf(lines[runIndex]);
  const script = [];
  for (let i = runIndex + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() !== '' && indentOf(line) <= baseIndent) {
      break;
    }
    script.push(line.trim() === '' ? '' : line.slice(baseIndent + 2));
  }
  return `${script.join('\n')}\n`;
}

function extractAllRunBlocks(filePath) {
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*run:\s*\|\s*$/.test(lines[i])) {
      continue;
    }
    const baseIndent = indentOf(lines[i]);
    const block = [];
    let j = i + 1;
    for (; j < lines.length; j++) {
      const line = lines[j];
      if (line.trim() !== '' && indentOf(line) <= baseIndent) {
        break;
      }
      block.push(line.trim() === '' ? '' : line.slice(baseIndent + 2));
    }
    blocks.push({ line: i + 1, script: `${block.join('\n')}\n` });
    i = j - 1;
  }
  return blocks;
}

function runShell(script, { cwd, env = {} } = {}) {
  return spawnSync(bash, ['-s'], {
    cwd,
    env: { ...process.env, ...env },
    input: script,
    encoding: 'utf8',
  });
}

function git(cwd, args) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.status !== 0) {
    throw new Error(
      `git ${args.join(' ')} failed (${result.status})\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`,
    );
  }
  return result.stdout.trim();
}

let fileCounter = 0;

function commit(repo, subject, body) {
  fileCounter += 1;
  writeFileSync(join(repo, `file-${fileCounter}.txt`), `${fileCounter}\n`);
  git(repo, ['add', '-A']);
  const args = ['commit', '-q', '-m', subject];
  if (body) {
    args.push('-m', body);
  }
  git(repo, args);
}

function withRepo(fn) {
  const repo = mkdtempSync(join(tmpdir(), 'shared-workflows-test-'));
  try {
    git(repo, ['init', '-q', '-b', 'main']);
    git(repo, ['config', 'user.name', 'Test']);
    git(repo, ['config', 'user.email', 'test@example.com']);
    git(repo, ['config', 'commit.gpgsign', 'false']);
    return fn(repo);
  } finally {
    try {
      rmSync(repo, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup on Windows.
    }
  }
}

function runPlan(script, repo, initialVersion = '0.1.0') {
  const outputFile = join(repo, 'github_output.txt');
  if (existsSync(outputFile)) {
    rmSync(outputFile, { force: true });
  }
  const result = runShell(script, {
    cwd: repo,
    env: { INITIAL_VERSION: initialVersion, GITHUB_OUTPUT: 'github_output.txt' },
  });
  const outputs = {};
  if (existsSync(outputFile)) {
    for (const line of readFileSync(outputFile, 'utf8').split(/\r?\n/)) {
      const index = line.indexOf('=');
      if (index > 0) {
        outputs[line.slice(0, index)] = line.slice(index + 1);
      }
    }
  }
  return { ...outputs, status: result.status, stdout: result.stdout, stderr: result.stderr };
}

const prTitleScript = extractRunStep('pr-title.yml', 'Check Conventional Commit title');
const nodePlanScript = extractRunStep('release-node.yml', 'Plan release');
const dotnetPlanScript = extractRunStep('release-dotnet.yml', 'Plan release');
const nodeInstallScripts = [
  extractRunStep('node-ci.yml', 'Install Node.js'),
  extractRunStep('release-node.yml', 'Install Node.js'),
  extractRunStep('self-test.yml', 'Install Node.js'),
];
const allowedTypes = 'feat,fix,refactor,perf,test,docs,build,ci,chore,revert,style';

let failures = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`not ok - ${name}`);
    console.error(error.stack || String(error));
  }
}

function expectValidTitle(title) {
  const result = runShell(prTitleScript, { env: { TITLE: title, ALLOWED_TYPES: allowedTypes } });
  assert.equal(
    result.status,
    0,
    `expected valid PR title "${title}", got exit ${result.status}\n${result.stdout}\n${result.stderr}`,
  );
}

function expectInvalidTitle(title) {
  const result = runShell(prTitleScript, { env: { TITLE: title, ALLOWED_TYPES: allowedTypes } });
  assert.notEqual(result.status, 0, `expected invalid PR title "${title}" to fail`);
}

test('all bash run blocks pass bash -n', () => {
  const files = readdirSync(workflowsDir)
    .filter((name) => name.endsWith('.yml'))
    .map((name) => join(workflowsDir, name));
  assert.ok(files.length >= 5);
  const tmpDir = mkdtempSync(join(tmpdir(), 'shared-workflows-syntax-'));
  try {
    let index = 0;
    for (const file of files) {
      const blocks = extractAllRunBlocks(file);
      assert.ok(blocks.length > 0, `no run blocks in ${file}`);
      for (const block of blocks) {
        index += 1;
        const scriptPath = join(tmpDir, `script-${index}.sh`);
        writeFileSync(scriptPath, block.script);
        const result = spawnSync(bash, ['-n', scriptPath], { encoding: 'utf8' });
        assert.equal(
          result.status,
          0,
          `${file}:${block.line} failed bash -n\n${result.stderr}`,
        );
      }
    }
  } finally {
    try {
      rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
});

test('Node installer rejects versions below 26', () => {
  for (const script of nodeInstallScripts) {
    for (const version of ['24', '25', 'abc', '']) {
      const result = runShell(script, { env: { NODE_MAJOR: version } });
      assert.notEqual(result.status, 0, `expected Node ${version} to be rejected`);
      assert.match(result.stderr + result.stdout, /node-major must be 26 or newer/);
    }
  }
});

test('PR title accepts valid Conventional Commit titles', () => {
  for (const title of [
    'feat: add x',
    'fix(api): handle x',
    'feat(scope)!: break',
    'chore(deps): bump x',
    'style: format',
  ]) {
    expectValidTitle(title);
  }
});

test('PR title rejects invalid titles and disallowed types', () => {
  for (const title of [
    '',
    'feature: add x',
    'Feat: add x',
    'feat add x',
    'feat:',
    'feat: ',
    'feat(scope):no space',
    'feat(Scope): upper scope',
    'fix:no space',
  ]) {
    expectInvalidTitle(title);
  }
});

test('node plan skips when no releasable commit exists', () => {
  withRepo((repo) => {
    commit(repo, 'docs: update readme');
    commit(repo, 'chore(deps): bump x (#3)');
    commit(repo, 'refactor: tidy');
    const plan = runPlan(nodePlanScript, repo);
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'skip');
    assert.equal(plan.version, '');
  });
});

test('node plan first release uses initial-version', () => {
  withRepo((repo) => {
    commit(repo, 'feat: first feature (#1)');
    const plan = runPlan(nodePlanScript, repo, '0.1.0');
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'prepare_pr');
    assert.equal(plan.version, '0.1.0');
  });
  withRepo((repo) => {
    commit(repo, 'fix: first fix');
    const plan = runPlan(nodePlanScript, repo, '1.0.0');
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'prepare_pr');
    assert.equal(plan.version, '1.0.0');
  });
});

test('node plan patch bump', () => {
  withRepo((repo) => {
    commit(repo, 'chore: base');
    git(repo, ['tag', 'v1.2.3']);
    commit(repo, 'fix: bug (#7)');
    const plan = runPlan(nodePlanScript, repo);
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'prepare_pr');
    assert.equal(plan.version, '1.2.4');
  });
});

test('node plan minor bump wins over patch', () => {
  withRepo((repo) => {
    commit(repo, 'chore: base');
    git(repo, ['tag', 'v1.2.3']);
    commit(repo, 'fix: bug');
    commit(repo, 'feat(api): new thing (#8)');
    const plan = runPlan(nodePlanScript, repo);
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'prepare_pr');
    assert.equal(plan.version, '1.3.0');
  });
});

test('node plan major bump via bang and footer', () => {
  withRepo((repo) => {
    commit(repo, 'chore: base');
    git(repo, ['tag', 'v1.2.3']);
    commit(repo, 'feat(api)!: break');
    const plan = runPlan(nodePlanScript, repo);
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'prepare_pr');
    assert.equal(plan.version, '2.0.0');
  });
  withRepo((repo) => {
    commit(repo, 'chore: base');
    git(repo, ['tag', 'v1.2.3']);
    commit(repo, 'refactor: x', 'BREAKING CHANGE: changed behavior');
    const plan = runPlan(nodePlanScript, repo);
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'prepare_pr');
    assert.equal(plan.version, '2.0.0');
  });
});

test('node plan uses version sort, not lexical sort', () => {
  withRepo((repo) => {
    commit(repo, 'chore: base');
    git(repo, ['tag', 'v0.9.0']);
    commit(repo, 'chore: more');
    git(repo, ['tag', 'v0.10.0']);
    commit(repo, 'fix: bug');
    const plan = runPlan(nodePlanScript, repo);
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'prepare_pr');
    assert.equal(plan.version, '0.10.1');
  });
});

test('node plan ignores prerelease tags', () => {
  withRepo((repo) => {
    commit(repo, 'chore: base');
    git(repo, ['tag', 'v1.0.0-beta.1']);
    commit(repo, 'fix: bug');
    const plan = runPlan(nodePlanScript, repo);
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'prepare_pr');
    assert.equal(plan.version, '0.1.0');
  });
});

test('node plan detects release merge commits with PR suffix', () => {
  withRepo((repo) => {
    commit(repo, 'chore: base');
    git(repo, ['tag', 'v1.2.3']);
    commit(repo, 'chore(release): v1.3.0 (#9)');
    const plan = runPlan(nodePlanScript, repo);
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'tag_release');
    assert.equal(plan.version, '1.3.0');
  });
});

test('node plan finalizes when HEAD already has a version tag', () => {
  withRepo((repo) => {
    commit(repo, 'feat: x');
    git(repo, ['tag', 'v2.0.0']);
    const plan = runPlan(nodePlanScript, repo);
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'finalize');
    assert.equal(plan.version, '2.0.0');
  });
});

test('node plan rejects invalid initial-version', () => {
  withRepo((repo) => {
    commit(repo, 'feat: x');
    const plan = runPlan(nodePlanScript, repo, '1.2');
    assert.notEqual(plan.status, 0);
    assert.match(plan.stderr + plan.stdout, /initial-version must be MAJOR\.MINOR\.PATCH/);
  });
});

test('dotnet plan tags directly instead of preparing a PR', () => {
  withRepo((repo) => {
    commit(repo, 'chore: base');
    git(repo, ['tag', 'v1.0.0']);
    commit(repo, 'feat: new api (#2)');
    const plan = runPlan(dotnetPlanScript, repo);
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'tag_release');
    assert.equal(plan.version, '1.1.0');
  });
  withRepo((repo) => {
    commit(repo, 'fix: first fix');
    const plan = runPlan(dotnetPlanScript, repo, '0.2.0');
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'tag_release');
    assert.equal(plan.version, '0.2.0');
  });
  withRepo((repo) => {
    commit(repo, 'docs: only docs');
    const plan = runPlan(dotnetPlanScript, repo);
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(plan.mode, 'skip');
  });
});

test('AGENTS templates have required sections and fill placeholders', () => {
  for (const [name, headings] of Object.entries(agentTemplates)) {
    const text = readFileSync(join(templatesDir, name, 'AGENTS.md'), 'utf8');
    assert.match(text, /\{\{[A-Z0-9_]+\}\}/, `${name} AGENTS.md has no fill placeholder`);
    assert.match(
      text,
      /before the first commit/i,
      `${name} AGENTS.md must require filling before the first commit`,
    );
    for (const heading of headings) {
      assert.ok(text.includes(heading), `${name} AGENTS.md is missing "${heading}"`);
    }
  }

  const common = readFileSync(join(templatesDir, 'common', 'AGENTS.md'), 'utf8');
  assert.doesNotMatch(common, /## (Node\.js|\.NET)\b/, 'common AGENTS.md must stay language-agnostic');
  for (const language of languageTemplates) {
    const text = readFileSync(join(templatesDir, language, 'AGENTS.md'), 'utf8');
    assert.match(
      text,
      /append this file to the AGENTS\.md copied from templates\/common/i,
      `${language} AGENTS.md must document that it is a supplement`,
    );
  }
});

test('copying templates yields a merged AGENTS.md and expected files', () => {
  for (const language of languageTemplates) {
    const dest = mkdtempSync(join(tmpdir(), `shared-workflows-template-${language}-`));
    try {
      cpSync(join(templatesDir, 'common'), dest, { recursive: true });
      cpSync(join(templatesDir, language), dest, { recursive: true });
      const merged =
        `${readFileSync(join(templatesDir, 'common', 'AGENTS.md'), 'utf8')}\n` +
        readFileSync(join(templatesDir, language, 'AGENTS.md'), 'utf8');
      writeFileSync(join(dest, 'AGENTS.md'), merged);

      for (const relative of [
        '.editorconfig',
        '.gitattributes',
        '.github/pull_request_template.md',
        '.github/release.yml',
        '.github/workflows/pr-title.yml',
        '.github/workflows/ci.yml',
        '.github/workflows/release.yml',
        '.gitignore',
        'AGENTS.md',
      ]) {
        assert.ok(existsSync(join(dest, relative)), `${language} copy is missing ${relative}`);
      }

      const agents = readFileSync(join(dest, 'AGENTS.md'), 'utf8');
      for (const heading of [...agentTemplates.common, ...agentTemplates[language]]) {
        assert.ok(agents.includes(heading), `${language} merged AGENTS.md is missing "${heading}"`);
      }
      assert.match(agents, /\{\{[A-Z0-9_]+\}\}/, `${language} merged AGENTS.md has no placeholders`);
    } finally {
      try {
        rmSync(dest, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  }
});

if (failures > 0) {
  console.error(`${failures} test(s) failed`);
  process.exit(1);
}
console.log('All tests passed');
