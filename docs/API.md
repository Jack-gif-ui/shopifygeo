# 0.6 接口

工作台仅接受 Google 登录。向 `POST /api/auth/sign-in/social` 发送 `{"provider":"google"}`，由 `GET /api/auth/callback/google` 完成身份验证和首次注册，`POST /api/auth/sign-out` 退出。密码注册和登录路由均返回 404。登录不申请报表权限。店铺完成 Shopify 授权后，用户可单独发起 GSC 或 GA4 只读授权，回调为 `/api/google/callback`。

店铺 POST 接口同时检查 Origin、登录会话和当前用户的店铺归属。来源错误返回 403，未登录返回 401，无权访问的店铺返回 404。

| 请求 | 参数与行为 |
|---|---|
| POST /api/shops | JSON 中指定 action。add 传 name 和 domain，其他操作传店铺 id。rename 传 name，connect 返回一次性授权 URL，disconnect 清除本地授权，remove 需要先断开并将 confirm 设为完整永久域名 |
| POST /api/shops | saveTask 传 task 对象，包含 id、title、url、body、state。deleteTask 传 taskId |
| GET /api/shopify/callback | 验证会话、时间、HMAC、一次性 state、域名和店铺身份，完成后重定向。不会将令牌交给浏览器 |
| POST /api/shopify | 传店铺 id。只读目录预览，未连接返回 409，远端读取失败返回 502 |
| POST /api/shopify/uninstalled | Shopify 原始报文与签名。校验主题、域名、店铺 ID 和触发时间，忽略重复或早于当前连接的事件 |

