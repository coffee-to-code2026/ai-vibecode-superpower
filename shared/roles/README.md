# 角色预设与翻译器规范

本目录是跨宿主角色配置的权威来源：预设（preset）以中立 schema 描述一套 agent 角色，安装器在安装时把预设翻译为 Codex 的 toml role。仓库不直接维护任何宿主角色文件；宿主文件是本目录预设的编译产物。dsh 没有角色文件机制，不消费预设。

## 目标与非目标

目标：

- 用户只维护一份角色定义，即可生成 Codex 宿主的角色文件。
- 新增一个模型方案（如 DeepSeek）只需新增一个预设目录，不修改翻译器与安装器。
- 内置预设只是"用公开 schema 写好的普通数据文件"，用户可复制、修改或从零编写，机制完全相同。
- 预设中的 `model` 由安装器原样写入 Codex role；本仓库内置 `gpt` 预设 14 个角色统一写 `tokenfly-bigmodel/deepseek-v4.1-flash`。

非目标：

- 不提供运行时动态增删角色的能力；角色集合在安装时确定。
- 不验证模型是否真实存在或可用；安装器对 `model` 只做非空校验，模型可用性由宿主在运行时暴露。
- 不自动探测本机 provider 集合或模型列表；绑定由用户显式维护。安装器只枚举绑定文件中已写出的后缀键。

## 预设目录结构

每个预设目录都包含安装所需的角色正文，可以单独复制到外部预设目录修改。本机模型绑定由安装环境提供。

```
shared/roles/presets/<preset-name>/
  preset.toml        # 元数据 + 按宿主分节的角色绑定（不含正文）
  roles/<id>.md      # 每个角色的正文，id 与角色块对应
```

- `roles/<id>.md` 是纯正文（无 frontmatter），可包含 `{{role:<id>}}` 互引用。
- 同一 `id` 在一个预设内唯一；两个宿主小节引用同一 `id` 即共享同一正文。
- 正文文件缺省为 `roles/<id>.md`，可用角色块 `body` 字段指向其他文件。

内置预设中需要保持一致的正文只在 [bodies/](bodies/) 编辑。[targets.txt](bodies/targets.txt) 每行列出一个相对 `presets/` 的目标路径，源文件是 `bodies/` 下的同名 Markdown 文件。运行下文的 manifest 更新命令会用源文件覆盖这些目标，再更新校验值。外部预设可以直接编辑自己目录中的正文。

## preset.toml schema

```toml
description = "Codex 单角色示例，绑定 tokenfly-bigmodel/deepseek-v4.1-flash。"

[codex]

[[codex.role]]
# id 在预设内唯一，对应 roles/<id>.md，并用于角色互引用。
id = "luna_high"
# 完整角色名会作为 toml role 的 name 与文件名基底。
name = "gpt_6_luna_high"
# 保持为单行描述。
description = "只读常规取证与实施后预审。"
# basic、deep、max 映射为 model_reasoning_effort。也可用原生字段替代 effort，不能同时设置。
effort = "deep"
# Codex 原生档位字段示例，使用时注释或删除上面的 effort。
# model_reasoning_effort = "high"
# true 表示只读角色。
readonly = true
# 角色 model；缺省时继承宿主小节 model。
model = "tokenfly-bigmodel/deepseek-v4.1-flash"
# 可选：正文文件，缺省为 roles/<id>.md。
# body = "luna_high.md"
# 可选：覆盖推导出的 sandbox_mode。
# sandbox_mode = "read-only"
# 可选：写入 SKILL.md 角色清单的描述，缺省使用 description。
# skill_desc = "常规跨文件取证与预审，只读。"
```

字段规则：

