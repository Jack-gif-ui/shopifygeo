# 技术 SEO 审计

## 用 HeyIce 练习

打开 [HeyIce 模拟审计](https://localhost:3458/heyice/audit)，选择 Custom Initial Letter Name Pendant。这件吊坠与一篇定制指南互相链接，但本批从首页走不到它们。商品页还有 noindex，模拟 Google 记录显示已排除。先核实商品是否应该公开收录，再考虑修改模板或补入口。点击「建议补链入口」中的页面，可以查看候选来源的标题和链接。切换审计历史，核对之前的系列页是否链接到吊坠。案例中的两次快照完全由本机生成。

## 检查自己的店铺

1. 在工作台选择店铺，完成 Shopify 授权，在「页面诊断」同步目录。
2. 打开[技术 SEO 审计](https://localhost:3458/#audit)，检查域名、候选数和批次，点击「开始审计」并确认。每次包含首页及最多 12 个目录页，按 Shopify GID 排序并按网址去重。
3. 按分类和优先级筛选，选择标题查看证据。可导出筛选后的页面及其问题，或用「创建修复任务」带入当前 URL、证据和建议，核对后保存。不会自动改主题、发布内容或提交收录。
4. 已关联本店 Search Console 的用户，可在最新一批逐页点击「查询 Google 索引」。确认后请求一次 [URL Inspection API](https://developers.google.com/webmaster-tools/v1/urlInspection.index/inspect)，保留查询时间、[索引状态](https://developers.google.com/webmaster-tools/v1/urlInspection.index/UrlInspectionResult)、Google 选定的规范网址和上次抓取时间。未查询、查询失败或店铺未关联时，无法凭网页判断已收录。失败不会覆盖旧记录，请核对时间。
5. 修复后复查同一批。只有两次的 URL 集合一致且全部解析成功，才按网址和问题名称统计新增及消失的问题，排除单独的 Google 查询。每店保留最近五次审计，时间为 UTC。切换站点后不显示其他站点的索引记录。

## 如何解读证据

- 检查原始 HTML、HTTP 状态、跳转、标题、描述、H1、规范链接及 [robots 指令](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag)。不执行 JavaScript，不跟随跳转。密码页、防爬验证和依赖脚本的主题可能导致页面不可检查或结果不完整。
- JSON-LD 检查语法和顶层或 @graph 中的类型。出现 Product 等类型也需核对属性、内容与实际搜索展示。
- 「样本内无入链」表示其他已解析页面未指向该页。「样本内首页不可达」表示有其他页面指向它，但样本中没有从首页出发的路径。站内路径按本批链接计算，未覆盖的页面可能提供入口，不能据此断定全站孤立。破损链接只核对本批内返回 404 或 410 的目标。
- 补链建议最多三条，根据标题共同词数量排序，同分优先选择离首页更近的页面。只选首页可达、已解析且尚未指向目标的来源，排除 Googlebot 受限、noindex 和 nofollow 来源。业务相关性需要人工判断。

## 访问边界

抓取仅接受本店同步的 HTTPS 来源和同源商品、系列、文章路径。每批解析并固定公网 IPv4，校验原域名证书，不携带登录信息。先读取 robots.txt，按 ShopifyGEO 规则访问，单独记录 Googlebot 限制。规则返回 404 或 410 视为未配置，其他不确定情况暂停。页面请求间隔至少 350 毫秒，遵守更长的抓取间隔，每请求超时 6 秒，响应上限 2 MiB，本批页面调度预算 45 秒。收到 429 或 503 后停止剩余页面。每店两次审计开始时间至少间隔 65 秒，索引查询至少间隔 45 秒。
