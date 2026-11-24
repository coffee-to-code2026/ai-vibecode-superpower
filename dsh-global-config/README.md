# DeepSeek（dsh）适配包

本目录把 `ai-vibecode-superpower` 适配为 [DeepSeek](https://github.com/deepseek-ai/deepseek-harness)（`dsh`，npm 包 `@deepseek-ai/dsh`）可用。全局行为规范、工作流 skill 与角色定义都不在本目录复制：规范在 `shared/global-instructions.md`，skill 在 `shared/skills/`。本目录只保留 dsh 专属的文档路由。

## 内容与映射

| 本目录 | 对应共享来源 | 说明 |
| --- | --- | --- |
| `docs/` | `shared/docs/system/` | dsh 侧系统文档入口；安装器把 `docs/system/` 组合进来。 |

安装后由安装器生成的产物：

- `AGENTS.md`：由 `shared/global-instructions.md` 展开 `<GLOBAL_HOME>` 得到，由 `dsh-agent-instructions` 在会话首请求加载，加入 `<DSH_HOME>/docs` 系统文档路由。
- `skills/`：`shared/skills/` 下全部受管 skill（含 `orchestrate-model-workflow`）。

dsh 没有独立 subagent 角色文件机制（区别于 Codex、ZCode 与 opencode 的角色文件），因此预设的 `[dsh]` 宿主小节不存在：dsh 安装不渲染任何角色文件，角色只作为 skill 内的模型档与职责选择依据。

## 模型与思考档分层

角色分层复用 dsh 模型配置中的 provider：本机参考 `duocai-deepseek`（Duocai，`deepseek-v4.1-flash` 走该 provider），旧版默认是 `qpt`。配置位置为当前 profile 的 patch（`$DSH_HOME/profiles/<profile>/cordis.patch.yml`，旧版为 `$DSH_HOME/settings.yaml`），要求声明模型 `deepseek-v4.1-flash` 并在该模型条目上声明 `reasoningEfforts`；所有角色共用该模型，差异来自职责、权限与 `reasoning_effort`：

| 角色分组 | provider/model | 思考档 | 角色 |
| --- | --- | --- | --- |
| Luna | `duocai-deepseek` / `deepseek-v4.1-flash` | `low`、`high` | 取证、预审、受控写入等常规与低成本路径。 |
| Terra | `duocai-deepseek` / `deepseek-v4.1-flash` | `high`、`max` | 受保护执行、风险分流、集成与常规复审。 |
| Sol | `duocai-deepseek` / `deepseek-v4.1-flash` | `high`、`max` | 复杂定案、升级调查与最高强度独立复审。 |

该模型不支持 `medium` 与 `xhigh`；dsh 对不支持的档位直接以 `UNSUPPORTED_REASONING_EFFORT` 拒绝派发、不做钳制，因此角色档位已收敛到 `low` / `high` / `max`。模型条目需要形如：

```yaml
{ id: deepseek-v4.1-flash, name: deepseek-v4.1-flash, input: [text, image], reasoningEfforts: { off: null, low: low, high: high, max: max } }
```

安装脚本只探测并提示模型档与 `reasoningEfforts` 是否已声明（检查 `$DSH_HOME/settings.yaml` 与 `$DSH_HOME/profiles/*/cordis.patch.yml`），**不写入或覆盖** dsh 的任何模型配置。

### 子代理路由白名单（派发能否成功的前提）

dsh 的 `subagent` 工具对显式 `provider`/`model`/`reasoning_effort` 有白名单约束：策略缺失时只允许沿用父会话路由，策略存在时只允许 `allowedModels` 里的组合。因此 profile patch 里的两处必须一致：

```yaml
- id: agent-default-model
  config:
    provider: magpie-responses
    model: "duocai/deepseek-v4.1-flash"
    reasoningEffort: "max"
- id: subagent-model-selection-settings
  config:
    enabled: true
    allowedModels:
      - provider: magpie-responses
        model: duocai/deepseek-v4.1-flash   # 必须与 agent-default-model 的实际路由一致
```

白名单缺少默认路由时，任何带档位的委派都会以 `child LLM route "..." is not allowed for this Session` 失败，主代理随后退回自己执行，表现为「很少协作」。另外 `reasoning_effort` 不能单独传，必须同时给 `provider` 与 `model`；策略在会话创建时记录，改完配置需重启 dsh web 并新开会话。

## 安装与部署

```sh
sh ./install.sh dsh
```

安装器解析 dsh 配置目录（默认 `~/.dsh`，可用 `DSH_HOME` 覆盖），替换 `AGENTS.md`、`docs/` 中的占位符，并备份已有受管文件。安装前需已安装 `@deepseek-ai/dsh` 并运行过一次 `dsh web`；`settings.yaml` 与 profile patch 保留不动。安装成功后完全重启 dsh web，在新会话中使用。

## 已知约束

- `agent-toolchain` 的 `configure` 写入 Codex `.codex/config.toml`、ZCode 配置或项目 `opencode.json` 的 `mcp`；dsh 没有项目级配置文件落点（MCP 由 cordis patch 声明），因此在 dsh 中接入 MCP 需按 `@deepseek-ai/dsh-mcp-client` 另行配置。
- 派发被 `not allowed for this Session` 拒绝时是会话白名单快照与当前配置不一致，需要新开会话或重启 dsh web，不触发角色降级。
