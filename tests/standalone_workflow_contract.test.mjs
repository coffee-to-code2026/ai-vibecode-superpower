import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { promisify } from 'node:util';

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const globalAgents = path.join(repository, 'codex-global-config', 'AGENTS.md');
const skill = path.join(repository, 'codex-global-config', 'skills', 'orchestrate-model-workflow', 'SKILL.md');
const skillInterface = path.join(repository, 'codex-global-config', 'skills', 'orchestrate-model-workflow', 'agents', 'openai.yaml');
const roles = path.join(repository, 'codex-global-config', 'agents', 'ai-vibecode-superpower');
const manifest = path.join(repository, 'codex-global-config', 'agents', 'ai-vibecode-superpower.sha256');
const posixInstaller = path.join(repository, 'install.sh');
const powerInstaller = path.join(repository, 'install.ps1');
const ripgrepDoc = path.join(repository, 'shared', 'docs', 'system', 'rg.md');
const zcodeAgents = path.join(repository, 'zcode-global-config', 'AGENTS.md');
const zcodeDocsReadme = path.join(repository, 'zcode-global-config', 'docs', 'README.md');
const zcodeSkill = path.join(repository, 'zcode-global-config', 'skills', 'orchestrate-model-workflow', 'SKILL.md');
const zcodeRoles = path.join(repository, 'zcode-global-config', 'agents', 'ai-vibecode-superpower');
const zcodeManifest = path.join(repository, 'zcode-global-config', 'agents', 'ai-vibecode-superpower.sha256');
const zcodePosixInstaller = path.join(repository, 'install.sh');
const zcodeRoleNames = [
  'glm_5.3_flash_low', 'glm_5.3_flash_high', 'glm_5.3_flash_max', 'glm_5.3_high', 'glm_5.3_max'
];
const bracketedTables = [
  '[hooks.state."browser@openai-bundled:plugin.json#hooks[0]:stop:0:0"]',
  'enabled = true',
  '',
  '[[skills."configured[0]#example"]]',
  'path = "local"',
  '',
  '[model_providers."local[0]#example"]',
  'name = "local"',
  'request_max_retries = 1',
  'stream_max_retries = 2',
  'stream_idle_timeout_ms = 3',
  'websocket_connect_timeout_ms = 4',
  ''
].join('\n');
const run = promisify(execFile);

function normalizedHash(buffer) {
  return crypto.createHash('sha256').update(buffer.toString('utf8').replaceAll('\r\n', '\n')).digest('hex');
}

