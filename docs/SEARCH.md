# 查看单个网址的搜索表现

在[页面诊断](https://localhost:3458/#catalog)选好店铺，点击「同步 Shopify」。只读取商品、系列、博客文章及其搜索字段。若缺少在线商店网址，请检查 Shopify 后台的发布状态和销售渠道。系列和已发布文章按主域名与路径推算，需在店铺前台确认。同步中断时保留上一次完整快照。

## 导入 CSV

展开「Google Search Console」，选择本店 GSC 导出的 Pages.csv。支持中英文网页、点击次数、展示次数列，文件上限为 5 MB。选择导出时使用的起止日期与搜索范围。工作台按店铺保存解析结果，不保存文件本身。仅供临时检查时可用店铺管理中「管理连接 → 数据预览」。

网址须属于店铺主域名或 myshopify.com 永久域名。去掉片段后按完整网址匹配，查询参数、协议、网址路径和结尾斜线均参与匹配。无匹配行显示「—」，报表返回 0 才显示 0。店铺换域名后应重新同步。旧网址的人工核验保留在历史记录中。

## Google 只读授权

1. 在 [Google Cloud](https://console.cloud.google.com/) 为当前项目启用 Search Console API。配置 OAuth 同意屏幕，测试阶段将有站点权限的账号添加为测试用户。按[网页应用 OAuth 指南](https://developers.google.com/identity/protocols/oauth2/web-server)创建 Web 应用凭证。
2. 注册本机回调 `https://localhost:3458/api/google/callback`，在 apps/web/.env.local 填写 GOOGLE_CLIENT_ID 和 GOOGLE_CLIENT_SECRET，保留现有加密密钥。凭证仅放在本机。重启工作台。
3. 在[店铺管理](https://localhost:3458/#sources)进入已授权店铺的「管理连接 → 数据连接」，点击「仅连接 Search Console」。在 Google 页面确认。应用仅请求 webmasters.readonly，从[可读站点](https://developers.google.com/webmaster-tools/v1/sites/list)中优先匹配店铺 HTTPS 根网址，其次选择同名域资源。www 前缀还可匹配去掉 www 后的域资源。开发店没有对应资源时，用 CSV 测试。
4. 回到「站点诊断 → 页面诊断」，展开 Google Search Console。选择 Google API、日期和范围，点击「同步 Google 报表」。按店铺主域名限制网页，使用最终数据。Google 可能只返回主要网址。断开连接会清除本机保存的刷新令牌，已导入的报表仍保留。如需撤回 Google 侧授权，可在 Google 账号中管理第三方应用权限。

## 评估优化前后的表现

选择同来源、同范围、首尾相接的两期等长报表。例如先导入 6 月 1 日至 14 日，再导入 6 月 15 日至 28 日。选择后一期，点开商品或文章，查看点击率和相对前期的变化。两个周期都匹配该网址才会计算差值。变化还可能受季节、促销等因素影响。

[Google 搜索分析接口](https://developers.google.com/webmaster-tools/v1/searchanalytics/query)的整体搜索含生成式 AI 搜索。后者从 2026 年 5 月 18 日开始提供。两个范围不能相加。CSV 的范围由导入人标注。若要确认某次回答是否引用具体网址，在页面详情中展开「添加核验记录」，选平台、日期和结果，保存提问与回答摘录或分享链接。请勿填写私人信息或密钥。人工核验按当前网址累计，不受报表日期影响。检查失败时不要标记为未引用。
