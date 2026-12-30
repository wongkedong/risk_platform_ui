# Risk Platform UI

## 1. 项目定位与目录结构

`risk-platform-ui` 是 Risk Platform 的统一现代前端 Monorepo（Vue 3 + TypeScript + Vite + Vue Router 4），承载 **金融级组件基座 `shared-ui`**、**中台运维管理包 `datamid-admin`** 与 **统一门户工作台 `risk-portal`**。所有后端请求统一走 `/api/v1/**`，生产环境由 Nginx 托管静态产物并反向代理至 `risk-app`。

目录结构（3 个 pnpm Workspace 包）：

```text
risk-platform-ui/
├─ packages/
│  ├─ shared-ui/                 # @risk-platform/shared-ui：双主题令牌、httpClient、SSE、权限、FinanceTable/FinanceChart/QueryFilterBar/KpiMetricStrip/DetailDrawer/StatusTag/DictSelect/ImportExportBar
│  └─ datamid-admin/             # @risk-platform/datamid-admin：6 个中台运维页（含 Phase 4A 声明式语义视图入口）+ createDatamidAdminRoutes()
├─ apps/
│  └─ risk-portal/               # @risk-platform/risk-portal：统一登录、多标签工作台、下载中心抽屉、扩展槽
│     ├─ src/api/                # /api/v1/auth、/platform、/md、/integration、/monitoring、/fivelevel、/threelist、/performance、/stresstest 接口封装
│     ├─ src/stores/             # authStore（Token/用户/权限码/capabilities）
│     ├─ src/router/             # 动态路由挂载、权限与能力守卫、403/404 兜底、主数据/监控/绩效/压测路由
│     ├─ src/layouts/            # PortalLayout（侧边栏、多标签、平台日、主题、修改密码）
│     ├─ src/pages/              # LoginPage、HomePage、ForbiddenPage、masterdata/ 5 个主数据页、monitoring/ 3 个监控页、fivelevel/ 1 个五级分类页、threelist/ 1 个三单页、performance/ 4 个绩效页、stresstest/ 3 个压测页（共 17 个业务页 + 驾驶舱）
│     ├─ src/components/         # DownloadCenterDrawer（下载中心 + SSE 进度通知）
│     ├─ src/extensions/         # registry.ts（registerExtension 协议）、smokeExt.ts（冒烟扩展）
│     └─ tests/                  # Vitest 组件/守卫/扩展/主数据/监控/绩效/压测/驾驶舱/Phase 4B 视觉交互单测
├─ docs/                         # Phase 4B 双主题 × 双分辨率 × 双规格验收记录（UI_VISUAL_QA_CHECKLIST.md）
├─ deploy/
│  ├─ nginx/risk-platform.conf   # 全环境标准 Nginx 模板
│  └─ docker/Dockerfile          # 多阶段构建：Node 构建 SPA + Nginx 托管
├─ eslint.config.js              # 禁止裸引 axios / 全量 echarts、禁止 packages 反向依赖 apps
├─ tsconfig.base.json
└─ pnpm-workspace.yaml
```

## 2. 环境要求

| 组件 | 要求 |
| :--- | :--- |
| Node.js | `>= 20`（`package.json` 已声明 engines） |
| pnpm | `>= 9`（`packageManager` 锁定 `pnpm@10.30.2`） |
| 后端服务 | `risk-platform-backend` 的 `risk-app` 已启动（默认 `http://127.0.0.1:8080`） |
| Nginx | 生产部署使用 `nginx >= 1.20`（模板为全量主配置，可独立校验） |

## 3. 本地一键启动步骤

```bash
cd F:\company\risk-platform-ui
pnpm install

# 终端 A：构建并启动后端 risk-app（示例，详见 ../risk-platform-backend/README.md）
cd F:\company\risk-platform-backend
mvn -pl risk-app -am package -DskipTests
java -jar risk-app/target/risk-app-1.0.0-SNAPSHOT.jar --app.role=all --jxdatamid.infra.mode=light

# 终端 B：启动门户开发服务器（自动代理 /api -> http://127.0.0.1:8080）
cd F:\company\risk-platform-ui
pnpm --filter @risk-platform/risk-portal dev
```

