# ShopifyGEO

**[商家接入指南](docs/merchant/README.md)** · 用 Google 账号登录，首次自动注册。一个账号可管理多家 Shopify 店铺。每家店授权 Shopify 后，再按需连接 GSC 或 GA4。使用在线工作台无需本地安装。

面向 Shopify 独立站运营和内容团队的中文 SEO 与生成式引擎优化（GEO）工作台。

**哪些页面值得先改？AI 回答引用了谁？改完文章，搜索点击和购买收入有没有变化？** ShopifyGEO 把搜索、引用和转化数据按店铺和页面整理到一起。你可以查看原始证据，把建议加入内容计划，再回到同一篇文章核对效果。

[本地启动](#本地启动) · [接入店铺](#接入店铺) · [功能指南](#功能指南) · [参与贡献](CONTRIBUTING.md) · [开发进度](docs/PROGRESS.md)

![ShopifyGEO 搜索研究工作台，按市场和设备查看 HeyIce 的关键词、搜索曝光、点击及排名变化](docs/heyice-research.png)

*工作台预览使用 HeyIce 嘻哈首饰的模拟数据。图中的排名和流量仅供演示。*

## 本地启动

当前版本 **0.9.9**。以下步骤适用于 macOS，使用 Node.js 26 和 npm 11.21.3。

```sh
git clone https://github.com/Jack-gif-ui/shopifygeo.git
cd shopifygeo
npm ci
npm run setup
npm run dev
```

打开 [http://127.0.0.1:3210](http://127.0.0.1:3210)。首次运行 `setup` 会下载并启动 PostgreSQL 17，创建 `apps/web/.env.local`，生成 Prisma Client 并执行数据库迁移。

日常开发只需在仓库根目录运行 `npm run dev`。该命令会启动已经初始化的本机数据库。使用外部数据库时请按[贡献指南](CONTRIBUTING.md#准备开发环境)配置。用 Ctrl+C 停止前端，`npm run db:stop` 可单独关闭本机数据库。

- **先看演示**　访问 `/demo` 或下方 HeyIce 案例，无需登录或配置外部服务。
- **使用自己的店铺**　在 `apps/web/.env.local` 配置 [Google 登录](deploy/README.md#google-登录与旧账号)，登记 `http://127.0.0.1:3210/api/auth/callback/google`，重启后点「使用 Google 账号继续」。账号、店铺和任务保存在本机数据库。

### 用 HeyIce 试一次内容优化

在本机服务启动后，按顺序打开以下三个案例。每页使用独立的模拟样本，方便重复操作。

| 步骤 | 动手试试 |
| --- | --- |
| 1. [搜索研究](http://127.0.0.1:3210/heyice/research) | 在「竞品对比」选择 `cuban link vs tennis chain`，查看两次快照。排名从第 9 位升至第 6 位，排在前面的页面回答了哪些问题？ |
| 2. [内容创作](http://127.0.0.1:3210/heyice) | 打开古巴链和网球链的对比指南，试着加入缺少依据的材质描述 `solid gold`，查看审核提示。修正后模拟创建 Shopify 草稿。 |
| 3. [文章复盘](http://127.0.0.1:3210/heyice/impact) | 选择同一主题的文章，对比改版前后各 14 天的搜索点击、AI 来源会话和购买收入，再展开回答片段核对引用。 |

演示草稿只保存在当前浏览器。案例不会写入你的 Shopify 店铺，也不会计入正式报表。

## 服务器部署

日常开发使用 `main`，AWS 从 `production` 构建。线上镜像关闭演示工作台及 HeyIce 案例。

[Lightsail 部署说明](deploy/README.md)介绍独立运行、账号管理和旧站替换。仅替换原 GEOFlow26 单站时才使用 `replace`，确认后会永久删除旧站数据。

## 接入店铺

1. 在「店铺管理」添加店铺的永久域名，如 `your-store.myshopify.com`。按 [Shopify 接入指南](docs/SHOPIFY.md) 配置应用，在「管理连接」完成授权，再到「站点诊断 → 页面诊断」同步商品与文章。
2. 在「管理连接 → 数据连接」分别连接 [Google Search Console（GSC）](docs/SEARCH.md) 和 [Google Analytics 4（GA4）](docs/TRAFFIC.md)。可只连接其中一项。暂时没有 Google 账号权限时，也可以在页面诊断导入 [GSC 示例 CSV](docs/Pages.csv)。
3. 选择与店铺主域名匹配的站点或媒体资源，先同步 7 天。在[数据核对](docs/RECONCILIATION.md)中检查日期覆盖，再挑一个页面与原平台对照。缺失记录和真实零值需要区分。

> Shopify 默认只读。启用内容写入并重新授权后，审核通过的文章可手动保存为 Shopify 草稿，系统不会自动发布。付费采样、外部模型和每日 Google 同步默认关闭。

## 功能指南

| 运营问题 | 相关文档 | 本机演示 |
| --- | --- | --- |
| 最近哪些指标异常，应该先处理哪一页？ | [经营总览](docs/OVERVIEW.md) · [预警、周报与效果复查](docs/OPERATIONS.md) | [经营总览](http://127.0.0.1:3210/heyice/overview) |
| 页面能否被抓取，内链和结构化数据有何问题？ | [技术审计](docs/AUDIT.md) | [审计证据](http://127.0.0.1:3210/heyice/audit) |
| 哪些关键词有曝光却很少被点击？ | [搜索研究](docs/RESEARCH.md) · [GSC 深度分析](docs/GSC.md) | [搜索表现](http://127.0.0.1:3210/heyice/gsc) |
| 哪些问题下 AI 只引用了竞品？ | [引用监测](docs/MONITOR.md) · [竞品分析](docs/INSIGHTS.md) | [引用竞争](http://127.0.0.1:3210/heyice/competition) |
| 哪些建议值得写进下一篇文章？ | [优化建议](docs/SUGGESTIONS.md) · [创作与审核](docs/STUDIO.md) | [建议清单](http://127.0.0.1:3210/heyice/suggestions) |
| 哪些来源和落地页带来了购买？ | [流量归因](docs/TRAFFIC.md) · [电商转化](docs/COMMERCE.md) | [转化分析](http://127.0.0.1:3210/heyice/commerce) |
| 改版后表现如何，文章关联了哪些商品？ | [文章复盘](docs/IMPACT.md) · [商业价值](docs/INSIGHTS.md) | [商品路径](http://127.0.0.1:3210/heyice/value) |

解读报表时请分开看三类数据。GSC 记录 Google 搜索表现，AI 主动采样记录特定问题的回答与引用，GA4 记录可识别来源的访问和转化。一次引用不代表一次访问，前后期的收入变化也不能单独证明改版的效果。

## 开发与贡献者

工作台使用 Next.js 16、React 19、TypeScript、Tailwind CSS 4、shadcn/ui 和 ECharts，数据由 Prisma 与 PostgreSQL 管理。

项目由 [@Jack-gif-ui](https://github.com/Jack-gif-ui) 维护。欢迎提交可复现的问题、改进文档或贡献代码。请先阅读[贡献指南](CONTRIBUTING.md)，也可以查看 [GitHub 贡献者记录](https://github.com/Jack-gif-ui/shopifygeo/graphs/contributors)。

- **产品**　[产品范围](docs/PRD.md) · [界面规范](docs/UI_DESIGN.md) · [路线图](docs/ROADMAP.md)
- **工程**　[架构](docs/ARCHITECTURE.md) · [技术栈](docs/TECH_STACK.md) · [数据设计](docs/DATABASE.md) · [接口](docs/API.md) · [技术决策](docs/DECISIONS.md)
- **说明**　[第三方资源与署名](NOTICE.md)
