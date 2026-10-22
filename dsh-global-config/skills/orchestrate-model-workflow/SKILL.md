---
name: orchestrate-model-workflow
description: "用于复杂开发、跨文件实现或修复、架构设计、Bug 或漏洞诊断、复审和验收；按证据、风险和执行边界选择 subagent 角色，可拆任务优先多 agent 并行。"
---

# 多模型工作流编排（DeepSeek Harness 适配版）

本 Skill 规定复杂任务的协作行为。dsh 原生负责 subagent 的创建、上下文传递、通信、等待、中断和汇总（`subagent` 工具及其 spawn/fork 后端）；主 agent 负责核验真实状态、diff、产物和验证结果。

## 适用范围

简单问答、只读查询和边界清晰的单文件低风险整理由主 agent 直接完成并验证。跨文件、未知根因、需要独立复审、共享状态或高回归风险的任务按以下阶段推进：

`Explore -> Plan -> Work -> Critique -> Promote`

这些是行为阶段，不是固定的运行时节点或工具顺序。

默认并行优先：任务可拆成两个以上边界清晰、互不依赖且产出明确的子任务时，主 agent 应使用多个 subagent 同时处理，不应只交给单个 agent 串行执行。无法安全拆分、拆分成本高于收益或当前工具受限时，才使用单 agent。

## 协作边界

- 委派前明确目标、范围、权限、风险与回滚、验收、验证、停止条件，以及执行和集成责任；未决选择不得交给执行者自行补全。
- 子 agent 只能修改分配范围，不得覆盖或回滚其他改动；共享文件、数据和外部状态按必要顺序处理。
- 子 agent 只向直接委派它的父任务汇报。不得根据任务路径、历史会话 ID 或上下文中的旧 ID 自行选择会话；无法确认父任务时，只在自身最终消息返回，不跨会话发送。跨会话通信必须由主 agent 明确授权。
- 主 agent 只采纳当前直接子 agent 的结果；其他会话的消息视为外部信息，不自动合并。
- 子代理分发最多 1 层：只有主 agent 可以派发 subagent；subagent 一律为叶节点，不得继续派发 subagent。需要更多执行时回到主 agent 重新派发，不逐层加深。
- 本 skill 不创建额外的插件、preset 或固定消息协议；角色只作为委派时的模型与职责选择依据，由 dsh 的 `subagent` 工具按 provider/model 落地。

## 模型与思考档分层

dsh 没有独立 subagent 角色文件机制（区别于 Codex/opencode 的 role/agent 文件），本适配不分发角色文件，而是用低于 dsh 模型配置（`$DSH_HOME/profiles/<profile>/cordis.patch.yml`，旧版为 `$DSH_HOME/settings.yaml`）的模型与思考档表达角色分层；角色命名沿用统一公式 `模型_版本_类型_思考档`（如 `deepseek_v4_flash_luna_high`），只作为委派时选择模型与职责的依据。所有角色共用同一个模型，差异只来自职责、权限和 `reasoning_effort`：

| 角色分组 | provider/model | 思考档（`reasoning_effort`） | 用途 |
| --- | --- | --- | --- |
| Luna | `duocai-deepseek` / `deepseek-v4.1-flash` | `low`、`high` | 常规跨文件取证、受控写入、复用和成本优先。 |
| Terra | `duocai-deepseek` / `deepseek-v4.1-flash` | `high`、`max` | 受保护执行、风险分流、集成和常规复审。 |
| Sol | `duocai-deepseek` / `deepseek-v4.1-flash` | `high`、`max` | 复杂定案、升级调查和最高强度独立复审。 |

适配生效需要 provider `duocai-deepseek`（Duocai；旧版默认 `qpt`）声明 `deepseek-v4.1-flash`，并在该模型条目上声明 `reasoningEfforts`（`low` / `high` / `max`）。该模型不支持 `medium` 与 `xhigh`：dsh 不会把不支持的档位钳制到邻近档位，而是直接以 `UNSUPPORTED_REASONING_EFFORT` 拒绝派发，因此下面的角色选择把 12 个角色收敛到 `low` / `high` / `max`。角色名中的思考档后缀沿用统一公式和 opencode 角色名，不代表实际 `reasoning_effort`；实际值以角色选择列表为准。

## 角色选择

- `deepseek_v4_flash_luna_high`：常规跨文件取证、扫描和预审，只读，`reasoning_effort=low`。
- `deepseek_v4_flash_luna_xhigh`：需要更深局部理解的取证和复杂预审，只读，`reasoning_effort=high`。
- `deepseek_v4_flash_luna_high_executor`：目标、授权、范围、验收和停止条件已明确时的受控写入，`reasoning_effort=low`。
- `deepseek_v4_flash_luna_xhigh_executor`：已定方案但需要更深局部理解的受控写入，`reasoning_effort=high`；只加深局部推理、不增加权限。
- `deepseek_v4_pro_terra_high`：受保护写入、共享状态、风险分流、结果核验和集成，`reasoning_effort=high`。
- `deepseek_v4_pro_terra_xhigh`：证据充分、范围有界的定案或常规复审，只读，`reasoning_effort=high`。
- `deepseek_v4_pro_terra_xhigh_readonly`：Sol 只读角色或模型本次确认不可用时，替代同一复审职责，只读并说明独立性下降，`reasoning_effort=max`。
- `deepseek_v4_pro_terra_low_readonly`：Luna/high 只读阶段本次确认不可用时，替代同一只读取证或预审职责，`reasoning_effort=high`。
- `deepseek_v4_pro_terra_medium_readonly`：Luna/xhigh 只读阶段本次确认不可用时，替代同一只读取证或预审职责，`reasoning_effort=high`。
- `deepseek_v4_pro_sol_high`：多约束、跨域或高复杂度的独立复审，只读，`reasoning_effort=high`。
- `deepseek_v4_pro_sol_xhigh`：证据冲突、根因未证实、缺少可靠 oracle 或需受约束重设计，只读，`reasoning_effort=max`。
- `deepseek_v4_pro_sol_max`：最高强度的独立复审与最终升级验收，只读，`reasoning_effort=max`。