浏览器访问 `http://localhost:5173`，使用初始化后的管理员账号登录（认证初始化脚本位于后端 `risk-app/src/main/resources/db/seed/phase2_task1_auth_seed.sql`，由部署方执行并保管初始口令）。

生产构建与本地预览：

```bash
pnpm --filter @risk-platform/risk-portal build
pnpm --filter @risk-platform/risk-portal preview
```

若后端端口不是 `8080`，在开发环境设置 `VITE_API_TARGET`（Vite 配置读取该变量作为代理目标）。

## 4. 核心配置/环境变量表

| 变量/配置 | 作用域 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `VITE_CUST_EXT` | 前端构建期 | 未设置 | 客户扩展装配标识；设为 `smoke` 时打包期挂载 `src/extensions/smokeExt.ts`；未设置时不引入任何扩展代码 |
| `VITE_API_TARGET` | 前端开发期 | `http://127.0.0.1:8080` | Vite Dev Server `/api` 代理目标，仅本地开发使用 |
| Nginx `upstream risk_app_backend` | 部署期 | `risk-app:8080` | `deploy/nginx/risk-platform.conf` 中的后端地址，对应后端 `docker-compose.yml` 的 `risk-app` 服务；非容器环境下可改为实际后端地址 |
| Nginx `root` | 部署期 | `/usr/share/nginx/html` | SPA 静态产物目录，Dockerfile 已将 `apps/risk-portal/dist` 复制到此目录 |
| Token 刷新路径 | 前端运行期 | `/api/v1/auth/refresh` | 由 `shared-ui` 的 `httpClient` 统一处理 Access Token 过期无感刷新 |

安全与主题约定：

- `shared-ui` 的 `httpClient` 自动注入 `Authorization: Bearer <accessToken>` 并解包 `ApiResponse<T>`（`code === "0"` 返回 `data`）。
- 默认 Token Store 使用浏览器存储键 `risk_platform_access_token` / `risk_platform_refresh_token`。
- 明暗主题通过 `useTheme()` 切换，持久化键为 `risk-platform-theme`，根节点同步 `data-theme` 与 `dark` class。
- Phase 4B 双主题金融 Design System（`light` 机构投研终端 · 浅 / `dark` 机构投研终端 · 深）：`tokens.css` 维护 `--fin-*` 与 `--el-*` 双主题桥接，主色深海蓝 `#1f5eff`/`#5b8dff`、涨/超限红 `#d93025`/`#ff6b5e`、跌/安全绿 `#12805c`/`#35c79a`、预警橙 `#d97706`/`#f5a524`，行高 `34px`、圆角 `6px/4px`；所有金额/收益率/权重/回撤强制 `tabular-nums` 等宽右对齐，`FinanceChart` 内置双主题金融配色并随主题切换自动重绘，暗黑模式补齐 Element Plus 弹窗/下拉框/标签对比度覆盖。

## 5. 插件/外挂扩展指南

### 5.1 前端客户扩展槽（`registerExtension`）

`apps/risk-portal/src/extensions/registry.ts` 暴露标准扩展协议：

```ts
import type { RouteRecordRaw } from 'vue-router';

export interface ExtensionManifest {
  id: string;
  name: string;
  version?: string;
  routes?: RouteRecordRaw[];
  menuOverrides?: Record<string, { title?: string; hidden?: boolean }>;
  dashboardWidgets?: Array<{
    id: string;
    title: string;
    description?: string;
    route?: string;
    endpoint?: string;
    moduleId?: string;
    order?: number;
  }>;
  setup?: (context: { appName: string; version: string }) => void | Promise<void>;
}
```

使用方式：

