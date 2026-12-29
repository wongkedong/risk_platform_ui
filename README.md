# Risk Platform UI

## 1. 项目定位与目录结构

`risk-platform-ui` 是 Risk Platform 的统一现代前端 Monorepo（Vue 3 + TypeScript + Vite + Vue Router 4），承载 **金融级组件基座 `shared-ui`**、**中台运维管理包 `datamid-admin`** 与 **统一门户工作台 `risk-portal`**。所有后端请求统一走 `/api/v1/**`，生产环境由 Nginx 托管静态产物并反向代理至 `risk-app`。

目录结构（3 个 pnpm Workspace 包）：

```text
risk-platform-ui/
├─ packages/
│  ├─ shared-ui/                 # @risk-platform/shared-ui：主题令牌、httpClient、SSE、权限、虚拟表格、图表、表格偏好/筛选条/导入导出条
│  └─ datamid-admin/             # @risk-platform/datamid-admin：5 个中台运维页 + createDatamidAdminRoutes()
├─ apps/
│  └─ risk-portal/               # @risk-platform/risk-portal：统一登录、多标签工作台、下载中心抽屉、扩展槽
│     ├─ src/api/                # /api/v1/auth、/platform、/md、/integration、/monitoring、/fivelevel、/threelist 接口封装
│     ├─ src/stores/             # authStore（Token/用户/权限码/capabilities）
│     ├─ src/router/             # 动态路由挂载、权限与能力守卫、403/404 兜底、主数据 5 条路由
│     ├─ src/layouts/            # PortalLayout（侧边栏、多标签、平台日、主题、修改密码）
│     ├─ src/pages/              # LoginPage、HomePage、ForbiddenPage、masterdata/ 5 个主数据页、monitoring/ 3 个监控页、fivelevel/ 1 个五级分类页、threelist/ 1 个三单页
│     ├─ src/components/         # DownloadCenterDrawer（下载中心 + SSE 进度通知）
│     ├─ src/extensions/         # registry.ts（registerExtension 协议）、smokeExt.ts（冒烟扩展）
│     └─ tests/                  # Vitest 组件/守卫/扩展/主数据页面单测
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
| Nginx `upstream risk_app_backend` | 部署期 | `127.0.0.1:8080` | `deploy/nginx/risk-platform.conf` 中的后端地址，容器/多机部署时按环境调整 |
| Nginx `root` | 部署期 | `/usr/share/nginx/html` | SPA 静态产物目录，Dockerfile 已将 `apps/risk-portal/dist` 复制到此目录 |
| Token 刷新路径 | 前端运行期 | `/api/v1/auth/refresh` | 由 `shared-ui` 的 `httpClient` 统一处理 Access Token 过期无感刷新 |

安全与主题约定：

- `shared-ui` 的 `httpClient` 自动注入 `Authorization: Bearer <accessToken>` 并解包 `ApiResponse<T>`（`code === "0"` 返回 `data`）。
- 默认 Token Store 使用浏览器存储键 `risk_platform_access_token` / `risk_platform_refresh_token`。
- 明暗主题通过 `useTheme()` 切换，持久化键为 `risk-platform-theme`，根节点同步 `data-theme` 与 `dark` class。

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
- **虚拟表格**：所有列表页使用 `<FinanceTable>`（`@tanstack/vue-table` + `@tanstack/vue-virtual`），数据量 `> 200` 行自动启用虚拟滚动，固定行高默认 `36px`，支持排序/列显隐与偏好读写钩子。
- **图表**：只允许通过 `<FinanceChart>`（`echarts/core` 按需注册），禁止页面全量 `import * as echarts`。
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
- 未开发 `visualconfig` SQL 调试界面及 Phase 3C 绩效归因 / Phase 3D 压力测试页面。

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

> 容器化部署时，Nginx 中的 `upstream risk_app_backend` 需指向实际后端服务地址（容器内 `127.0.0.1` 指向当前 Nginx 容器自身）。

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