- 顶层 `description` 必填，安装交互时展示给用户。
- 宿主小节 `[codex]` 必须出现；安装器只翻译与目标客户端匹配的小节。dsh 无角色小节。
- 宿主小节的 `model` 为该宿主角色默认值；角色块 `model` 覆盖之；两者都缺失时安装报错，不做静默回退。
- `model` 写具体值（如 `tokenfly-bigmodel/deepseek-v4.1-flash`）；角色块 `model` 覆盖宿主小节 `model`，两者都缺失时报错。
- 绑定 key 缺失或绑定值非法时安装失败；缺失 key 一次性汇总列出，不静默回退。精确键 `<key>` 仍是必需项；额外 provider 通过后缀键 `<key>_<label>` 声明，安装时由 `--variants` / `-Variants` 或交互菜单选择要安装的组。
- `id` 必填，预设内唯一，格式 `^[A-Za-z0-9][A-Za-z0-9_-]*$`；`name` 必填，格式 `^[A-Za-z0-9][A-Za-z0-9._-]*$`（首字符必须字母或数字，防止路径歧义），在同一预设内也必须唯一。
- `effort`（取值 `basic` | `deep` | `max`）与 Codex 原生字段 `model_reasoning_effort` 必须提供其一；两者同时提供时报错，不允许歧义配置。
- `readonly` 缺省视为 `true`，必须为标量布尔；`true` 表达角色不得写入的职责约束，不证明宿主工具层已禁止写入；`false` 表示继承宿主全工具（Codex 侧并据此推导 `sandbox_mode` 缺省值），是否写入由角色正文的职责决定。
- `tools` 必须是数组形式（如 `[Read, Bash]`）；标量形式报错，`readonly = false` 的角色显式写 `tools` 也报错（这类角色继承宿主全工具，是否写入由正文决定）。
- 命名公式 `模型_版本_类型_思考档`（如 `gpt_6_luna_high`）是推荐约定，不是机制；翻译器不推导名字。

## 翻译规则


### Codex toml role（安装到 `<CODEX_HOME>/agents/ai-vibecode-superpower/<name>.toml`）

```toml
name = "<name>"
description = "<description>"
developer_instructions = """
<正文，互引已解析>
"""
model = "<model>"
model_reasoning_effort = "<effort 映射>"
sandbox_mode = "<readonly 推导或显式值>"
```