1. 在 `apps/risk-portal/src/extensions/` 下新增扩展清单（导出 `ExtensionManifest` 默认实例）。
2. 在 `apps/risk-portal/vite.config.ts` 的 `CUST_EXTENSIONS` 映射中登记扩展标识与入口文件；未设置 `VITE_CUST_EXT` 时虚拟模块 `virtual:cust-extension` 解析为 `null`，扩展代码不会进入标品构建产物。
3. 扩展路由的 `meta` 建议声明 `permission` 与 `moduleId`：登录后路由守卫会并行拉取 `/api/v1/platform/profile` 与 `/api/v1/platform/capabilities`，仅当权限命中且对应模块已启用时才 `router.addRoute` 挂载到工作台内，并渲染到侧边栏分组。
4. 客户访问路径需同时满足两点：后端已通过 `./ext` 外挂包注册对应 `FeatureModuleDescriptor`（例如冒烟模块 `cust-smoke`），且用户具备扩展权限（超级管理员默认放行）。

冒烟扩展验证：

```bash
# Bash / Git Bash
VITE_CUST_EXT=smoke pnpm --filter @risk-platform/risk-portal build

# PowerShell
$env:VITE_CUST_EXT='smoke'; pnpm --filter @risk-platform/risk-portal build
```

未设置 `VITE_CUST_EXT` 的标品构建不包含 `smokeExt.ts` 代码；设置后产物新增 `/ext/smoke` 路由、首页“扩展看板”卡片与 `/api/v1/ext/smoke/ping` 冒烟调用页面。

### 5.2 前端工程规范

- **组件与主题**：统一复用 `@risk-platform/shared-ui` 的 Element Plus 主题桥接与 Tailwind CSS 金融令牌（见 `packages/shared-ui/src/theme/tokens.css`），高密度紧凑排版使用 `small` 尺寸与等宽数字 `tabular-nums`。
- **虚拟表格**：所有列表页使用 `<FinanceTable>`（`@tanstack/vue-table` + `@tanstack/vue-virtual`），数据量 `> 200` 行自动启用虚拟滚动，固定行高默认 `34px`，支持数值列等宽右对齐、列显隐与排序 Popover、偏好读写钩子、空态与加载骨架屏。
- **图表**：只允许通过 `<FinanceChart>`（`echarts/core` 按需注册），内置 `light`/`dark` 双主题配色盘、主题切换自动重绘、空态与加载占位，禁止页面全量 `import * as echarts`。
- **通用件清单**：`FinanceTable`、`FinanceChart`、`QueryFilterBar`、`KpiMetricStrip`、`DetailDrawer`、`StatusTag`、`DictSelect`、`ImportExportBar`、`permissionDirective` 及 `useTheme`/`useDict`/`usePermission`/`useTablePreference`/`useTaskProgress`/`finance` 格式化工具。
- **请求与实时通道**：页面禁止直接 `import axios`，统一使用 `httpClient` 与 `useTaskProgress`（SSE 断线按 `2s → 5s → 10s → 30s` 退避重连）。
- **依赖边界**：`apps/*` 仅依赖 `@risk-platform/shared-ui` 与 `packages/*`；`packages/*` 严禁依赖 `apps/*`；`packages/datamid-admin` 只依赖 `@risk-platform/shared-ui`、`element-plus`、`vue`、`vue-router`。
- **路由懒加载**：`risk-portal` 在守卫阶段动态加载 `@risk-platform/datamid-admin`，主入口首包 JS（gzip）保持在基线 `<= 300KB` 内。

### 5.3 Phase 3A 主数据通用件与核心页面

`@risk-platform/shared-ui` 新增导出（见 `packages/shared-ui/src/index.ts`）：

- `useTablePreference(tableId)`：对接 `GET/PUT /api/v1/platform/preferences/table-sort/{tableId}`（`sys_table_sort`），为 `<FinanceTable>` 提供 `preferenceLoader` / `preferenceSaver`，自动持久化并恢复列排序（`sorting`）与列显隐（`columnVisibility`），兼容读取历史数组格式。
- `<QueryFilterBar>`：统一折叠筛选条，支持 `title`、`collapsible`、`defaultCollapsed`、`activeCount`，内置查询/重置与折叠按钮，触发 `search`、`reset`、`update:collapsed` 事件，默认插槽放筛选字段、`actions` 插槽放自定义操作。
- `<ImportExportBar>`：统一模板下载 / Excel 上传弹窗 / 异步导出条。接受 `integrationEnabled`、`templateHandler`、`uploadHandler`、`exportHandler`；`integrationEnabled=false`（`capabilities` 不含 `integration`）时整体隐藏；导入校验失败以明细表展示 `{ rowNo, field, reason }` 与 `traceId`，异步导出成功提示前往右上角下载中心。

