# Phase 4B 全站 UI 视觉与无障碍验收记录（Task 4）

## 1. 验收范围与基线

| 项目 | 基线 |
| :--- | :--- |
| 主题 | `light`（机构投研终端 · 浅）/ `dark`（机构投研终端 · 深），无第三套皮肤、无 `backdrop-filter` 毛玻璃 |
| 分辨率 | 1440×900 与 1920×1080 常见 Windows 办公屏 |
| 规格 | `lite`（仅 `masterdata` + `monitoring` + `integration`）与 `full`（全 7 切片） |
| 前端 | Vue 3 + TypeScript + Vite + `packages/shared-ui` 双主题令牌与通用件 |
| 重点巡检页 | `LoginPage`、`HomePage`、`MonitoringOverviewPage`、`FiveLevelWorkbenchPage`、`StressResultPage` |
| 业务页 | `masterdata/` 5 页、`monitoring/` 3 页、`fivelevel/` 1 页、`threelist/` 1 页、`performance/` 4 页、`stresstest/` 3 页（共 17 页） |
| 构建门禁 | 禁止裸引 `axios`、禁止全量引入 `echarts`、`shared-ui` 不得反向依赖 `apps/*` 或 `datamid-admin` |

## 2. 双主题 Design Token 与 WCAG AA 对比度

令牌位于 `packages/shared-ui/src/theme/tokens.css`，`html.dark` 与 `[data-theme='dark']` 同步生效，`useTheme()` 持久化键 `risk-platform-theme`。

| 语义 | `light` 值 / 对比度（背景 `#ffffff` 或 `#f8fafc`） | `dark` 值 / 对比度（背景 `#161c28` 或 `#1c2433`） | 结论 |
| :--- | :--- | :--- | :--- |
| 正文 `--fin-text` | `#1a2233` / 15.90:1 | `#e6ebf5` / 14.27:1 | AA/AAA |
| 次级文本 `--fin-text-secondary` | `#5b677a` / 5.73:1（`#f8fafc` 5.48:1） | `#98a6bd` / 6.93:1（`#1c2433` 6.32:1） | AA |
| 主色 `--fin-primary` | `#1f5eff` / 5.12:1（soft `#eaf1ff` 4.51:1） | `#5b8dff` / 5.44:1 | AA |
| 涨/违约 `--fin-up` / `--fin-danger` | `#d93025` / 4.77:1 | `#ff6b5e` / 6.11:1 | AA |
| 跌/安全 `--fin-down` / `--fin-success` | `#12805c` / 4.92:1 | `#35c79a` / 7.95:1 | AA |
| 预警 `--fin-warning` | `#d97706`（KPI 22px 粗体/非文本边框 3.19:1；Element Plus 小号 warning 文本统一桥接 `--el-color-warning: #b45309` 达标） | `#f5a524` / 8.36:1 | AA（小号文本走加深桥接色） |

巡检修复项：

- 暗黑模式补齐 Element Plus 语义色桥接：`--el-color-success/danger/error/warning/info` 在 dark 下切换为高对比柔光色，修复 `StatusTag` 警告/成功/失败标签在暗底对比度不足问题。
- 新增暗色弹窗/下拉框/选择器/日期面板表面色、边框色、悬停态、选中态与阴影覆盖，`el-select-dropdown`、`el-dropdown-menu`、`el-picker-panel`、`el-cascader__dropdown`、`el-message-box`、`el-dialog` 在双主题下均保持 `--fin-surface`/`--fin-border`/`--fin-text` 一致层级。
- 所有金额、收益率、权重、回撤数值继续使用 `tabular-nums` 等宽右对齐；表格行高 `34px`、圆角 `6px/4px` 全站统一。
- 未引入 `backdrop-filter`、未引入第三方新 UI 框架或全量图表/图标库；`packages/datamid-admin` 页面源码未在本阶段修改。

## 3. 重点页面巡检结论（双主题 × 双分辨率）