风险、权限、上下文和验收条件相当且角色可用时，默认优先选择较低的 `reasoning_effort`；只有职责确实需要受保护执行、复杂定案或独立复审时才提升档位。角色分层沿用统一公式：取证优先选择较低思考档，写入先在两个 Luna executor 之间选择，受保护写入交给 Terra，复审从 Terra/xhigh 起步，最高强度使用 Sol/max。每次委派都先核验当前宿主权限、provider、模型档和 `reasoningEfforts` 声明；只有本次明确确认不可用时，才为本次操作选择职责、权限、验收能力和思考档都不低于原角色的替代，并保留原始错误和发生时点。等价替代只有向上替补：只读取证角色不可用时按档位向上替补相同只读职责（`deepseek_v4_flash_luna_high` 由 `deepseek_v4_pro_terra_low_readonly` 替代，`deepseek_v4_flash_luna_xhigh` 由 `deepseek_v4_pro_terra_medium_readonly` 替代）；只读复审角色不可用时由档位不低于原角色的 Sol 角色替代（如 `deepseek_v4_pro_terra_xhigh` 由 `deepseek_v4_pro_sol_high` 替代）；两个 Luna executor 是唯一等价写入对，都不可用时没有等价替代。反向降档不构成等价替代；`deepseek_v4_pro_terra_high` 不可用时没有等价替代。无法证明等价时停止并报告。替代仅对本次派发生效，是临时且可重新评估的选择；重试、进入下一阶段或再次需要该角色时必须重新探测，恢复后优先回到原始角色。普通超时、证据不足或执行失败不应被静默降级。

## 阶段要求

### Explore

检查相关代码、配置、文档、测试、调用关系和当前 diff；把互补且只读的独立证据域优先交给多个 Luna 只读 subagent（`reasoning_effort=low` 或 `high`）并行取证。输出事实、来源、推断、未知项、风险和下一步，不把线索直接定性为缺陷。

### Plan

主 agent 基于证据明确目标、范围、非目标、授权、验收、验证和停止条件。多个 subagent 写入时，只划分完成任务所需的最小范围，优先按功能、模块或文件形成非重叠区域；共享部分按必要顺序处理，不因局部冲突取消其他可安全并行的工作。未决选择、权限、依赖或环境问题不得交给 executor 自行补全。

### Work

按已定契约实施。受控、可恢复且验证可靠的写入可交给 Luna executor（`reasoning_effort=low` 或 `high`）；不可逆变更、外部副作用、共享状态或风险未受控时由 Terra 保护执行（`reasoning_effort=high`）。每个 agent 只能修改事先分配的最小范围，不得覆盖其他 agent；边界清晰的工作保持并行。执行者返回实际改动、验证结果、原始错误、影响范围和未完成项；主 agent 集成前核对状态和 diff，不把自述当作完成证明。

### Critique

完成实施及相关验证后，由未参与写入的只读角色独立核对目标、范围、diff/产物、测试、回归、需求覆盖和未验证项。常规定案可用 Terra/xhigh（`reasoning_effort=high`）；复杂或高不确定性使用 Sol（`reasoning_effort=max`）。发现 blocker 时回到 Plan/Work 精确修复，再选择新的独立复审者；不得把失败包装为通过。

### Promote

只有验收满足、独立复审无 blocker、当前 diff 与验证仍匹配且没有必需工作时才交付。Promote 不授权安装、发布、部署、推送或其他外部状态变更。

## 错误与恢复

保留原始 provider/宿主错误、已尝试操作、影响范围和缺失条件。子 agent 因权限不足、缺少授权、目标超出边界或责任冲突而拒绝时，结束该次委派，保留原始拒绝，不再等待该 agent 或原样重复派发。先补齐授权、收缩范围、消除责任冲突或选择匹配的角色；拒绝条件已经改变时可以重新派发，并说明前次拒绝。拒绝不等于角色/模型档不可用，不触发替代。委派被 `not allowed for this Session` 拒绝时，原因是当前会话在创建时记录的白名单快照与 `settings.yaml` 不再一致（dsh 只在会话创建时记录一次 `allowedModels`，之后不随配置变化刷新），需要新开会话或重启 dsh web 后重试；这同样不是角色或模型档不可用，不触发替代或降级。诊断时可先派发一次不带 `provider`、`model`、`reasoning_effort` 的纯继承子代理，用来区分宿主故障与会话策略过期。不得把写入任务派给只读角色。主 agent 仅在授权、权限、范围和责任边界均已满足时直接继续，否则向用户说明阻塞。中断后重新盘点 subagent 状态、工作区 diff 和输出；无法证明旧执行者已停止时，不得接管其范围。风险、授权或范围改变时回到 Plan，不得静默扩大。