`apps/risk-portal` 新增主数据 API 封装 `src/api/masterdataApi.ts`（`/api/v1/md/**` 与 `/api/v1/integration/**`）及 5 个核心主数据页（`src/pages/masterdata/`），由路由守卫按权限码与 `capabilities.masterdata` 动态挂载，菜单分组为「主数据管理」：

| 路由 | 组件 | 权限码 | 说明 |
| :--- | :--- | :--- | :--- |
| `/masterdata/portfolios` | `PortfolioListPage.vue` | `md:portfolio:view` | 组合筛选、`<FinanceTable>` 虚拟表格、新增/编辑抽屉、导入导出弹窗、删除守卫 `61001` 提示 |
| `/masterdata/assets` | `AssetListPage.vue` | `md:asset:view` | 标的列表/编辑与赎回计划子抽屉 |
| `/masterdata/classes` | `ClassRulePage.vue` | `md:class:view` | 左侧分类树 + 右侧维度规则/逻辑编辑 |
| `/masterdata/labels` | `LabelSystemPage.vue` | `md:label:view` | 标签维护与批量加标弹窗 |
| `/masterdata/benchmarks` | `BenchmarkCurvePage.vue` | `md:benchmark:view` | 基准方案配置 + 收益率曲线查询与 `<FinanceChart>` 折线预览 |

### 5.4 Phase 3B 核心监控工作台（5 个页面）

`apps/risk-portal/src/api/` 新增 `monitoringApi.ts`、`fivelevelApi.ts`、`threelistApi.ts`（统一走 `httpClient`），`apps/risk-portal/src/pages/` 按切片落地 5 个核心页面，全部复用 `shared-ui` 的 `<FinanceTable>`、`<FinanceChart>`（按需）、`<QueryFilterBar>`、`<ImportExportBar>`、`useTablePreference` 与 `useDict`。路由由 `router/guards.ts` 在登录后按 `capabilities` 模块开关（`monitoring` / `fivelevel` / `threelist`）与权限码动态挂载，菜单分组为「风险监控」「五级分类」「三单管理」：

| 路由 | 组件 | 能力开关（capability） | 权限码 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| `/monitoring/overview` | `monitoring/MonitoringOverviewPage.vue` | `monitoring` | `monitoring:overview:view` | 预警/违规统计卡、趋势折线图（`<FinanceChart>`）、风险分析结果分页与穿透下钻明细 |
| `/monitoring/indicators` | `monitoring/IndicatorConfigPage.vue` | `monitoring` | `monitoring:config:view` | 监督指标列表/维护、规则与参数维护、组合监控点绑定、特定资产维护 Tab |
| `/monitoring/rectifications` | `monitoring/RectifyAndLogPage.vue` | `monitoring` | `monitoring:rectify:view` | 整改主单与明细跟踪 Tab、`li_isup_log` 监控日志查询 Tab |
| `/fivelevel/workbench` | `fivelevel/FiveLevelWorkbenchPage.vue` | `fivelevel` | `fivelevel:view` | 多维筛选、单条/批量确认弹窗、历史批次快照、风险日志抽屉与导出 |
| `/threelist/overview` | `threelist/ThreeListPage.vue` | `threelist` | `threelist:view` | 三单汇总/明细 Tab、批次切换、风险日志抽屉、`<ImportExportBar>` 异步导出 |

能力裁剪与守卫行为：

- 后端 `/api/v1/platform/capabilities` 仅返回已启用模块；当 `capabilities` 仅含 `monitoring`（关闭 `fivelevel` / `threelist`）时，侧边栏自动隐藏「五级分类」「三单管理」菜单，直接访问 `/fivelevel/workbench` 或 `/threelist/overview` 会被路由守卫拦截并跳转 `/403`。
- 权限码缺失时对应菜单与路由同样不挂载；表格偏好通过 `useTablePreference` 持久化至 `sys_table_sort`。
- 未开发 `visualconfig` SQL 调试界面；Phase 3C 绩效归因等 4 个核心页面见 5.4.1，Phase 3D 压力测试 3 个核心页面见 5.4.2。