async function runResult(command, args, options) {
  try {
    const result = await run(command, args, { windowsHide: true, maxBuffer: 8 * 1024 * 1024, ...options });
    return { code: 0, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
  } catch (error) {
    return { code: typeof error.code === 'number' ? error.code : 1, stdout: error.stdout ?? '', stderr: error.stderr ?? '', error };
  }
}

async function findPosixShell() {
  const candidates = process.platform === 'win32'
    ? ['E:\\Git\\bin\\bash.exe', 'E:\\tools\\w64devkit-2.8.0\\w64devkit\\bin\\bash.exe', 'bash']
    : ['sh', 'bash'];
  for (const candidate of candidates) {
    const result = await runResult(candidate, ['-c', 'exit 0'], {});
    if (result.code === 0) return candidate;
  }
  return null;
}

function posixHome(codexHome) {
  return path.relative(repository, codexHome).split(path.sep).join('/');
}

const sharedSkillNames = ['agent-toolchain', 'project-doc-planner', 'visual-aesthetics'];

async function assertSharedSkillsDeployed(skillsDir) {
  for (const name of sharedSkillNames) {
    assert.match(await readFile(path.join(skillsDir, name, 'SKILL.md'), 'utf8'), /^---/);
  }
  assert.match(await readFile(path.join(skillsDir, 'visual-aesthetics', 'references', 'design-principles.md'), 'utf8'), /^# /);
}

test('global behavior rules do not hard-code obsolete host tool protocols', async () => {
  const text = await readFile(globalAgents, 'utf8');
  assert.doesNotMatch(text, /^## 工具调用契约$/m);
  for (const obsolete of [
    'functions.wait', 'functions.exec', 'collaboration.wait_agent',
    'collaboration.send_message', 'request_user_input', 'fallback_error', 'fallback_reason'
  ]) assert.doesNotMatch(text, new RegExp(obsolete.replaceAll('.', '\\.'), 'u'));
  assert.match(text, /保持正常语义/);
  assert.match(text, /不静默降级或改变业务行为/);
  assert.match(text, /按影响范围验证/);
});

test('four host AGENTS.md variants carry the same shared behavior gates', async () => {
  const files = [
    globalAgents,
    zcodeAgents,
    path.join(repository, 'opencode-global-config', 'AGENTS.md'),
    path.join(repository, 'dsh-global-config', 'AGENTS.md')
  ];
  const sharedGates = ['先根治、再最小化改动', '功能不设开关', '文档先行', '遵守文首的全局仲裁边界'];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    for (const gate of sharedGates) assert.ok(text.includes(gate), `missing shared gate "${gate}" in: ${file}`);
  }
});

test('standalone workflow skill has the five behavior stages and no obsolete protocol terms', async () => {
  const text = await readFile(skill, 'utf8');
  assert.match(text, /^---\r?\nname: orchestrate-model-workflow\r?\n/);
  for (const stage of ['Explore', 'Plan', 'Work', 'Critique', 'Promote']) assert.match(text, new RegExp(`\\b${stage}\\b`));
  for (const forbidden of [
    'workflow_controller', 'workflow_', 'claim_id', 'routing_schema_version',
    'coordinator_task_path', 'review_history_digest', 'controller', 'plugin',
    'MCP', 'SQLite', 'DAG', 'checkpoint', 'lease', 'heartbeat', 'cursor', 'envelope'
  ]) {
    assert.doesNotMatch(text, new RegExp(forbidden));
  }
  assert.match(text, /默认优先选择 Luna/);
  assert.match(text, /风险与回滚、验收、验证、停止条件/);
  assert.match(text, /默认并行优先/);
  assert.match(text, /不应只交给单个 agent 串行执行/);
  assert.match(text, /无法安全拆分、拆分成本高于收益或当前工具受限时，才使用单 agent/);
  assert.match(text, /fallback 仅对本次派发生效/);
  assert.match(text, /职责、权限和验收能力等价的 fallback/);
  assert.match(text, /子代理只能修改分配范围/);
  assert.match(text, /共享部分按必要顺序处理/);
  assert.match(text, /边界清晰的工作保持并行/);
  assert.match(text, /不再等待该 agent 或原样重复派发/);
  assert.match(text, /拒绝条件已经改变时可以重新派发/);
  assert.match(text, /拒绝不等于 role\/model 不可用，不触发 fallback/);
  assert.match(text, /不得把写入任务派给只读 role/);
  assert.match(text, /授权、权限、范围和责任边界均已满足时直接继续/);
  assert.match(text, /子代理分发最多 1 层/);
  assert.doesNotMatch(text, /路径锁|并行写入安全|所有.*串行/);
  const rolePattern = (role) => new RegExp(role.replace(/\./g, '\\.'));
  for (const role of [
    'gpt_6_astra_high', 'gpt_6_astra_xhigh', 'gpt_6_astra_max',
    'gpt_6.1_sol_high', 'gpt_6.1_sol_xhigh', 'gpt_6_sol_high', 'gpt_6_sol_xhigh',
    'gpt_6_luna_high', 'gpt_6_luna_xhigh', 'gpt_6_luna_high_executor', 'gpt_6_luna_xhigh_executor'
  ]) assert.match(text, rolePattern(role));
  assert.doesNotMatch('gpt_6x1_sol_high', rolePattern('gpt_6.1_sol_high'));
  assert.doesNotMatch(text, /gpt_5\.6|terra/);
  const interfaceText = await readFile(skillInterface, 'utf8');
  assert.match(interfaceText, /可拆任务优先多 agent 并行/);
});

test('protected execution roles keep the single-layer delegation boundary', async () => {
  const executors = ['gpt_6_luna_high_executor', 'gpt_6_luna_xhigh_executor'];
  for (const role of ['gpt_6.1_sol_high', 'gpt_6_sol_high']) {
    const text = await readFile(path.join(roles, `${role}.toml`), 'utf8');
    assert.match(text, /不得派生子 agent/);
    assert.doesNotMatch(text, /可直接委派的执行子节点/);
    for (const executor of executors) assert.doesNotMatch(text, new RegExp(executor));
  }
  for (const role of ['gpt_6_sol_high', 'gpt_6_sol_xhigh']) {
    const text = await readFile(path.join(roles, `${role}.toml`), 'utf8');
    assert.match(text, /仅在 `gpt_6\.1_sol_(?:high|xhigh)` 角色或 gpt-6\.1-sol 模型已确认不可用时/u);
  }
  for (const executor of executors) {
    const text = await readFile(path.join(roles, `${executor}.toml`), 'utf8');
    assert.match(text, /只接受主代理的直接委派/);
    assert.doesNotMatch(text, /gpt_6\.1_sol_high/);
    assert.match(text, /派生子 agent/);
  }
});

test('codex config caps subagent distribution at a single layer', async () => {
  const text = await readFile(path.join(repository, 'codex-global-config', 'config.toml'), 'utf8');
  assert.match(text, /^max_depth = 1$/m);
});

test('all eleven managed roles remain hash-addressed with model routing fields', async () => {
  const lines = (await readFile(manifest, 'utf8')).trim().split(/\r?\n/);
  assert.equal(lines.length, 11);
  const entries = new Map(lines.map((line) => {
    const match = line.trim().match(/^([0-9a-f]{64})\s+([^\s]+)$/);
    assert.ok(match, `invalid manifest line: ${line}`);
    return [match[1], match[2]];
  }));
  const files = (await readdir(roles)).filter((name) => name.endsWith('.toml')).sort();
  assert.equal(files.length, 11);
  for (const file of files) {
    const source = await readFile(path.join(roles, file));
    assert.ok([...entries].some(([hash, name]) => name === file && hash === normalizedHash(source)));
    const text = source.toString('utf8');
    for (const key of ['name', 'model', 'model_reasoning_effort', 'sandbox_mode']) assert.match(text, new RegExp(`^${key}\\s*=`, 'm'));
    assert.doesNotMatch(text, /workflow_controller|workflow_|claim_id|audit-context|review_history_digest/);
  }
});

test('zcode workflow skill variant keeps the stages and drops codex-only mechanics', async () => {
  const text = await readFile(zcodeSkill, 'utf8');
  assert.match(text, /^---\r?\nname: orchestrate-model-workflow\r?\n/);
  for (const stage of ['Explore', 'Plan', 'Work', 'Critique', 'Promote']) assert.match(text, new RegExp(`\\b${stage}\\b`));
  for (const role of zcodeRoleNames) assert.match(text, new RegExp(`\\b${role.replace(/\./g, '\\.')}\\b`));
  assert.match(text, /角色经 Agent 工具的 `subagent_type` 按名称派发/);
  assert.match(text, /<ZCODE_HOME>/);
  assert.match(text, /宿主只扫描该层，子目录不参与发现/);
  assert.doesNotMatch(text, /agents\/ai-vibecode-superpower\//);
  assert.match(text, /模型_版本_类型_思考档/);
  assert.match(text, /默认并行优先/);
  assert.match(text, /fallback 仅对本次派发生效/);
  assert.match(text, /不得把写入任务派给只读角色/);
  assert.match(text, /职责、权限和验收能力等价的 fallback/);
  assert.match(text, /风险与回滚、验收、验证、停止条件/);
  assert.match(text, /等价替代只有向上替补/);
  assert.match(text, /子代理分发最多 1 层/);
  for (const forbidden of [
    'CODEX_HOME', 'coordinator_thread_id', 'gpt-5\\.6', 'sandbox_mode', 'avsp_'
  ]) assert.doesNotMatch(text, new RegExp(forbidden));
});

test('all five managed zcode agents stay hash-addressed with model routing frontmatter', async () => {
  const expectedAllocation = {
    'glm_5.3_flash_low.md': { model: 'deepseek-v4-flash-0731', thoughtLevel: 'low' },
    'glm_5.3_flash_high.md': { model: 'deepseek-v4-flash-0731', thoughtLevel: 'high' },
    'glm_5.3_flash_max.md': { model: 'deepseek-v4-flash-0731', thoughtLevel: 'max' },
    'glm_5.3_high.md': { model: 'deepseek-v4-flash-0731', thoughtLevel: 'high' },
    'glm_5.3_max.md': { model: 'deepseek-v4-flash-0731', thoughtLevel: 'max' }
  };
  const lines = (await readFile(zcodeManifest, 'utf8')).trim().split(/\r?\n/);
  assert.equal(lines.length, 5);
  const entries = new Map(lines.map((line) => {
    const match = line.trim().match(/^([0-9a-f]{64})\s+([^\s]+)$/);
    assert.ok(match, `invalid zcode manifest line: ${line}`);
    return [match[2], match[1]];
  }));
  const files = (await readdir(zcodeRoles)).filter((name) => name.endsWith('.md')).sort();
  assert.equal(files.length, 5);
  for (const file of files) {
    const source = await readFile(path.join(zcodeRoles, file));
    assert.equal(entries.get(file), normalizedHash(source), `zcode manifest hash mismatch: ${file}`);
    const text = source.toString('utf8');
    const frontmatterEnd = text.indexOf('\n---', 3);
    assert.ok(frontmatterEnd > 0, `zcode agent frontmatter unterminated: ${file}`);
    const frontmatter = text.slice(0, frontmatterEnd);
    for (const key of ['name', 'description', 'model', 'thoughtLevel']) assert.match(frontmatter, new RegExp(`^${key}:`, 'm'));
    const expected = expectedAllocation[file];
    assert.ok(expected, `unexpected zcode agent file: ${file}`);
    assert.match(frontmatter, new RegExp(`^model: ${expected.model.replace(/\./g, '\\.')}$`, 'm'), `model allocation mismatch: ${file}`);
    assert.match(frontmatter, new RegExp(`^thoughtLevel: ${expected.thoughtLevel}$`, 'm'), `thoughtLevel allocation mismatch: ${file}`);
    assert.match(frontmatter, new RegExp(`^name: ${path.basename(file, '.md').replace(/\./g, '\\.')}$`, 'm'));
  }
  const lowBody = await readFile(path.join(zcodeRoles, 'glm_5.3_flash_low.md'), 'utf8');
  assert.match(lowBody, /建议升级到 `glm_5\.3_flash_high` 取证/);
});

test('zcode sources do not leak codex placeholders or model ids', async () => {
  const files = [zcodeAgents, zcodeDocsReadme, zcodeSkill, ...((await readdir(zcodeRoles)).filter((name) => name.endsWith('.md')).map((name) => path.join(zcodeRoles, name)))];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    assert.doesNotMatch(text, /CODEX_HOME|gpt-5\.6|avsp_/, `codex leakage in: ${file}`);
  }
});

test('merged installer sources register the zcode client with transactional state', async () => {
  const text = await readFile(zcodePosixInstaller, 'utf8');
  assert.match(text, /client_label=ZCode/);
  assert.match(text, /home_env=ZCODE_HOME/);
  assert.match(text, /default_home=\.zcode/);
  assert.match(text, /placeholder=ZCODE_HOME/);
  assert.match(text, /client_label=Codex/);
  assert.match(text, /placeholder=CODEX_HOME/);
  assert.match(text, /sed "s\|<\$\{placeholder\}>\|\$escaped_home\|g;/);
  assert.match(text, /mark_state backed-up/);
  assert.match(text, /mark_state install-started/);
});

test('PowerShell installer has no compatibility or legacy-removal surface', async () => {
  const text = await readFile(powerInstaller, 'utf8');
  assert.doesNotMatch(text, /Get-LegacyPluginState|Remove-LegacyPlugins|workflow-controller|agnets-workflow|plugin remove/);
  assert.match(text, /Expand-Placeholders/);
});

test('POSIX installer has no compatibility or legacy-removal surface', async () => {
  const text = await readFile(posixInstaller, 'utf8');
  assert.doesNotMatch(text, /get_legacy_plugin_state|remove_legacy_plugins|workflow-controller|agnets-workflow|plugin remove/);
  assert.match(text, /source_model_provider_settings=/);
});

test('direct ripgrep release examples verify SHA-256 before extraction', async () => {
  const text = await readFile(ripgrepDoc, 'utf8');
  const windows = text.slice(text.indexOf('## Windows'), text.indexOf('## macOS'));
  const macos = text.slice(text.indexOf('## macOS'), text.indexOf('## Linux'));
  const linux = text.slice(text.indexOf('## Linux'));
  const assertBefore = (section, required, extraction) => {
    const requiredIndex = section.indexOf(required);
    const extractionIndex = section.indexOf(extraction);
    assert.notEqual(requiredIndex, -1, `missing checksum step: ${required}`);
    assert.notEqual(extractionIndex, -1, `missing extraction step: ${extraction}`);
    assert.ok(requiredIndex < extractionIndex, `${required} must run before ${extraction}`);
  };
  assertBefore(windows, '$checksumAsset = "$asset.sha256"', 'Expand-Archive');
  assertBefore(windows, 'Get-FileHash', 'Expand-Archive');
  assertBefore(macos, 'shasum -a 256', 'tar -xzf');
  assertBefore(linux, 'sha256sum', 'tar -xzf');
  assertBefore(linux, 'shasum', 'tar -xzf');
});

test('PowerShell installer deploys the standalone skill into an isolated nested home', { skip: process.platform !== 'win32' }, async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'codex-powershell-contract-'));
  const codexHome = path.join(root, 'missing', 'nested', '.codex');
  try {
    await mkdir(path.dirname(codexHome), { recursive: true });
    await mkdir(codexHome, { recursive: true });
    await writeFile(path.join(codexHome, 'config.toml'), 'keep_me = "untouched"\n"custom.setting" = "root quoted"\nmodel = "old"\n\n[desktop.open-in-target-preferences.perPath]\n"/Users/example/project" = "cursor"\n"part=key" = "equals"\n\n[tui.model_availability_nux]\n"gpt-5.5" = true\n\n[model_providers.local]\nname = "local"\nrequest_max_retries = 1\nstream_max_retries = 2\nstream_idle_timeout_ms = 3\nwebsocket_connect_timeout_ms = 4\n\n[agents]\nmax_threads = 1\nmax_depth = 1\n\n[features]\ngoals = false\n\n' + bracketedTables);
    const result = await runResult('pwsh.exe', ['-NoLogo', '-NoProfile', '-File', powerInstaller, '-Client', 'codex'], {
      env: { ...process.env, CODEX_HOME: codexHome },
    });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    const installed = await readFile(path.join(codexHome, 'skills', 'orchestrate-model-workflow', 'SKILL.md'), 'utf8');
    assert.match(installed, /^---\r?\nname: orchestrate-model-workflow\r?\n/);
    await assertSharedSkillsDeployed(path.join(codexHome, 'skills'));
    const agents = await readFile(path.join(codexHome, 'AGENTS.md'), 'utf8');
    assert.doesNotMatch(agents, /<CODEX_HOME>|\$CODEX_HOME/);
    assert.match(agents, /codex-powershell-contract-/i);
    const config = await readFile(path.join(codexHome, 'config.toml'), 'utf8');
    assert.match(config, /keep_me = "untouched"/);
    assert.match(config, /"custom\.setting" = "root quoted"/);
    assert.match(config, /"\/Users\/example\/project" = "cursor"/);
    assert.match(config, /"part=key" = "equals"/);
    assert.match(config, /"gpt-5\.5" = true/);
    assert.match(config, /\[model_providers\.local\][\s\S]*request_max_retries = 120[\s\S]*stream_max_retries = 120[\s\S]*stream_idle_timeout_ms = 300000[\s\S]*websocket_connect_timeout_ms = 15000/);
    assert.match(config, /\[hooks\.state\."browser@openai-bundled:plugin\.json#hooks\[0\]:stop:0:0"\]\r?\nenabled = true/);
    assert.match(config, /\[\[skills\."configured\[0\]#example"\]\]\r?\npath = "local"/);
    assert.match(config, /\[model_providers\."local\[0\]#example"\][\s\S]*request_max_retries = 120[\s\S]*websocket_connect_timeout_ms = 15000/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('PowerShell installer rejects unsafe non-bare TOML keys', { skip: process.platform !== 'win32' }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'codex-powershell-unsafe-toml-'));
  const codexHome = path.join(root, 'nested', '.codex');
  try {
    await mkdir(codexHome, { recursive: true });
    await writeFile(path.join(codexHome, 'config.toml'), '[agents]\n"max_threads" = 1\n');
    const result = await runResult('pwsh.exe', ['-NoLogo', '-NoProfile', '-File', powerInstaller, '-Client', 'codex'], {
      env: { ...process.env, CODEX_HOME: codexHome },
    });
    assert.notEqual(result.code, 0, result.stdout);
    assert.match(result.stdout + '\n' + result.stderr, /Quoted TOML key aliases a managed key/i);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('PowerShell installer rejects non-scalar Unicode escapes in quoted TOML keys', { skip: process.platform !== 'win32' }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'codex-powershell-invalid-unicode-'));
  const codexHome = path.join(root, 'nested', '.codex');
  try {
    await mkdir(codexHome, { recursive: true });
    await writeFile(path.join(codexHome, 'config.toml'), '[custom]\n"\\uD800" = true\n');
    const result = await runResult('pwsh.exe', ['-NoLogo', '-NoProfile', '-File', powerInstaller, '-Client', 'codex'], {
      env: { ...process.env, CODEX_HOME: codexHome },
    });
    assert.notEqual(result.code, 0, result.stdout);
    assert.match(result.stdout + '\n' + result.stderr, /Unsupported TOML key syntax/i);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('PowerShell installer rejects a table header with trailing syntax', { skip: process.platform !== 'win32' }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'codex-powershell-invalid-header-'));
  const codexHome = path.join(root, 'nested', '.codex');
  try {
    await mkdir(codexHome, { recursive: true });
    await writeFile(path.join(codexHome, 'config.toml'), '[hooks.state."quoted[0]"] trailing\nenabled = true\n');
    const result = await runResult('pwsh.exe', ['-NoLogo', '-NoProfile', '-File', powerInstaller, '-Client', 'codex'], {
      env: { ...process.env, CODEX_HOME: codexHome },
    });
    assert.notEqual(result.code, 0, result.stdout);
    assert.match(result.stdout + '\n' + result.stderr, /Unsupported TOML table header/i);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX installer deploys a fresh standalone home without legacy prerequisites', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.codex-posix-contract-'));
  const codexHome = path.join(root, 'missing', 'nested', '.codex');
  try {
    const result = await runResult(shell, ['install.sh', 'codex'], {
      cwd: repository,
      env: { ...process.env, CODEX_HOME: posixHome(codexHome) },
    });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    const installed = await readFile(path.join(codexHome, 'skills', 'orchestrate-model-workflow', 'SKILL.md'), 'utf8');
    assert.match(installed, /^---\nname: orchestrate-model-workflow\n/);
    await assertSharedSkillsDeployed(path.join(codexHome, 'skills'));
    const agents = await readFile(path.join(codexHome, 'AGENTS.md'), 'utf8');
    assert.doesNotMatch(agents, /<CODEX_HOME>|\$CODEX_HOME/);
    const config = await readFile(path.join(codexHome, 'config.toml'), 'utf8');
    assert.match(config, /^model = "gpt-6\.1-sol"/m);
    assert.match(config, /\[features\]\ngoals = true/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX installer preserves safe quoted TOML keys', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.codex-posix-quoted-contract-'));
  const codexHome = path.join(root, 'nested', '.codex');
  try {
    await mkdir(codexHome, { recursive: true });
    await writeFile(path.join(codexHome, 'config.toml'), 'keep_me = "untouched"\n"custom.setting" = "root quoted"\nmodel = "old"\n\n[desktop.open-in-target-preferences.perPath]\n"/Users/example/project" = "cursor"\n"part=key" = "equals"\n\n[tui.model_availability_nux]\n"gpt-5.5" = true\n\n[model_providers.local]\nname = "local"\nrequest_max_retries = 1\nstream_max_retries = 2\nstream_idle_timeout_ms = 3\nwebsocket_connect_timeout_ms = 4\n\n[agents]\nmax_threads = 1\nmax_depth = 1\n\n[features]\ngoals = false\n\n' + bracketedTables);
    const result = await runResult(shell, ['install.sh', 'codex'], {
      cwd: repository,
      env: { ...process.env, CODEX_HOME: posixHome(codexHome) },
    });
    assert.equal(result.code, 0, result.stdout + '\n' + result.stderr);
    const config = await readFile(path.join(codexHome, 'config.toml'), 'utf8');
    assert.match(config, /"custom\.setting" = "root quoted"/);
    assert.match(config, /"\/Users\/example\/project" = "cursor"/);
    assert.match(config, /"part=key" = "equals"/);
    assert.match(config, /"gpt-5\.5" = true/);
    assert.match(config, /^model = "gpt-6\.1-sol"/m);
    assert.match(config, /\[hooks\.state\."browser@openai-bundled:plugin\.json#hooks\[0\]:stop:0:0"\]\nenabled = true/);
    assert.match(config, /\[\[skills\."configured\[0\]#example"\]\]\npath = "local"/);
    assert.match(config, /\[model_providers\."local\[0\]#example"\][\s\S]*request_max_retries = 120[\s\S]*websocket_connect_timeout_ms = 15000/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX installer rejects unsafe non-bare TOML keys', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.codex-posix-unsafe-toml-'));
  const codexHome = path.join(root, 'nested', '.codex');
  try {
    await mkdir(codexHome, { recursive: true });
    await writeFile(path.join(codexHome, 'config.toml'), '[agents]\n"max_threads" = 1\n');
    const result = await runResult(shell, ['install.sh', 'codex'], {
      cwd: repository,
      env: { ...process.env, CODEX_HOME: posixHome(codexHome) },
    });
    assert.notEqual(result.code, 0, result.stdout);
    assert.match(result.stdout + '\n' + result.stderr, /unsupported TOML syntax for safe merge: quoted key aliases a managed key/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX installer rejects non-scalar Unicode escapes in quoted TOML keys', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.codex-posix-invalid-unicode-'));
  const codexHome = path.join(root, 'nested', '.codex');
  try {
    await mkdir(codexHome, { recursive: true });
    await writeFile(path.join(codexHome, 'config.toml'), '[custom]\n"\\uD800" = true\n');
    const result = await runResult(shell, ['install.sh', 'codex'], {
      cwd: repository,
      env: { ...process.env, CODEX_HOME: posixHome(codexHome) },
    });
    assert.notEqual(result.code, 0, result.stdout);
    assert.match(result.stdout + '\n' + result.stderr, /unsupported TOML syntax for safe merge: unsupported key syntax/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX installer rejects a table header with trailing syntax', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.codex-posix-invalid-header-'));
  const codexHome = path.join(root, 'nested', '.codex');
  try {
    await mkdir(codexHome, { recursive: true });
    await writeFile(path.join(codexHome, 'config.toml'), '[hooks.state."quoted[0]"] trailing\nenabled = true\n');
    const result = await runResult(shell, ['install.sh', 'codex'], {
      cwd: repository,
      env: { ...process.env, CODEX_HOME: posixHome(codexHome) },
    });
    assert.notEqual(result.code, 0, result.stdout);
    assert.match(result.stdout + '\n' + result.stderr, /unsupported TOML syntax for safe merge: ambiguous table header/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX installer normalizes parent segments without rejecting a safe explicit target', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.codex-posix-normalized-home-'));
  const cwd = path.join(root, 'workspace');
  const codexHome = path.join(cwd, 'target', '.codex');
  try {
    await mkdir(cwd, { recursive: true });
    const result = await runResult(shell, [posixInstaller, 'codex'], {
      cwd,
      env: { ...process.env, CODEX_HOME: 'unused/../target/.codex' },
    });
    assert.equal(result.code, 0, result.stdout + '\n' + result.stderr);
    const reportedHome = result.stdout.match(/Codex configuration installed in: (\S+)/)?.[1] ?? '';
    const styleInsensitive = (value) => value.replaceAll('\\', '/').replace(/^([A-Za-z]):/, '/$1').toLowerCase();
    assert.equal(styleInsensitive(reportedHome), styleInsensitive(codexHome), result.stdout);
    assert.match(await readFile(path.join(codexHome, 'AGENTS.md'), 'utf8'), /保持正常语义/);
    assert.equal(await readdir(path.join(cwd, 'unused')).catch(() => null), null);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX installer rejects paths that normalize to the filesystem root before writing', { skip: process.platform === 'win32' }, async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.codex-posix-root-alias-'));
  const fakeBin = path.join(root, 'bin');
  const blockedMkdir = path.join(fakeBin, 'mkdir');
  const relativeRoot = path.relative(repository, path.parse(repository).root).split(path.sep).join('/');
  try {
    await mkdir(fakeBin, { recursive: true });
    await writeFile(blockedMkdir, '#!/bin/sh\nprintf "%s\\n" "unexpected mkdir: $*" >&2\nexit 99\n', { mode: 0o755 });
    for (const value of ['/.', '/..', '/../../', relativeRoot]) {
      const result = await runResult(shell, [posixInstaller, 'codex'], {
        cwd: repository,
        env: { ...process.env, CODEX_HOME: value, PATH: `${fakeBin}${path.delimiter}${process.env.PATH ?? ''}` },
      });
      assert.notEqual(result.code, 0, `installer unexpectedly accepted root alias: ${value}`);
      assert.match(result.stdout + '\n' + result.stderr, /Refusing unsafe Codex home: \/$/m);
      assert.doesNotMatch(result.stderr, /unexpected mkdir/);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('installer sources statically enforce target boundaries and transactional state', async () => {
  const text = await readFile(posixInstaller, 'utf8');
  const normalizationIndex = text.indexOf('client_home=$(normalize_absolute_path "$raw_home")');
  const parentCreationIndex = text.indexOf('mkdir -p "$(dirname -- "$client_home")"');
  assert.notEqual(normalizationIndex, -1);
  assert.notEqual(parentCreationIndex, -1);
  assert.ok(normalizationIndex < parentCreationIndex);
  assert.match(text, /case "\$client_home" in \/\|\.\) die "Refusing unsafe \$client_label home:/);
  assert.match(text, /script_dir=\$\(CDPATH= cd --/);
  assert.match(text, /source_model_provider_settings=/);
  assert.match(text, /sed "s\|<\$\{placeholder\}>\|\$escaped_home\|g;/);
  assert.match(text, /mark_state backed-up/);
  assert.match(text, /mark_state install-started/);
  assert.match(text, /assert_directory_container "\$client_home\/backups"/);
});

test('PowerShell zcode installer composes shared and zcode sources and leaves unmanaged state untouched', { skip: process.platform !== 'win32' }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'zcode-powershell-contract-'));
  const zcodeHome = path.join(root, 'missing', 'nested', '.zcode');
  try {
    await mkdir(zcodeHome, { recursive: true });
    await mkdir(path.join(zcodeHome, 'cli'), { recursive: true });
    await writeFile(path.join(zcodeHome, 'cli', 'config.json'), '{"keep":"me"}\n');
    const result = await runResult('pwsh.exe', ['-NoLogo', '-NoProfile', '-File', powerInstaller, '-Client', 'zcode'], {
      env: { ...process.env, ZCODE_HOME: zcodeHome },
    });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    const agents = await readFile(path.join(zcodeHome, 'AGENTS.md'), 'utf8');
    assert.doesNotMatch(agents, /<ZCODE_HOME>|\$ZCODE_HOME/);
    assert.match(agents, /zcode-powershell-contract-/i);
    const installedSkill = await readFile(path.join(zcodeHome, 'skills', 'orchestrate-model-workflow', 'SKILL.md'), 'utf8');
    assert.match(installedSkill, /^---\r?\nname: orchestrate-model-workflow\r?\n/);
    assert.doesNotMatch(installedSkill, /<ZCODE_HOME>/);
    const agentFiles = (await readdir(path.join(zcodeHome, 'agents'))).filter((name) => name.endsWith('.md'));
    for (const role of zcodeRoleNames) assert.ok(agentFiles.includes(`${role}.md`), `missing flat agent: ${role}.md`);
    assert.equal(agentFiles.filter((name) => zcodeRoleNames.includes(name.slice(0, -3))).length, 5);
    const docsReadme = await readFile(path.join(zcodeHome, 'docs', 'README.md'), 'utf8');
    assert.match(docsReadme, /ZCode 全局参考文档/);
    const systemDocs = await readdir(path.join(zcodeHome, 'docs', 'system'));
    for (const expected of ['README.md', 'windows.md', 'rg.md', 'ssh.md', 'linux.md', 'macos.md', '跨系统操作示例.md']) {
      assert.ok(systemDocs.includes(expected), `missing shared system doc: ${expected}`);
    }
    await assertSharedSkillsDeployed(path.join(zcodeHome, 'skills'));
    const cliConfig = await readFile(path.join(zcodeHome, 'cli', 'config.json'), 'utf8');
    assert.match(cliConfig, /"keep": ?"me"/);
    assert.equal(await readdir(path.join(zcodeHome, 'skills')).then((names) => names.length), 4);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX zcode installer deploys a fresh home without codex configuration', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.zcode-posix-contract-'));
  const zcodeHome = path.join(root, 'missing', 'nested', '.zcode');
  try {
    const result = await runResult(shell, ['install.sh', 'zcode'], {
      cwd: repository,
      env: { ...process.env, ZCODE_HOME: posixHome(zcodeHome) },
    });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    const agents = await readFile(path.join(zcodeHome, 'AGENTS.md'), 'utf8');
    assert.doesNotMatch(agents, /<ZCODE_HOME>|\$ZCODE_HOME/);
    const installedSkill = await readFile(path.join(zcodeHome, 'skills', 'orchestrate-model-workflow', 'SKILL.md'), 'utf8');
    assert.match(installedSkill, /^---\nname: orchestrate-model-workflow\n/);
    assert.doesNotMatch(installedSkill, /<ZCODE_HOME>/);
    await assertSharedSkillsDeployed(path.join(zcodeHome, 'skills'));
    const agentFiles = (await readdir(path.join(zcodeHome, 'agents'))).filter((name) => name.endsWith('.md'));
    for (const role of zcodeRoleNames) assert.ok(agentFiles.includes(`${role}.md`), `missing flat agent: ${role}.md`);
    assert.equal(agentFiles.filter((name) => zcodeRoleNames.includes(name.slice(0, -3))).length, 5);
    const systemDocs = await readdir(path.join(zcodeHome, 'docs', 'system'));
    for (const expected of ['README.md', 'windows.md', 'rg.md', 'ssh.md', 'linux.md', 'macos.md', '跨系统操作示例.md']) {
      assert.ok(systemDocs.includes(expected), `missing shared system doc: ${expected}`);
    }
    assert.equal(await readFile(path.join(zcodeHome, 'config.toml'), 'utf8').then(() => true, () => false), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('merged POSIX installer requires an explicit client when stdin is not interactive', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const result = await runResult(shell, ['install.sh'], { cwd: repository });
  assert.notEqual(result.code, 0, result.stdout);
  assert.match(result.stdout + '\n' + result.stderr, /No client specified\. Usage: sh install\.sh <codex\|zcode\|opencode\|dsh\|all>/);
});

test('merged POSIX installer rejects unknown clients', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const result = await runResult(shell, ['install.sh', 'unknown-client'], { cwd: repository });
  assert.notEqual(result.code, 0, result.stdout);
  assert.match(result.stdout + '\n' + result.stderr, /Unknown client: unknown-client/);
});

test('merged PowerShell installer requires an explicit client when input is redirected', { skip: process.platform !== 'win32' }, async () => {
  const result = await runResult('pwsh.exe', ['-NoLogo', '-NoProfile', '-File', powerInstaller], { cwd: repository });
  assert.notEqual(result.code, 0, result.stdout);
  assert.match(result.stdout + '\n' + result.stderr, /No client specified\. Usage: \.\\install\.ps1 -Client <codex\|zcode\|opencode\|dsh\|all>/);
});

const opencodeRolesDir = path.join(repository, 'opencode-global-config', 'agents', 'ai-vibecode-superpower');
const opencodeManifestFile = path.join(repository, 'opencode-global-config', 'agents', 'ai-vibecode-superpower.sha256');
const opencodeRoleNames = [
  'deepseek_v4_flash_luna_high', 'deepseek_v4_flash_luna_xhigh',
  'deepseek_v4_flash_luna_high_executor', 'deepseek_v4_flash_luna_xhigh_executor',
  'deepseek_v4_pro_terra_high', 'deepseek_v4_pro_terra_xhigh', 'deepseek_v4_pro_terra_xhigh_readonly',
  'deepseek_v4_pro_terra_low_readonly', 'deepseek_v4_pro_terra_medium_readonly',
  'deepseek_v4_pro_sol_high', 'deepseek_v4_pro_sol_xhigh', 'deepseek_v4_pro_sol_max'
];

test('opencode workflow skill variant keeps the stages and references deepseek roles without host leakage', async () => {
  const text = await readFile(path.join(repository, 'opencode-global-config', 'skills', 'orchestrate-model-workflow', 'SKILL.md'), 'utf8');
  assert.match(text, /^---\r?\nname: orchestrate-model-workflow\r?\n/);
  for (const stage of ['Explore', 'Plan', 'Work', 'Critique', 'Promote']) assert.match(text, new RegExp(`\\b${stage}\\b`));
  for (const role of opencodeRoleNames) assert.match(text, new RegExp(`\\b${role.replace(/\./g, '\\.')}\\b`));
  assert.match(text, /subagent_type/);
  assert.match(text, /<OPENCODE_HOME>/);
  assert.match(text, /模型_版本_类型_思考档/);
  assert.match(text, /默认并行优先/);
  assert.match(text, /fallback 仅对本次派发生效，是临时且可重新评估的选择/);
  assert.match(text, /不得把写入任务派给只读角色/);
  assert.match(text, /风险与回滚、验收、验证、停止条件/);
  assert.match(text, /12 个角色统一运行 `opencode-go\/deepseek-v4\.1-flash`/);
  assert.match(text, /只接受 `low` \/ `high` \/ `max` 三档/);
  assert.match(text, /子代理分发最多 1 层/);
  for (const forbidden of ['CODEX_HOME', 'ZCODE_HOME', 'gpt-5\\.6', 'glm_5\\.3', 'sandbox_mode', 'avsp_']) assert.doesNotMatch(text, new RegExp(forbidden));
});

test('all twelve managed opencode agents stay hash-addressed with deepseek model routing frontmatter', async () => {
  const expectedAllocation = {
    'deepseek_v4_flash_luna_high.md': { model: 'opencode-go/deepseek-v4.1-flash', effort: 'low' },
    'deepseek_v4_flash_luna_xhigh.md': { model: 'opencode-go/deepseek-v4.1-flash', effort: 'high' },
    'deepseek_v4_flash_luna_high_executor.md': { model: 'opencode-go/deepseek-v4.1-flash', effort: 'low' },
    'deepseek_v4_flash_luna_xhigh_executor.md': { model: 'opencode-go/deepseek-v4.1-flash', effort: 'high' },
    'deepseek_v4_pro_terra_high.md': { model: 'opencode-go/deepseek-v4.1-flash', effort: 'high' },
    'deepseek_v4_pro_terra_xhigh.md': { model: 'opencode-go/deepseek-v4.1-flash', effort: 'high' },
    'deepseek_v4_pro_terra_xhigh_readonly.md': { model: 'opencode-go/deepseek-v4.1-flash', effort: 'max' },
    'deepseek_v4_pro_terra_low_readonly.md': { model: 'opencode-go/deepseek-v4.1-flash', effort: 'low' },
    'deepseek_v4_pro_terra_medium_readonly.md': { model: 'opencode-go/deepseek-v4.1-flash', effort: 'high' },
    'deepseek_v4_pro_sol_high.md': { model: 'opencode-go/deepseek-v4.1-flash', effort: 'high' },
    'deepseek_v4_pro_sol_xhigh.md': { model: 'opencode-go/deepseek-v4.1-flash', effort: 'max' },
    'deepseek_v4_pro_sol_max.md': { model: 'opencode-go/deepseek-v4.1-flash', effort: 'max' }
  };
  const writerRoles = new Set(['deepseek_v4_flash_luna_high_executor', 'deepseek_v4_flash_luna_xhigh_executor', 'deepseek_v4_pro_terra_high']);
  const lines = (await readFile(opencodeManifestFile, 'utf8')).trim().split(/\r?\n/);
  assert.equal(lines.length, 12);
  const entries = new Map(lines.map((line) => {
    const match = line.trim().match(/^([0-9a-f]{64})\s+([^\s]+)$/);
    assert.ok(match, `invalid opencode manifest line: ${line}`);
    return [match[2], match[1]];
  }));
  const files = (await readdir(opencodeRolesDir)).filter((name) => name.endsWith('.md')).sort();
  assert.equal(files.length, 12);
  const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const file of files) {
    const source = await readFile(path.join(opencodeRolesDir, file));
    assert.equal(entries.get(file), normalizedHash(source), `opencode manifest hash mismatch: ${file}`);
    const text = source.toString('utf8');
    const frontmatterEnd = text.indexOf('\n---', 3);
    assert.ok(frontmatterEnd > 0, `opencode agent frontmatter unterminated: ${file}`);
    const frontmatter = text.slice(0, frontmatterEnd);
    for (const key of ['name', 'description', 'mode', 'model']) assert.match(frontmatter, new RegExp(`^${key}:`, 'm'));
    assert.match(frontmatter, /^options\s*:\s*$/m);
    assert.match(frontmatter, /^\s+reasoningEffort:/m);
    const expected = expectedAllocation[file];
    assert.ok(expected, `unexpected opencode agent file: ${file}`);
    assert.match(frontmatter, new RegExp(`^model: ${escape(expected.model)}$`, 'm'), `model allocation mismatch: ${file}`);
    assert.match(frontmatter, new RegExp(`^\\s+reasoningEffort: ${expected.effort}$`, 'm'), `reasoningEffort allocation mismatch: ${file}`);
    assert.match(frontmatter, new RegExp(`^name: ${path.basename(file, '.md').replace(/\./g, '\\.')}$`, 'm'));
    const basename = path.basename(file, '.md');
    if (writerRoles.has(basename)) {
      assert.doesNotMatch(frontmatter, /permission:/, `writer role should not be read-only: ${file}`);
    } else {
      assert.match(frontmatter, /permission:\s*edit:\s*deny/m, `read-only role missing permission.edit deny: ${file}`);
    }
  }
});

test('opencode sources do not leak other hosts placeholders or model ids', async () => {
  const files = [
    path.join(repository, 'opencode-global-config', 'AGENTS.md'),
    path.join(repository, 'opencode-global-config', 'docs', 'README.md'),
    path.join(repository, 'opencode-global-config', 'README.md'),
    path.join(repository, 'opencode-global-config', 'skills', 'orchestrate-model-workflow', 'SKILL.md'),
    path.join(repository, 'opencode-global-config', 'skills', 'agent-toolchain', 'SKILL.md'),
    ...((await readdir(opencodeRolesDir)).filter((name) => name.endsWith('.md')).map((name) => path.join(opencodeRolesDir, name)))
  ];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    for (const forbidden of ['CODEX_HOME', 'ZCODE_HOME', 'gpt-5\\.6', 'glm_5\\.3', 'avsp_', 'sandbox_mode']) assert.doesNotMatch(text, new RegExp(forbidden), `host leakage in: ${file}`);
  }
});

test('dsh workflow skill variant keeps the stages and references the shared deepseek model and effort tiers without host leakage', async () => {
  const text = await readFile(path.join(repository, 'dsh-global-config', 'skills', 'orchestrate-model-workflow', 'SKILL.md'), 'utf8');
  assert.match(text, /^---\r?\nname: orchestrate-model-workflow\r?\n/);
  for (const stage of ['Explore', 'Plan', 'Work', 'Critique', 'Promote']) assert.match(text, new RegExp(`\\b${stage}\\b`));
  for (const role of opencodeRoleNames) assert.match(text, new RegExp(`\\b${role.replace(/\./g, '\\.')}\\b`));
  assert.match(text, /deepseek-v4\.1-flash/);
  assert.match(text, /reasoningEfforts/);
  assert.match(text, /模型_版本_类型_思考档/);
  assert.match(text, /默认并行优先/);
  assert.match(text, /替代仅对本次派发生效，是临时且可重新评估的选择/);
  assert.match(text, /不得把写入任务派给只读角色/);
  assert.match(text, /not allowed for this Session/);
  assert.match(text, /子代理分发最多 1 层/);
  assert.doesNotMatch(text, /subagent_type/);
  for (const forbidden of ['CODEX_HOME', 'ZCODE_HOME', 'OPENCODE_HOME', 'gpt-5\\.6', 'glm_5\\.3', 'sandbox_mode', 'avsp_']) assert.doesNotMatch(text, new RegExp(forbidden));
});

test('dsh sources do not leak other hosts placeholders or model ids', async () => {
  const files = [
    path.join(repository, 'dsh-global-config', 'AGENTS.md'),
    path.join(repository, 'dsh-global-config', 'docs', 'README.md'),
    path.join(repository, 'dsh-global-config', 'README.md'),
    path.join(repository, 'dsh-global-config', 'skills', 'orchestrate-model-workflow', 'SKILL.md')
  ];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    for (const forbidden of ['CODEX_HOME', 'ZCODE_HOME', 'OPENCODE_HOME', 'gpt-5\\.6', 'glm_5\\.3', 'avsp_']) assert.doesNotMatch(text, new RegExp(forbidden), `host leakage in: ${file}`);
  }
});

