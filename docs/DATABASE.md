# 0.6 数据库

当前已应用 [Prisma 模型](../apps/web/prisma/schema.prisma) 和 [初始迁移](../apps/web/prisma/migrations/202612180001_initial/migration.sql)。

- User、Session、Account、Verification 供 Better Auth 使用。
- Shop 归属于 User。用户与永久域名组合唯一，成功授权的 Shopify GID 全局唯一。tokenBox 保存加密令牌，时间字段分别记录访问与刷新过期时间、授权时间和最近读取时间。
- OAuthState 保存一次性摘要、会话 ID、店铺 ID 和过期时间。
- ContentTask 按店铺保存标题、URL、正文、状态和更新时间。移除店铺会级联删除其任务与授权状态，断开授权保留任务。

- [目录迁移](../apps/web/prisma/migrations/202612180002_catalog/migration.sql) 新增 CatalogPage、Observation 和 SearchReport。目录按店铺与 Shopify GID 识别，旧网址放在 aliases。停止返回的资源标为 inactive，仍可查看。Observation 保留当时网址与回答证据。移除店铺会级联删除本地数据。
- [搜索迁移](../apps/web/prisma/migrations/202612190001_search/migration.sql) 将报表主键扩展为店铺、起止日期和搜索范围。Google 站点保存在 googleSite，刷新令牌加密保存在 googleBox，加密上下文按服务和店铺分开。断开连接保留本地快照与任务。

- [监测迁移](../apps/web/prisma/migrations/202612190002_monitor/migration.sql) 增加店铺级 Watch 和回答级 Probe。问题删除后关联记录级联删除。定时任务使用当前店铺授权时间、计划时间和临时执行锁。
- [采样额度迁移](../apps/web/prisma/migrations/202612190003_usage/migration.sql) 在 Shop.probeUsage 保存近期自动采样时间，执行前按店铺加锁并预留名额。

- [归因迁移](../apps/web/prisma/migrations/202612190004_traffic/migration.sql) 新增 TrafficDay，以店铺、数据类型、主域名与资源组合、报告日期为主键。payload 保存该日的搜索页面和关键词，或 GA4 来源、落地页、日访客、时区及币种。Shop 保存授权邮箱、媒体资源标识和名称、下次调度时间、租约及最近执行状态。每类数据独立事务更新，提交前核验租约、授权和店铺归属。移除店铺级联删除日报。

- [内容迁移](../apps/web/prisma/migrations/202612190005_studio/migration.sql) 在 Shop.brandProfile 存放品牌资料。Story 保存稿件、版本号、校验摘要、审核时间、交付状态和远端标识。发送前按版本和状态原子认领。Generation 记录店铺、模型、输入输出令牌和可选估算成本。两表均在店铺删除时级联清理。

## 后续设计草案

下表描述未来的业务模型，实际表结构以迁移为准。

| 实体 | 唯一粒度 | 关键数据 |
|---|---|---|
| workspace_members | 工作空间 + 用户 | 角色和授权状态 |
| shops | 工作空间 + Shopify 店铺 GID | myshopify 域名、前台主域、市场、币种 |
| connections | 店铺 + 提供方 + 资源标识 | 密钥引用、授权范围、过期时间、同步游标 |
| pages | 店铺 + 规范 URL | 类型、语言、资源 GID、当前标题 |
| page_aliases | 店铺 + 历史 URL | 页面 ID、重定向历史 |
| search_daily | 页面 + 日期 + scope + 国家 + 设备 + 搜索类型 | 曝光、点击、数据时区 |
| ai_runs | 独立运行 ID | 问题、渠道、国家、语言、时间、触发状态与证据 |
| citations | 运行 ID + 指向的 URL | 来源原链接、页面 ID、证据位置 |
| analytics_daily | 落地页 + 日期 + 来源 + 币种 | 会话、购买、收入和归因规则 |
| drafts | 店铺 + 草稿 ID | 页面、版本、状态、审核者、远程文章 GID |

所有业务查询先校验工作空间成员与店铺归属。统一 ID 区分不同店铺的同路径页面。保留原始 URL，不擅自删除变体或语言参数。不得把全站汇总行与国家设备细分行重复累计。CTR 使用总点击除以总曝光。

## v0.7 搜索研究

Shop.researchDomains 保存竞品名单，Shop.serpUsage 保存滚动 24 小时付费请求时间。ResearchTerm 的 shopId、keyword、market、device 联合唯一。SerpSnapshot 按 termId 和 capturedAt 索引，payload 保存排名、标题、网址、摘要、相关问题和相关词。按来源各保留六条。移除店铺或词组时级联清理。

## v0.8 文章复盘

第九次迁移为 CatalogPage 添加可空的 publishedAt，保存已发布文章的 UTC ISO 时间。ArticleChange 按 shopId、gid、day 唯一并保存登记时的 url 和 note。目录同步会替换 CatalogPage 行，因此改版记录关联 Shop 并按 GID 与当前网址筛选。移除店铺时级联删除。复盘即时读取 TrafficDay、SearchReport、Probe 和 Story，不另存报表副本。

## v0.9 技术审计

第十次迁移 202612190008_audit 新增 Shop.auditAfter 和 inspectionAfter，用于按店铺限制请求频率。AuditRun 保存 shopId、origin、createdAt 及 JSON 报告，不保存原始网页。每店保留最近五批，删除店铺时级联清理。Google 查询更新最新一批内对应页的索引记录。