Admin GraphQL 版本为 2026-10。每次预览返回前 50 件[商品](https://shopify.dev/docs/api/admin-graphql/latest/objects/Product)和前 50 篇[文章](https://shopify.dev/docs/api/admin-graphql/latest/objects/Article)，hasMore 表示是否还有下一页。访问令牌和刷新令牌仅在服务端解密。详情见[接入指南](SHOPIFY.md)。

## 店铺页面与搜索表现

`POST /api/catalog` 需要会话、同源请求、当前账号的店铺 id 和 action。响应包含本店目录、人工记录、已保存周期列表、所选报表、符合条件的前期报表与 Google 配置状态。连接时单独返回 OAuth 地址。所有响应禁止共享缓存。

| action | 用途与输入 |
|---|---|
| read | 可传 start、end、scope 选择已存报表，默认最近保存的一期 |
| sync | 分页读取 Shopify 商品、系列和博客文章。仅完整成功后提交快照 |
| googleConnect、googleDisconnect | 针对已连接 Shopify 的店铺发起只读授权或清除本地 Google 凭证 |
| import、googleSync | 传 start、end 和 scope。scope 取 overall 或 generativeAi。import 另传 csv 字符串。相同周期、范围冲突返回 409 |
| removeReport | 传 start、end、scope 删除该报表 |
| record | 传 gid、url、engine、question、day、cited 和 proof，网址须等于该店当前资源的网址 |
| removeSample | 传 sampleId 删除本店一条人工记录 |

`GET /api/google/callback` 处理一次性授权。仅会话和店铺所有者匹配且未过期时可兑换。完成后按授权入口回到页面诊断或流量归因。详情见[搜索表现](SEARCH.md)。

## 数据源连接页的临时 GSC 网页 CSV 预览

选择 UTF-8 的 Pages.csv，最大 5 MB。读取网页、点击次数、展示次数三列，支持中英文表头。忽略片段，保留查询参数。禁止重复 URL。前 200 行用于预览，导出包含所有匹配筛选的行。只在浏览器中处理，不上传 CSV。该文件通常没有分日数据和来源标识，无法仅凭文件推断时间趋势或拆分 AI 搜索。


## 引用监测

`POST /api/monitor` 需要同源请求、会话和当前账号的店铺 id，所有操作返回本店最新监测数据，不向浏览器传输服务凭证。

- read 获取配置状态、问题和最近记录。create 接收 question、market、channels、byDomain 和单页 target。
- 以下操作都要传 watchId。run 立即采样，需要 confirm 为 true。schedule 传 on 控制定时任务，启用时也需 confirm 为 true。可用额度按店铺记录锁定。
- record 传 channel、answer、capturedAt 和 links，确认没有来源时传 noSources 为 true。deleteManual 传 sampleId，只能删除人工记录。
- remove 删除本店问题及关联记录，执行中需等本轮结束。删除问题不会返还额度。

详细口径见[引用监测](MONITOR.md)。

## 搜索与流量归因

`POST /api/traffic` 校验同源、会话和店铺归属。每次传 id 和 action。可选 start、end 使用 YYYY-MM-DD，包含首尾，最多 31 天。默认截至 UTC 今天前 3 天的 28 天。返回禁止缓存。

| action | 说明 |
|---|---|
| read | 读取所选期间的日报、页面、引用、来源、关键词以及授权状态。不会发起远端查询 |
| connect | 返回只读 Google OAuth 地址。完成后回到当前店铺的流量归因页 |
| options | 读取当前账号有权限的站点和媒体资源。某种资源返回 null 表示查询失败 |
| select | 输入 site 和 property，不选的项传空字符串。重新拉取可选列表核验，保存后自动暂停每日任务 |
| sync | 按选定日期同步。每种数据独立提交，查看 status.ok 和 status.errors 判断成功范围。已在运行返回 409 |
| schedule | 传布尔值 enabled。启用后在下轮轮询开始执行 |
| disconnect | 清除本店 Google 凭证、待处理授权和调度，保留已有日报 |

详情见[归因口径](TRAFFIC.md)。所有者切换店铺或账号后均重新验证访问权限。

## 内容中心

`POST /api/studio` 要求同源请求、工作台会话及当前用户的店铺 id。示例页不调用此接口。

| action | 输入与结果 |
|---|---|
| read | 读取品牌、选题、本店可选商品、文章、交付状态和已记录用量 |
| profile | profile 包含 name、audience、voice 和 rules |
| generate | model、operation 和 content。支持 topic、write、rewrite、expand 和 polish。返回建议，手动保存后才写入文章 |
| save | content 包含 title、keyword、outline、body、seo、description 和 products 商品 GID 数组。已有文章另传 storyId 和 revision。保存后退回编辑状态 |
| review、approve | 传 storyId 和 revision。通过审核时需 confirmed 为 true。提交审核时记录品牌、店铺、文章和所选商品的快照摘要 |
| blogs、send | 前者读取最多 100 个目标博客。后者另需 storyId、revision、blogId 和 confirmed 为 true。检查响应中对应文章状态，只有 sent 且有 remoteId 才表示成功 |

参阅[内容中心与 HeyIce](STUDIO.md)。模型调用与草稿写入按店铺独立开启。

## v0.7 搜索研究

POST /api/research 需要工作台会话和同源请求。JSON 包含店铺 id 与 action。read 读取本店研究，add 传 keyword、market、device，drop 传 termId，follow 和 unfollow 传 domain。import 传 termId 和 csv，sample 传 termId 和显式 confirm=true，需通过服务端名单与额度检查。成功返回 data 和 current，错误返回 error，其他账号的店铺返回 404。参见[搜索研究](RESEARCH.md)。

## v0.8 文章复盘

POST /api/impact 校验当前会话、请求来源及店铺归属。JSON 传 id、action 和可选 size（7、14、28）。read 可附 gid 与 eventId，默认读取首篇与最近改版或发布。mark 必须传 gid、day、note。remove 必须传 gid 和改版 eventId。只允许操作本店当前文章的记录。返回 articles、当前选择和 report，缺少文章或观察起点时 report 为空。详见[复盘说明](IMPACT.md)。

## v0.9 技术审计

POST /api/audit 检查登录、来源及店铺归属。JSON 传 id 和 action。read 仅返回本店状态和快照。scan 传 confirm 为 true 和从 1 开始的 batch。inspect 传 confirm 为 true、最新 runId 和本批中的 url。仅允许检查当前店铺首页和同步目录内的有效目标，详见[审计边界](AUDIT.md)。Google 回调统一返回对应店铺的 #sources。