### 5.4.1 Phase 3C 核心绩效页面（4 个页面）

`apps/risk-portal/src/api/performanceApi.ts` 统一封装 `/api/v1/performance/**` 接口（规模分档、同业竞争组、胜率分析、收益分解与归因、组合报告），并导出 `sanitizeReportHtml` / `toSafePreviewText` 白名单净化工具。`apps/risk-portal/src/pages/performance/` 落地 4 个核心页面，全部复用 `shared-ui` 的 `<FinanceTable>`、`<FinanceChart>`（按需）、`<QueryFilterBar>`、`<ImportExportBar>` 与 `useTablePreference`；路由由 `router/guards.ts` 按 `capabilities.performance` 与权限码动态挂载到菜单分组「绩效分析」：

| 路由 | 组件 | 能力开关（capability） | 权限码 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| `/performance/winrate` | `performance/WinRateAnalysisPage.vue` | `performance` | `performance:winrate:view` | 组合/日期筛选、核心 KPI 摘要、净值/收益/回撤 `<FinanceChart>` 折线图、胜率指标 `<FinanceTable>` 分页 |
| `/performance/attribution` | `performance/AttributionPage.vue` | `performance` | `performance:attribution:view` | Brinson / Campisi / 资产贡献 Tab 切换与柱状拆解图、MySQL `tm_campisi_mapping` 映射配置抽屉、异步重算触发 |
| `/performance/competition-groups` | `performance/CompetitionGroupPage.vue` | `performance` | `performance:group:view` | 同业组列表、成员对比与排名表，内置「规模分档配置」抽屉对接 `user_scale_config` |
| `/performance/reports` | `performance/PortfolioReportPage.vue` | `performance` | `performance:report:view` | 面板/模板/历史报告快照列表、白名单净化纯文本安全预览（严禁裸 `v-html`）、评论抽屉与异步导出 |

能力裁剪与安全约定：

- 当 `capabilities` 不含 `performance` 时，侧边栏自动隐藏「绩效分析」菜单，4 条绩效路由不挂载，直访 `/performance/winrate`、`/performance/attribution`、`/performance/competition-groups`、`/performance/reports` 均被守卫重定向至 `/403`。
- 报告内容预览先经前端白名单净化并转换为纯文本后以普通文本插值渲染，不使用 `v-html`；后端同时执行服务端 `HtmlSanitizer` 白名单过滤。
- 报告异步导出经 `/api/v1/performance/reports/exports` 提交，结果在下载中心查看。

### 5.4.2 Phase 3D 核心压测页面（3 个页面，全站累计 22 页）

`apps/risk-portal/src/api/stresstestApi.ts` 统一封装 `/api/v1/stresstest/**` 接口（情景/模板/流动性系数配置、任务提交/取消/查询、结果组合与资产穿透、`CALC_PROC` 解释、流动性读模型、异步导出与 `riskfactorcalc` 敏感度试算）。`apps/risk-portal/src/pages/stresstest/` 落地 3 个核心页面，全部复用 `shared-ui` 的 `<FinanceTable>`、`<FinanceChart>`（按需）、`<QueryFilterBar>`、`<ImportExportBar>`、`useTablePreference` 与 `useTaskProgress`；路由由 `router/guards.ts` 按 `capabilities.stresstest` 与权限码动态挂载到菜单分组「压力测试」：

| 路由 | 组件 | 能力开关（capability） | 权限码 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| `/stresstest/config` | `stresstest/StressConfigPage.vue` | `stresstest` | `stresstest:config:view` | 压测情景、模板与流动性折算系数 Tab 页，支持冲击参数表单编辑、新建/编辑/删除 |
| `/stresstest/tasks` | `stresstest/StressTaskPage.vue` | `stresstest` | `stresstest:task:view` | 任务发起抽屉（可选组合/模板/情景/引擎）、任务历史列表、接入 `useTaskProgress` 展示 SSE 实时进度条与取消按钮，完成后跳转结果页 |
| `/stresstest/results` | `stresstest/StressResultPage.vue` | `stresstest` | `stresstest:result:view` | 组合级汇总表与柱状对比图、资产级穿透下钻、点击指标值弹出 `CALC_PROC` 可解释性抽屉、内置 `riskfactorcalc` 敏感度即时试算 Tab 与异步导出 |

