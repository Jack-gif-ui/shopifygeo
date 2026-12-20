# ShopifyGEO

面向 Shopify 独立站的中文 SEO 与 GEO 工作台。0.9.9 版支持内容商业价值、AI 引用竞争、全店经营总览、异常预警、经营周报、优化效果复查、多店铺、Shopify 只读同步、页面诊断、Google 搜索表现对比、AI 引用监测、GA4 流量归因、搜索研究、内容创作、审核、文章复盘与技术 SEO 审计。

[内容商业价值](https://localhost:3458/#value) · [HeyIce 商品路径案例](https://localhost:3458/heyice/value)。查看文章与商品关系、转化分组、匿名商品路径和预计 ROI。

[AI 引用竞争](https://localhost:3458/#competition) · [HeyIce 竞品案例](https://localhost:3458/heyice/competition) · [两个模块的使用与核对说明](docs/INSIGHTS.md)。查找竞品独有的引用问题和高频外部网页，导出证据并创建优化任务。

[经营总览](https://localhost:3458/#overview) · [HeyIce 经营案例](https://localhost:3458/heyice/overview) · [指标说明](docs/OVERVIEW.md)。按店铺查看 7、14、28 天搜索和转化趋势、AI 引用与优先处理页面。

在经营总览展开「经营提醒」，从异常证据创建优化任务。完成带有本店网址的任务后，在[效果复查](https://localhost:3458/#reviews)查看第 7、14、28 天的观察结果。预警规则和站内提醒偏好可按店铺设置。详见[经营预警、周报与效果复查](docs/OPERATIONS.md)。

[店铺管理与数据源设置](https://localhost:3458/#sources)集中管理 Shopify、Search Console、GA4 和同步。点击「管理连接」进入当前店铺的独立设置页，选择数据连接、[数据核对](docs/RECONCILIATION.md)、预警通知、服务配置或数据预览。通过数据核对，可按来源补齐缺失日报，并核对全店或单页的后台数字。站点诊断包含页面诊断、技术审计。内容中心包含内容计划、优化建议、内容创作、文章复盘、商业价值和效果复查。

[HeyIce 优化建议案例](https://localhost:3458/heyice/suggestions) · [店铺优化建议](https://localhost:3458/#suggestions) · [建议规则与任务说明](docs/SUGGESTIONS.md)。合并 GSC、GA4、AI 引用和技术审计结果，按优先级查看证据并加入内容计划。

[HeyIce 电商转化案例](https://localhost:3458/heyice/commerce) · [店铺电商转化](https://localhost:3458/#commerce) · [归因与指标说明](docs/COMMERCE.md)。按来源和落地页查看加购、开始结账、购买会话率和收入。

[HeyIce GSC 案例](https://localhost:3458/heyice/gsc) · [店铺 GSC 深度分析](https://localhost:3458/#gsc) · [回填与数据说明](docs/GSC.md)。按国家和设备查看关键词、落地页、排名变化和 Google AI 搜索。

[HeyIce 模拟审计](https://localhost:3458/heyice/audit) · [店铺技术审计](https://localhost:3458/#audit) · [审计范围与证据说明](docs/AUDIT.md)。检查 HTML、内链、结构化数据，可单独查询 Google 索引状态。

[HeyIce 文章复盘](https://localhost:3458/heyice/impact) · [店铺文章复盘](https://localhost:3458/#impact) · [使用与数据说明](docs/IMPACT.md)。按 URL 查看发布后或改版前后的等长周期，核对 AI 引用证据及 GA4 落地页收入。

[HeyIce 搜索研究案例](https://localhost:3458/heyice/research) · [店铺搜索研究](https://localhost:3458/#research) · [竞品与排名说明](docs/RESEARCH.md)。支持手动录入和关键词导出，可选的 SerpApi 查询默认关闭。

[HeyIce 嘻哈首饰案例](https://localhost:3458/heyice) · [正式内容中心](https://localhost:3458/#studio) · [写作与草稿接入指南](docs/STUDIO.md)。示例可离线编辑，外部模型和 Shopify 草稿写入默认关闭。

[进入流量归因](https://localhost:3458/#traffic) · [Google 授权、同步与报表解读](docs/TRAFFIC.md)。支持按 URL 查看 AI 来源的会话、关键事件和购买收入，每日同步默认关闭。

[进入监测中心](https://localhost:3458/#monitor) · [配置与使用说明](docs/MONITOR.md)。支持人工录入和四平台自动采样，付费请求默认关闭。

- [本机工作台](http://127.0.0.1:3210/)使用 PostgreSQL 保存账号、店铺和任务。首次使用请创建账号，密码至少 10 个字符。
- [演示店铺](http://127.0.0.1:3210/demo)可免登录查看。DearDeer、搜索趋势和四渠道引用均为示例，数据截止 2026-12-17。演示草稿保存在当前浏览器。
- 真实店铺需用永久域名添加。请按[接入指南](docs/SHOPIFY.md)配置应用。授权后到[页面诊断](https://localhost:3458/#catalog)同步目录。使用 [Search Console 接入指南](docs/SEARCH.md)导入或同步网页报表。店铺管理中「管理连接」的临时预览不会写入报表。

## 当前 Mac 的 Shopify 授权联调

使用 `pnpm db:start`、`pnpm shopify:check:https` 和 `pnpm start:https`。在 [本机 HTTPS 工作台](https://localhost:3458/) 登录，回调地址为 `https://localhost:3458/api/shopify/callback`。该启动方式依赖当前 Mac 的本地证书和已有构建。详见[接入指南](docs/SHOPIFY.md)。

## 在 Mac 启动

使用 Node.js 26 与 pnpm 12.3.4。在项目根目录运行。

```sh
pnpm install --frozen-lockfile
pnpm run setup
pnpm dev
```

首次 setup 下载本机平台 PostgreSQL 17，在 `.local/postgres` 初始化数据目录，生成 `apps/web/.env.local`，启动数据库、生成 Prisma Client 并应用迁移。已有数据库升级时运行 `pnpm run setup` 应用新增迁移，然后 `pnpm dev` 或重新构建。也可用 `pnpm build` 后接 `pnpm start` 预览生产构建。两种模式共用 127.0.0.1 的 3210 端口，需分开运行。使用 Ctrl+C 停止前端，`pnpm db:stop` 关闭本地数据库，数据保留。

本地数据库仅监听 127.0.0.1 的 55432 端口。请分开妥善备份数据库和环境密钥，勿提交到版本库。若使用外部 PostgreSQL，按照 .env.example 配置独立的环境文件，运行 db:generate 和 db:migrate，跳过本地数据库脚本。当前为本机开发版本，开放注册，未配置邮件验证、找回密码或生产备份。

## 验收

1. 添加两家店铺，在第一家创建任务，切到第二家，再切回并刷新。任务应只在第一家出现。
2. 在店铺管理查看「应用设置」。配置后，从目标店铺的「管理连接」发起授权，在「站点诊断 → 页面诊断」同步商品与文章。商家授权前也能手动导入[示例报表](docs/Pages.csv)。
3. 在演示店铺切换周期、平台和页面，查看问题与引用明细。按 ⌘K 搜索，按 Esc 关闭弹窗。

在本机数据库启动、使用默认本机地址的情况下运行测试。浏览器测试需要 Chrome，会复用 3210 上的服务，请确认正在运行本次构建。测试使用临时账号和模拟 Shopify 响应。

```sh
pnpm check
pnpm test
pnpm build
pnpm test:browser
```

## 项目文档

[接入指南](docs/SHOPIFY.md) · [产品范围](docs/PRD.md) · [架构](docs/ARCHITECTURE.md) · [技术栈](docs/TECH_STACK.md) · [数据设计](docs/DATABASE.md) · [界面规范](docs/UI_DESIGN.md) · [接口](docs/API.md) · [开发进度](docs/PROGRESS.md) · [路线图](docs/ROADMAP.md) · [技术决策](docs/DECISIONS.md) · [第三方说明](NOTICE.md)
