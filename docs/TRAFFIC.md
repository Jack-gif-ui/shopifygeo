# 搜索与流量归因

在[工作台](https://localhost:3458/#traffic)切到目标店铺，打开「流量归因」。没有配置 Google 时，可以直接查看已同步的目录及引用记录，也可在「页面诊断」导入 GSC 网页 CSV，再选择完全相同的日期范围。演示数据不会写入真实报表。

## 真实账号联调

1. 确认店铺已授权 Shopify，主域名正确。在 [Google Cloud](https://console.cloud.google.com/) 的同一个项目中启用 Search Console API、Google Analytics Admin API 和 Google Analytics Data API。按[网页应用 OAuth 指南](https://developers.google.com/identity/protocols/oauth2/web-server)配置同意屏幕、测试用户和 Web 客户端。
2. 登记授权中心显示的回调。本机 HTTPS 使用 `https://localhost:3458/api/google/callback`。把 `GOOGLE_CLIENT_ID` 和 `GOOGLE_CLIENT_SECRET` 仅写入 `apps/web/.env.local`。保留原有令牌加密密钥，重启应用。
3. 进入[店铺管理](https://localhost:3458/#sources)，在「管理连接 → 数据连接」内按需点击「连接 GSC」或「连接 GA」。[GSC](SEARCH.md) 只申请 webmasters.readonly，GA 申请 analytics.readonly、openid 和 email。两者可以按任意顺序授权。授权一项会保留另一项的资源，旧版联合授权仍可用。若只接 GA，无需配置 Search Console 站点。
4. 点击「选择数据资源」。选择与店铺匹配的 GSC 站点及对应的 GA4 媒体资源，可以只选一项。GA4 列表来自 [Google Analytics Admin API](https://developers.google.com/analytics/devguides/config/admin/v1/rest/v1beta/accountSummaries/list)。请核对资源编号，查询只取当前主机名的记录。开发店和正式站的域名不同，可能没有数据。
5. 在「流量归因」先查看并同步 7 天，核对原平台一条有流量的商品或文章和一个零点击页面。检查「流量来源」「搜索关键词」「每日明细」。单页「查看来源」可核对 AI 来源、互动、关键事件和购买金额。CSV 导出包含当前筛选命中的所有行。创建优化任务只生成店内草稿。
6. 每日同步默认关闭。开启后，运行中的 Node 服务每分钟检查到期店铺，首次执行后约每 24 小时更新截至 UTC 日期前 3 天的 7 天，失败约 1 小时后重试。电脑休眠或服务停止期间无法运行，长期停机后请手动补齐，单次最多 31 天。重新授权或保存资源后需要再次开启。「断开 Google」会一并清除本店的 GSC 和 GA 令牌、停止调度，旧日报保留在数据库中，重新关联相同资源和主域名后可见。撤回 Google 侧访问需在 Google 账号管理第三方授权。

## 如何理解一篇文章的结果

- [GSC 网页搜索](https://developers.google.com/webmaster-tools/v1/searchanalytics/query)整体已经包含生成式 AI 搜索。AI 范围自 2026 年 5 月 18 日起可用，不提供排名。工作台按页面汇总曝光和点击，CTR 按总点击除以总曝光计算，平均排名按曝光加权。查询词单独取数，匿名词和部分长尾数据可能缺失。仅当所选期间同一范围没有日报时才使用匹配起止日期的整期 CSV。
- 引用次数统计时段内有效的监测回答，同一回答中的重复链接只计一次。自动采样和人工录入分列。失败的采样不算未引用。页面诊断里的历史人工核验单独保留。匹配时忽略片段、UTM 和常见广告点击参数，保留商品变体等业务参数。
- [GA4 报表](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport)按落地页和会话来源、媒介汇总。访客按日去重，仅展示在每日明细。[关键事件与购买收入](https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema)依赖网站已部署的跟踪，收入采用资源币种，混合或缺失币种时隐藏。金额用于分析，不代表 Shopify 财务对账结果。
- 仅将明确匹配的来源名称或域名计入可识别 AI 会话。例如 chatgpt.com、gemini.google.com 和 perplexity.ai。直接访问、来源缺失和合并行归入「无法归因」。来源标签可能被改写或丢失。Google 自然搜索不推断为 AI 来源。回答引用、搜索曝光、会话购买是三个不同的观察结果，不能从汇总数据推断某一次引用直接促成了某笔订单。
- GSC 用太平洋时间，GA4 用媒体资源时区，引用用 UTC。日期是各自的报告日。已同步天数指成功查询的日期数，可能含空结果。无记录显示「—」，有记录的零值显示 0。数据源独立提交，失败保留上次数据。Google 可能返回部分行，GA4 的抽样、合并行和阈值标记会显示提示。本版本服务端按期汇总，单次每种明细查询最多处理 15 万行，超限请缩短日期范围。报表和 CSV 可能含搜索词及网址参数，请按店铺数据要求保管。