能力裁剪与说明：

- 全站核心页面累计 **22 页**：中台运维 5 + 主数据 5 + 风险监控 3 + 五级分类 1 + 三单管理 1 + 绩效 4 + 压力测试 3。
- 当 `capabilities` 不含 `stresstest` 时，侧边栏自动隐藏「压力测试」菜单，3 条压测路由不挂载，直访 `/stresstest/config`、`/stresstest/tasks`、`/stresstest/results` 均被守卫重定向至 `/403`。
- 敏感度试算调用 `/api/v1/stresstest/factor-calc/simulate`，实时展示 `BigDecimal` 格式化净值变动与计算公式；压测结果异步导出经 `/api/v1/stresstest/results/{testId}/exports` 提交，结果在下载中心查看。

### 5.5 Nginx 部署说明

标准模板 `deploy/nginx/risk-platform.conf` 为可直接独立校验的全量配置：

- `location /`：`try_files $uri $uri/ /index.html;` 支持 SPA History 路由兜底。
- `location = /index.html`：禁用缓存；`location ^~ /assets/`：指纹资源长缓存（`immutable`）。
- `location ^~ /api/v1/acl/tasks/`：关闭 `proxy_buffering` / `proxy_cache`，设置 `proxy_read_timeout 3600s` 与 `add_header X-Accel-Buffering no always;`，保障 SSE 长连接实时推送。
- `location ^~ /api/v1/`：反向代理至 `risk-app`，透传 `X-Real-IP`、`X-Forwarded-For`、`X-Request-Id` 与 `Authorization`。
- 模板不包含任何历史系统路径代理，仅承担 SPA 静态托管与 `/api/v1/**` 反代。

Docker 多阶段构建（构建上下文为 `risk-platform-ui/` 根目录）：

```bash
cd F:\company\risk-platform-ui
docker build -f deploy/docker/Dockerfile -t risk-platform-ui:latest .
# 需要装配客户扩展时：
docker build --build-arg VITE_CUST_EXT=smoke -f deploy/docker/Dockerfile -t risk-platform-ui:smoke .
```

> 容器化部署时，Nginx 中的 `upstream risk_app_backend` 已指向 Docker Compose 服务名 `risk-app:8080`（容器内 `127.0.0.1` 指向当前 Nginx 容器自身，不能用于跨容器反代）。

### 5.6 与后端 `docker-compose.yml` 联动部署及常见排查

后端编排位于 `risk-platform-backend/deploy/docker/docker-compose.yml`，直接复用本仓库 `deploy/docker/Dockerfile` 与 `deploy/nginx/risk-platform.conf`，构建上下文为本仓库根目录。后端启动命令：

```bash
cd F:\company\risk-platform-backend\deploy\docker
cp -n .env.example .env
docker compose up -d --build
```

4 容器访问地址：

| 服务 | 访问/映射 | 说明 |
| :--- | :--- | :--- |
| `risk-portal`（Nginx） | `http://localhost:8080` | 唯一推荐入口；静态托管 SPA，并将 `/api/v1/**` 反代至 `risk-app:8080` |
| `risk-app`（Spring Boot） | `http://localhost:18080` | 直连调试/健康检查 `http://localhost:18080/actuator/health` |
| `mysql` | `localhost:13306` → 容器 `3306` | 业务库 `cebrisk`（首次启动执行 88 张精简表 + 合成种子） |
| `clickhouse` | `localhost:18123` → `8123`，`localhost:19000` → `9000` | 副库 `chdb`（首次启动执行 46 张精简表 + 合成种子） |

常见排查项：