test('merged installers statically register the opencode and dsh clients', async () => {
  const sh = await readFile(posixInstaller, 'utf8');
  for (const pattern of [
    'roles_install=flat', 'roles_dir_rel=agents', 'legacy_dir_matches_manifest', 'agent_manifest_names',
    'client_label=opencode', 'home_env=OPENCODE_HOME', 'default_home=\\.config/opencode',
    'placeholder=OPENCODE_HOME', 'role_kind=md_opencode', 'expected_roles=12',
    'config_mode=opencode-json', 'roles_install=files', 'roles_dir_rel=agent',
    'client_label=dsh', 'home_env=DSH_HOME', 'role_kind=none',
    'config_mode=dsh-probe', 'roles_install=none', 'command -v dsh'
  ]) assert.match(sh, new RegExp(pattern));
  const ps = await readFile(powerInstaller, 'utf8');
  for (const pattern of [
    "RolesInstall = 'flat'", "RolesRel = 'agents'", "Test-LegacyAgentDir", "Get-ManagedAgentNames",
    "RoleKind = 'mdopencode'", "ConfigMode = 'opencode-json'", "RolesInstall = 'files'", "RolesRel = 'agent'",
    "RoleKind = 'none'", "ConfigMode = 'dsh-probe'", "RolesInstall = 'none'",
    "Get-Command dsh"
  ]) assert.match(ps, new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('POSIX opencode installer deploys a fresh home with staged agents and placeholder expansion', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.opencode-posix-contract-'));
  const opencodeHome = path.join(root, '.config', 'opencode');
  try {
    const result = await runResult(shell, ['install.sh', 'opencode'], {
      cwd: repository,
      env: { ...process.env, OPENCODE_HOME: posixHome(opencodeHome) },
    });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    const agents = await readFile(path.join(opencodeHome, 'AGENTS.md'), 'utf8');
    assert.doesNotMatch(agents, /<OPENCODE_HOME>|\$OPENCODE_HOME/);
    assert.notEqual(agents.indexOf(path.relative(repository, opencodeHome).split(path.sep).join('/')), -1);
    const installedSkill = await readFile(path.join(opencodeHome, 'skills', 'orchestrate-model-workflow', 'SKILL.md'), 'utf8');
    assert.match(installedSkill, /^---\nname: orchestrate-model-workflow\n/);
    assert.doesNotMatch(installedSkill, /<OPENCODE_HOME>/);
    const agentFiles = (await readdir(path.join(opencodeHome, 'agent'))).filter((name) => name.endsWith('.md'));
    assert.equal(agentFiles.length, 12);
    const systemDocs = await readdir(path.join(opencodeHome, 'docs', 'system'));
    for (const expected of ['README.md', 'linux.md', 'macos.md', 'windows.md', 'rg.md', 'ssh.md', '跨系统操作示例.md']) {
      assert.ok(systemDocs.includes(expected), `missing shared system doc: ${expected}`);
    }
    assert.match(await readFile(path.join(opencodeHome, 'opencode.json'), 'utf8'), /opencode-go\/deepseek-v4\.1-flash/);
    assert.equal(await readFile(path.join(opencodeHome, 'config.toml'), 'utf8').then(() => true, () => false), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX dsh installer deploys the workflow skill and probes settings.yaml read-only', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.dsh-posix-contract-'));
  const fakeBin = path.join(root, 'bin');
  const dshHome = path.join(root, '.dsh');
  try {
    await mkdir(fakeBin, { recursive: true });
    await writeFile(path.join(fakeBin, 'dsh'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    await mkdir(dshHome, { recursive: true });
    const settings = 'providers:\n  qpt:\n    models:\n      - id: deepseek-v4.1-flash\n        reasoningEfforts: { off: null, low: low, high: high, max: max }\n';
    await writeFile(path.join(dshHome, 'settings.yaml'), settings);
    const result = await runResult(shell, ['install.sh', 'dsh'], {
      cwd: repository,
      env: { ...process.env, PATH: `${fakeBin}${path.delimiter}${process.env.PATH ?? ''}`, DSH_HOME: posixHome(dshHome) },
    });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout + '\n' + result.stderr, /分层可用/);
    const installedSkill = await readFile(path.join(dshHome, 'skills', 'orchestrate-model-workflow', 'SKILL.md'), 'utf8');
    assert.match(installedSkill, /^---\nname: orchestrate-model-workflow\n/);
    assert.doesNotMatch(installedSkill, /<DSH_HOME>/);
    const agents = await readFile(path.join(dshHome, 'AGENTS.md'), 'utf8');
    assert.doesNotMatch(agents, /<DSH_HOME>|\$DSH_HOME/);
    assert.equal(await readFile(path.join(dshHome, 'settings.yaml'), 'utf8'), settings);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX dsh installer detects the deepseek flash tier in a profile patch and names the provider', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.dsh-patch-contract-'));
  const fakeBin = path.join(root, 'bin');
  const dshHome = path.join(root, '.dsh');
  const patchPath = path.join(dshHome, 'profiles', 'web', 'cordis.patch.yml');
  try {
    await mkdir(fakeBin, { recursive: true });
    await writeFile(path.join(fakeBin, 'dsh'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    await mkdir(path.dirname(patchPath), { recursive: true });
    const patch = [
      '- id: llm-pi-ai',
      '  config:',
      '    providers:',
      '      duocai-deepseek:',
      '        displayName: Duocai',
      '        models:',
      '          - id: deepseek-v4.1-flash',
      '            reasoningEfforts: { off: null, low: low, high: high, max: max }',
      ''
    ].join('\n');
    await writeFile(patchPath, patch);
    const result = await runResult(shell, ['install.sh', 'dsh'], {
      cwd: repository,
      env: { ...process.env, PATH: `${fakeBin}${path.delimiter}${process.env.PATH ?? ''}`, DSH_HOME: posixHome(dshHome) },
    });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /分层可用/);
    assert.match(output, /duocai-deepseek/);
    assert.equal(await readFile(patchPath, 'utf8'), patch);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX zcode installer flattens a legacy managed agent directory into the backup', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.zcode-legacy-contract-'));
  const zcodeHome = path.join(root, '.zcode');
  const legacyDir = path.join(zcodeHome, 'agents', 'ai-vibecode-superpower');
  try {
    await mkdir(legacyDir, { recursive: true });
    for (const role of zcodeRoleNames) {
      await writeFile(path.join(legacyDir, `${role}.md`), await readFile(path.join(zcodeRoles, `${role}.md`), 'utf8'));
    }
    const result = await runResult(shell, ['install.sh', 'zcode'], {
      cwd: repository,
      env: { ...process.env, ZCODE_HOME: posixHome(zcodeHome) },
    });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    const agentEntries = await readdir(path.join(zcodeHome, 'agents'), { withFileTypes: true });
    const flatAgents = agentEntries.filter((entry) => entry.isFile() && entry.name.endsWith('.md')).map((entry) => entry.name).sort();
    assert.deepEqual(flatAgents, zcodeRoleNames.map((role) => `${role}.md`).sort());
    assert.equal(agentEntries.filter((entry) => entry.isDirectory()).length, 0, 'legacy agent subdirectory should be removed');
    const backupRoot = path.join(zcodeHome, 'backups');
    const backupDirs = await readdir(backupRoot);
    assert.equal(backupDirs.length, 1);
    const backedUpLegacy = path.join(backupRoot, backupDirs[0], 'agents', 'ai-vibecode-superpower');
    assert.deepEqual((await readdir(backedUpLegacy)).sort(), zcodeRoleNames.map((role) => `${role}.md`).sort());
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX opencode installer coexists with user-owned agents in the shared agent directory', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.opencode-posix-owned-'));
  const opencodeHome = path.join(root, '.config', 'opencode');
  try {
    await mkdir(path.join(opencodeHome, 'agent'), { recursive: true });
    const owned = '---\ndescription: 用户自建 agent。\n---\n\nbody\n';
    await writeFile(path.join(opencodeHome, 'agent', 'my_agent.md'), owned);
    const result = await runResult(shell, ['install.sh', 'opencode'], {
      cwd: repository,
      env: { ...process.env, OPENCODE_HOME: posixHome(opencodeHome) },
    });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    const agentFiles = (await readdir(path.join(opencodeHome, 'agent'))).filter((name) => name.endsWith('.md'));
    assert.equal(agentFiles.length, 13);
    assert.equal(await readFile(path.join(opencodeHome, 'agent', 'my_agent.md'), 'utf8'), owned);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX opencode installer preserves an existing opencode.json without overwriting', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.opencode-posix-json-'));
  const opencodeHome = path.join(root, '.config', 'opencode');
  try {
    await mkdir(opencodeHome, { recursive: true });
    await writeFile(path.join(opencodeHome, 'opencode.json'), '{"model": "custom-model"}\n');
    const result = await runResult(shell, ['install.sh', 'opencode'], {
      cwd: repository,
      env: { ...process.env, OPENCODE_HOME: posixHome(opencodeHome) },
    });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    assert.equal(await readFile(path.join(opencodeHome, 'opencode.json'), 'utf8'), '{"model": "custom-model"}\n');
    assert.match(result.stdout + '\n' + result.stderr, /opencode\.json 已存在，安装器没有覆盖/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX dsh installer rejects installation when the dsh command is missing', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.dsh-posix-missing-'));
  try {
    const result = await runResult(shell, ['install.sh', 'dsh'], {
      cwd: repository,
      env: { ...process.env, PATH: '/usr/bin:/bin', DSH_HOME: posixHome(path.join(root, '.dsh')) },
    });
    assert.notEqual(result.code, 0, result.stdout);
    assert.match(result.stdout + '\n' + result.stderr, /未找到 dsh 命令/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('POSIX all client deploys all four homes sequentially with per-client transactional state', async (t) => {
  const shell = await findPosixShell();
  if (!shell) return t.skip('POSIX shell is unavailable');
  const root = await mkdtemp(path.join(repository, '.all-posix-contract-'));
  const fakeBin = path.join(root, 'bin');
  const codexHome = path.join(root, '.codex');
  const zcodeHome = path.join(root, '.zcode');
  const opencodeHome = path.join(root, '.config', 'opencode');
  const dshHome = path.join(root, '.dsh');
  try {
    await mkdir(fakeBin, { recursive: true });
    await writeFile(path.join(fakeBin, 'dsh'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const result = await runResult(shell, ['install.sh', 'all'], {
      cwd: repository,
      env: {
        ...process.env,
        PATH: `${fakeBin}${path.delimiter}${process.env.PATH ?? ''}`,
        CODEX_HOME: posixHome(codexHome),
        ZCODE_HOME: posixHome(zcodeHome),
        OPENCODE_HOME: posixHome(opencodeHome),
        DSH_HOME: posixHome(dshHome),
      },
    });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout + '\n' + result.stderr, /四个客户端均已安装完成/);
    assert.match(await readFile(path.join(codexHome, 'config.toml'), 'utf8'), /^model = "gpt-6\.1-sol"/m);
    assert.equal((await readdir(path.join(zcodeHome, 'agents'))).filter((name) => name.endsWith('.md')).length, 5);
    assert.equal((await readdir(path.join(opencodeHome, 'agent'))).filter((name) => name.endsWith('.md')).length, 12);
    assert.match(await readFile(path.join(opencodeHome, 'opencode.json'), 'utf8'), /opencode-go\/deepseek-v4\.1-flash/);
    assert.ok((await readdir(path.join(dshHome, 'skills'))).includes('orchestrate-model-workflow'));
    assert.equal(await readFile(path.join(codexHome, 'AGENTS.md'), 'utf8').then((text) => /<CODEX_HOME>/.test(text)), false);
    assert.match(await readFile(path.join(opencodeHome, 'AGENTS.md'), 'utf8'), /系统文档与命令路由/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