| 页面 | light / dark | 1440×900 | 1920×1080 | 空态 / 加载态 / 错误态 | 备注 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `LoginPage.vue` | 左右分栏、品牌与表单表面清晰，明暗切换器可见 | 卡片 420px 居中，无横向溢出 | 左右留白均衡，无文字截断 | 验证码占位、登录错误提示完整 | 无毛玻璃 |
| `HomePage.vue` | 驾驶舱 KPI 带 + 双栏主图 + 扩展卡片网格对比度达标 | KPI 卡片换行自然、图表网格自适应 | 宽屏双栏主图占比均衡 | KPI 骨架屏、图表空态占位、切片能力隐藏无空洞 | `lite` 自动隐藏未启用切片卡片 |
| `MonitoringOverviewPage.vue` | KPI 条、趋势/分布双图与穿透表语义色清晰 | 图表双栏在窄屏自动单列，表格横向滚动在容器内 | 宽屏双图并排，无页面级横向溢出 | 表格空态/骨架屏、下钻抽屉加载与错误提示完整 | 点击告警 KPI/柱形联动筛选明细 |
| `FiveLevelWorkbenchPage.vue` | 宽表表头/斑马纹/固定列背景在双主题一致 | 字段分组条换行自然，冻结首两列粘贴不透明背景 | 虚拟滚动列宽稳定，无横向错位 | 表格空态/骨架屏、历史快照与日志抽屉错误提示完整 | 4 档字段分组 + 右侧 `DetailDrawer` |
| `StressResultPage.vue` | 轻度/中度/重度三档卡片与 `CALC_PROC` 等宽公式高亮对比达标 | 三档卡片三列并列不溢出，资产穿透表容器内滚动 | 宽屏层级清晰，抽屉 780px 不遮挡 | 结果/资产空态、下钻错误、试算错误提示完整 | 点击任意指标值打开步骤化公式抽屉 |

其余 12 个业务页（`PortfolioListPage`、`AssetListPage`、`ClassRulePage`、`LabelSystemPage`、`BenchmarkCurvePage`、`IndicatorConfigPage`、`RectifyAndLogPage`、`ThreeListPage`、`WinRateAnalysisPage`、`AttributionPage`、`CompetitionGroupPage`、`PortfolioReportPage`）同步复核：统一使用 `KpiMetricStrip` / `DetailDrawer` / `FinanceTable` / `FinanceChart` / `QueryFilterBar`，表单与弹窗在暗黑模式下可读，表格列宽与筛选条在 1440×900 下无页面级横向溢出，错误提示含 `traceId` 透出（如删除守卫 `61001`、导入校验 `65001`）。

## 4. 双规格（`lite` / `full`）验收

| 检查项 | `lite`（`masterdata` + `monitoring` + `integration`） | `full`（7 切片） |
| :--- | :--- | :--- |
| 侧边栏菜单 | 仅显示主数据、风险监控与集成入口，无 5 级/三单/绩效/压测残留 | 显示全部业务分组与中台运维入口 |
| 首页驾驶舱 KPI | 仅启用切片指标卡参与渲染，隐藏未启用卡片且网格不留白洞 | 全量 KPI 带、双栏主图与扩展卡片完整展示 |
| 直访受限路由 | `/fivelevel/workbench`、`/threelist/overview`、`/performance/*`、`/stresstest/*` 由守卫重定向 `/403`，无 404 残留 | 全部 17 业务路由按权限码与能力动态挂载 |
| 验证方式 | 前端 `homeDashboard.test.ts` / 各域能力开关单测覆盖；后端 `DualEditionAssemblyTest` 覆盖 | 前端全量单测 + Docker 全链路冒烟 |

## 5. 自动化验收结果

| 命令 | 结果 |
| :--- | :--- |
| `pnpm -r typecheck` | 3 个 workspace 全部通过（退出码 0） |
| `pnpm -r lint` | `shared-ui`（ESLint + Stylelint）、`datamid-admin`、`risk-portal` 零警告通过 |
| `pnpm -r test` | shared-ui 6 文件 35 项、datamid-admin 1 文件 7 项、risk-portal 7 文件 34 项，全部通过（含 `architecture.test.ts` 架构门禁） |
| `pnpm --filter @risk-platform/risk-portal build` | 生产构建成功、无告警；主入口 `index-*.js` gzip ≈ 293.7 KB（≤ 300 KB 基线），图表仅按需引入 `echarts/core` |
| `mvn clean verify` | 7 个 Maven 模块全部 `SUCCESS`（含架构门禁、垂直冒烟、对账工具构建） |
| Docker 沙箱重建 + `pwsh -File smoke-test.ps1` | `docker compose down -v && docker compose up -d --build` 后 4 容器均 `healthy`；Windows PowerShell 5.1 兼容执行 `powershell.exe -ExecutionPolicy Bypass -File smoke-test.ps1` 输出 `Summary: 42/42 passed, 0 failed`（含 `07_phase4b_rich_demo_seed` 饱满演示数据：20+ 组合、45 交易日连续曲线/净值、8 个压测情景与 7 个模板） |

## 6. 结论

双主题对比度、双分辨率布局、双规格能力裁剪与 17 个业务页交互下钻均满足 Phase 4B 验收要求，整套新风险绩效平台重构正式收官。