| 现象 | 排查步骤 |
| :--- | :--- |
| 登录后中文菜单为空或缺少页面 | ① 确认用 `padmin / Admin@12345` 登录并查看 `GET /api/v1/platform/profile` 的 `permissions`/`menus` 是否包含对应权限与模块；② 检查 MySQL 是否已初始化 `tm_module`、`tm_role_module_permit`（种子脚本 `deploy/docker/initdb/mysql/02_demo_seed_mysql.sql`、`04_phase3c_demo_seed_mysql.sql`、`05_phase3d_demo_seed_mysql.sql`）；③ 确认 `GET /api/v1/platform/capabilities` 返回所需 `masterdata`/`monitoring`/`fivelevel`/`threelist`/`performance`/`stresstest` 模块且未在 `.env` 中关闭对应 `FEATURES_*_ENABLED`（含 `FEATURES_STRESSTEST_ENABLED`）；④ 旧 Token/缓存导致时清理 `localStorage` 后重新登录。 |
| SSE 进度不实时、整包返回或长时间挂起 | ① 确认浏览器请求的是门户地址 `/api/v1/acl/tasks/<taskId>/events/stream`（经 Nginx），而非绕过代理；② 核对 `deploy/nginx/risk-platform.conf` 的 `location ^~ /api/v1/acl/tasks/` 保留 `proxy_buffering off;`、`proxy_cache off;`、`chunked_transfer_encoding off;` 与 `add_header X-Accel-Buffering no always;`；③ 确认上游代理/网关未开启缓冲；④ 用 `curl -N -H "Authorization: Bearer <token>" http://localhost:8080/api/v1/acl/tasks/<taskId>/events/stream` 验证直连流式输出，必要时 `docker compose restart risk-portal`。 |
| 接口 404/502 或代理地址错误 | `httpClient` 使用同源 `/api/v1/**`：容器内由 Nginx 的 `upstream risk_app_backend`（`risk-app:8080`）转发；宿主机直连后端用 `http://localhost:18080`，不要使用 `127.0.0.1:8080` 访问后端（该地址是门户 Nginx）；本地 Vite 开发通过 `VITE_API_TARGET` 指向后端（默认 `http://127.0.0.1:8080`）；修改 Nginx 配置后需重新构建/重启 `risk-portal` 容器，并检查 `docker compose ps` 中 `risk-app` 是否 `healthy`。 |
| 登录页验证码/接口 401 | 确认通过门户访问且时间正常；`/api/v1/platform/profile`、`/api/v1/platform/capabilities` 等受保护接口需先登录携带 Bearer Token；可运行后端 `deploy/docker/smoke-test.ps1` 复核完整登录链路。 |

### 5.7 Phase 4B 双主题设计体系、17 业务页精修与驾驶舱演示指引

- **设计体系**：`packages/shared-ui/src/theme/tokens.css` 提供 `light` / `dark` 双主题 CSS Token（纯 Token 驱动、零重复模板），`useTheme()` 负责切换与持久化；`FinanceTable`、`FinanceChart`、`QueryFilterBar`、`KpiMetricStrip`、`DetailDrawer` 为统一通用件。
- **壳层与登录页**：`LoginPage.vue` 左右分栏现代机构登录；`PortalLayout.vue` 提供可折叠侧边栏、顶部业务日、`lite`/`full` 规格徽标、明暗主题切换、下载中心入口与用户信息；`DownloadCenterDrawer.vue` 统一导出任务进度与状态层级。
- **驾驶舱与 17 个业务页**：`HomePage.vue` 升级为高管风控绩效总览驾驶舱（KPI 带 + 双栏主图 + 按 `capabilities` 自动裁剪的切片卡片网格）；17 页完成 KPI 摘要条、右侧详情抽屉、宽表字段分组冻结、报告安全预览抽屉与 `CALC_PROC` 公式步骤抽屉精修：
  - 主数据 5 页：组合/标的顶部 `KpiMetricStrip`、行点击 `DetailDrawer`（基础属性、代销机构/销售区域标签、赎回计划）；分类树/曲线列表 280px 固定宽 + 右侧自适应；收益率曲线双主题自适应与精准期限点悬浮。
  - 风险监控/五级/三单 5 页：监控概览 KPI 与趋势/分布图联动筛选；统一分段 Tab 与 `StatusTag` 语义色；五级/三单宽表 4 档字段分组（核心概览/风险评级/交易对手与增信/全部列）+ 首两列冻结；整改明细、风险日志与历史快照统一收进 `DetailDrawer`。
  - 绩效归因 4 页：收益/回撤/夏普/胜率 KPI 条与图表/明细联动；同业排名高亮当前组合与分位条；报告安全预览使用 `DetailDrawer` 且仅渲染净化纯文本（无裸 `v-html`）。
  - 压力测试 3 页：冲击参数表单分组卡片化；任务列表内嵌 `QUEUED → LOADING → CALCULATING → SUCCEEDED` SSE 实时阶段进度条；结果页轻度/中度/重度三档对比卡片 + 点击任意指标值打开等宽高亮 `CALC_PROC` 步骤抽屉。
