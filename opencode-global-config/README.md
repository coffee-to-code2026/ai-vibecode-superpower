# opencode 适配包

本目录把 `ai-vibecode-superpower` 适配为 [opencode](https://opencode.ai) 可用的分发。全局行为规范、工作流 skill 与角色定义都不在本目录复制：规范在 `shared/global-instructions.md`，skill 在 `shared/skills/`，角色在 `shared/roles/presets/` 的 `[opencode]` 宿主小节。本目录只保留 opencode 专属的文档路由与默认配置。

## 内容与映射

| 本目录 | 对应共享来源 | 说明 |
| --- | --- | --- |
| `docs/` | `shared/docs/system/` | opencode 侧系统文档入口；安装器把 `docs/system/` 组合进来。 |
| `opencode.json` | — | opencode 专有：默认模型与入口设置。已存在时不覆盖。 |

安装后由安装器生成的产物：

- `AGENTS.md`：由 `shared/global-instructions.md` 展开 `<GLOBAL_HOME>` 得到，加入 `<OPENCODE_HOME>/docs` 系统文档路由。
- `skills/`：`shared/skills/` 下全部受管 skill，其中 `orchestrate-model-workflow` 的角色清单按当前预设的 `[opencode]` 小节渲染。
- `agent/*.md`：按预设 `[opencode]` 小节渲染的 flat subagent，只读角色用 `permission.edit: deny` 表达读边界。

## 模型与角色

14 个内置预设里带 `[opencode]` 小节的是 `ds`：12 个角色统一 `opencode-go/deepseek-v4.1-flash`，只靠 `options.reasoningEffort` 区分职责深度。`ds` 同时带 `[zcode]` 小节，所以同一份预设可以分别给三个宿主安装。

| 角色 | reasoningEffort | 读/写 |
| --- | --- | --- |
| `deepseek_v4_flash_luna_high` | low | 只读 |
| `deepseek_v4_flash_luna_high_executor` | low | 可写 |
| `deepseek_v4_flash_luna_xhigh` | high | 只读 |
| `deepseek_v4_flash_luna_xhigh_executor` | high | 可写 |
| `deepseek_v4_pro_terra_high` | high | 可写 |
| `deepseek_v4_pro_terra_xhigh` | high | 只读 |
| `deepseek_v4_pro_terra_xhigh_readonly` | max | 只读 |
| `deepseek_v4_pro_terra_low_readonly` | low | 只读 |
| `deepseek_v4_pro_terra_medium_readonly` | high | 只读 |
| `deepseek_v4_pro_sol_high` | high | 只读 |
| `deepseek_v4_pro_sol_xhigh` | max | 只读 |
| `deepseek_v4_pro_sol_max` | max | 只读 |

角色名沿用统一公式 `模型_版本_类型_思考档`；`flash` / `pro` 前缀沿用公式，不再代表不同模型。换模型只需改预设 `[opencode]` 的 `model` 或单个角色块的 `model`。

## 安装与部署

```sh
sh ./install.sh opencode        # 默认预设 ds
sh ./install.sh opencode ds
```

安装器解析 opencode 全局配置目录（默认 `~/.config/opencode`，可用 `OPENCODE_HOME` 覆盖），替换文档中的 `<OPENCODE_HOME>` 占位符，并备份已有受管文件。部署完成后完全重启 opencode，在新会话中使用 `orchestrate-model-workflow` 与 `agent-toolchain`。若目标目录已存在 `opencode.json`，安装器不会覆盖，需按提示自行确认 `model` 字段。