- `effort` 映射：`basic → low`，`deep → high`，`max → max`；角色块直接写 `model_reasoning_effort` 时使用该原生值，跳过映射，且不得与 `effort` 并存。
- `sandbox_mode` 缺省规则：`readonly = true` → `read-only`；`readonly = false` → `danger-full-access`。当前 Codex 的 custom agent 配置不会用该字段覆盖父会话的 `sandbox_mode` 或 `approval_policy`，因此生成此字段本身不能建立角色级只读沙箱；实际权限由宿主支持的权限边界决定。需要强制隔离时，应采用并验证当前宿主实际支持的权限设置，详见 [Codex 子代理权限说明](https://learn.chatgpt.com/docs/agent-configuration/subagents#custom-agent-file-schema)。
- `tools`、`color` 在 Codex 侧无对应字段，被忽略。角色正文表达职责要求；这些文本要求不构成工具层的写入隔离。

### 互引解析

- 正文中 `{{role:<id>}}` 替换为**同一宿主小节、同一 provider label 内**该 `id` 角色的 `name`；被引用角色没有同 label 变体时回落到默认组的 `name`（通常只发生在固定了具体 `model` 的角色上）。
- 引用本宿主小节不存在的 `id` 时安装报错；不静默保留占位符。

### 降级与警告

- 字段被目标宿主忽略（如 Codex 忽略 `tools`）时，安装器在报告中列出，不静默丢弃。
- 除上述显式规则外，翻译器不做任何值变换；解析失败、字段缺失、格式非法一律报错终止安装。

### SKILL.md 渲染

`orchestrate-model-workflow` 的 SKILL.md（双宿主共享骨架）是"骨架 + 角色清单占位符"：安装器只把角色选择段中的 `<!-- preset-roles -->` 标记替换为当前宿主小节的角色清单，每行格式 `- \`<name>\`：<skill_desc 或 description>`，随预设变化。安装两组及以上 provider 时，参与变体的角色在 `description` 与清单行追加 `（model: <providerId>/<modelId>）`；骨架中的路由规则只在清单行带标注时要求主代理按当前模型选择标注一致的变体，没有标注时按角色清单正常派发。骨架其余文案仍只描述职责措辞与流程约束，不硬编码角色名。仓库中的共享 SKILL.md 保留标记原样，渲染只发生在安装产物中；预设删除某角色后，清单自动不再包含它。

## 安装器集成

- 交互流程先选预设来源（内置 `shared/roles/presets/` 或外部固定目录 `~/.ai-vibecode-superpower/presets/`），再选客户端，然后只列出包含 `[codex]` 宿主小节的预设及其 `description`。输入编号或列表中展示的名称会选择该来源中的目录，也可输入自定义目录路径（相对路径可用 `./` 显式指定）。
- 位置参数：`install.ps1 -Client codex -Preset gpt`；`install.sh codex gpt`。`-Preset` 缺省时走交互选择。
- 外部来源：`install.sh codex --external codex-local`；`install.ps1 -Client codex -Preset codex-local -External`。外部根目录不存在时安装器创建并打印路径；目录为空时输出复制内置预设的模板命令并退出。外部预设不做 `presets.sha256` 校验，但仍做宿主小节、角色名与 model 结构校验；显式目录路径继续支持。
- 选择入口：`--variants <spec>`（`install.sh`）/ `-Variants <spec>`（`install.ps1`）；交互终端未传该项且检测到后缀组时展示选择菜单。`<spec>` 为 `all`、`default` 或一个及以上 label，逗号或空格分隔，也接受菜单编号；非交互且未传该项时等于 `all`。选择恰好一组时按单 provider 路径渲染，不加后缀与标注。
- 预设必须包含与目标客户端匹配的宿主小节，否则报错。
- `RoleCount` 不再硬编码：按本次实际渲染的角色文件数动态校验，包含被选中组展开的角色副本。
- 切换预设或变更选择时的清理：安装器在宿主 home 维护受管角色清单（`agents/.ai-vibecode-superpower.managed`，md 宿主），记录上次安装的角色文件，包含所有 provider 变体。再次安装时，清单内不在本次渲染名单中的文件先备份（`backups/`）再移除，因此本次未选中的后缀组也会被清理；用户自建的其他 agent 不在清单内，不受影响。Codex 宿主 role 装在独立子目录，整体替换天然覆盖。

### Manifest

- `shared/roles/presets.sha256` 记录全部预设**源文件**（preset.toml 与 roles/*.md）的规范化 SHA-256，静态提交进仓库，安装前校验一次；翻译产物不再做 hash 校验（产物是本机生成的编译物），改为结构校验：Codex 校验 6 个必填键各恰好出现一次。
- 绑定文件 `~/.ai-vibecode-superpower/model-bindings.toml` 位于仓库外，不属于预设源文件，不参与 manifest 校验和；也不是安装器的受管 target。
- 维护命令：`install.ps1 -UpdateRoleManifest` / `install.sh --update-role-manifest`。修改共享正文、同步目标或预设文件后运行一次，将更新后的预设正文和 `presets.sha256` 一起提交。

## 内置预设

- `presets/gpt/`：Codex 14 个角色（luna / terra / sol / astra 四档分工，另含界面设计定案与复审角色），统一绑定 `tokenfly-bigmodel/deepseek-v4.1-flash`，用思考档位区分深度。
- 新增模型方案：新增 `presets/<name>/` 并运行 `-UpdateRoleManifest`，不改代码。

### 界面设计角色

三个内置预设分别使用[界面设计定案](bodies/design_high.md)和[界面设计复审](bodies/design_review_high.md)两份共享正文。原 `design_high` 名称保留给定案，原先用它复审界面的委派改用同一预设的 `design_review_high`。两个角色沿用原设计角色的模型和推理档位。

定案角色只读取主代理给出的项目规范、相近页面及组件，交付用户操作路径、目标视口和应观察的状态。Codex 为它渲染 `read-only` 配置，实际权限见上方宿主翻译规则。复审角色保留原有宿主工具，能在授权环境亲自操作、截图，按同一路径核对可见反馈。它只取证和报告，项目修改由实现者完成。主代理按任务选用角色，需要两阶段时使用独立实例。

## 运行时路由约定

`orchestrate-model-workflow` skill 的角色清单由安装器按预设渲染（见上），骨架文案描述职责措辞、流程约束和 provider 标注的路由规则；主代理派发时以渲染后的清单和 `<ZCODE_HOME>/agents/`（Codex 对应 role 目录）实际存在的文件为准。清单行带 `model:` 标注时，主代理读取自身 `You are powered by the model named <providerId>/<modelId>`，只选择标注完全一致的变体；没有匹配变体时按错误与恢复使用继承当前会话模型的子代理，不改派其他 provider 的变体。没有标注的清单行按角色清单正常派发。预设可增删角色，清单自动更新。

## 迁移

- 旧目录 `codex-global-config/agents/ai-vibecode-superpower/` 及其 `.sha256` manifest 删除；预设是唯一事实源。
- 已安装用户重新运行安装器即获得新机制；安装器负责备份与回滚（沿用既有 targets 机制）。