- **驾驶舱演示指引**：使用后端 `docker compose` 启动完整沙箱（`full` 使用 `deploy/docker/.env.full.example`，`lite` 使用 `.env.lite.example`），登录 `padmin / Admin@12345` 进入首页即可查看由 `07_phase4b_rich_demo_seed_*` 提供的 20+ 组合、45 个交易日连续净值/收益曲线与多级预警 KPI；顶部切换明暗主题，逐页体验 17 个业务页的 KPI 条、详情抽屉、宽表分组冻结与 `CALC_PROC` 交互；`lite` 模式下仅显示 `masterdata` + `monitoring` + `integration` 菜单且首页自动隐藏其余切片卡片。
- **验收记录**：双主题对比度、1440×900/1920×1080 分辨率、双规格与全量命令结果见 `docs/UI_VISUAL_QA_CHECKLIST.md`。

## 6. 验收测试命令

```bash
cd F:\company\risk-platform-ui

# 全量类型检查、代码规范、单测与生产构建
pnpm -r typecheck
pnpm -r lint
pnpm -r test
pnpm --filter @risk-platform/risk-portal build

# 验证带客户扩展槽的构建（Bash）
VITE_CUST_EXT=smoke pnpm --filter @risk-platform/risk-portal build

# 验证带客户扩展槽的构建（PowerShell）
$env:VITE_CUST_EXT='smoke'; pnpm --filter @risk-platform/risk-portal build

# Nginx 配置语法校验（需本机已安装 nginx，在仓库根目录执行）
nginx -t -c deploy/nginx/risk-platform.conf
```

主入口构建体积检查（可选）：

```bash
node -e "const fs=require('fs'),z=require('zlib'),p='apps/risk-portal/dist/assets';for(const f of fs.readdirSync(p)){if(f.endsWith('.js'))console.log(f,z.gzipSync(fs.readFileSync(p+'/'+f)).length)}"
```

## 7. Phase 4A / 4B 收官说明

- **Phase 4A 增量**：
  - **`datamid-admin` 声明式语义视图入口**：新增最简 `packages/datamid-admin/src/pages/SemanticViewAdminPage.vue`（已由 `createDatamidAdminRoutes()` 挂载），提供语义视图列表、预览试跑（`POST /api/v1/datamid/semantic/views/{viewCode}/query`）与一键导出（`POST /api/v1/datamid/semantic/views/{viewCode}/export`）。
  - **中台运维入口**：`datamid-admin` 现包含 6 个页面（数据源管理、模型调试与试跑、ETL 插件与跑批、ACL 任务监控、缓存治理、声明式语义视图配置），路由与权限/能力守卫保持既有约定。
- **Phase 4B 收官**：已完成双主题金融 Design System、`shared-ui` 通用件升级与新增（`KpiMetricStrip`/`DetailDrawer`）、登录页/门户壳层/下载中心重塑、HomePage 驾驶舱与 17 个业务页信息密度与交互下钻精修；双主题 × 双分辨率 × 双规格巡检结果记录于 `docs/UI_VISUAL_QA_CHECKLIST.md`，整套新风险绩效平台重构正式收官。
- **前端验收命令**（保持不变）：

```bash
cd F:\company\risk-platform-ui
pnpm -r typecheck
pnpm -r lint
pnpm -r test
pnpm --filter @risk-platform/risk-portal build
```
