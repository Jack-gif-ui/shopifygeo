# 内容中心与 HeyIce 案例

## 先体验

打开 [HeyIce 嘻哈首饰工作室](https://localhost:3458/heyice)，无需登录。选择「打开对比指南」，核对商品链接，试着加入未提供依据的 solid gold 表述查看拦截提示。删除这段文字，保存草稿、提交审核、确认通过，最后点击「模拟创建 Shopify 草稿」。文章管理显示模拟交付记录。

案例使用公开的 [12mm 古巴链](https://www.heyice.com/products/12mm-iced-out-cuban-link-chain)、[3mm 网球链](https://www.heyice.com/products/3mm-iced-out-tennis-chain)和[定制字母吊坠](https://www.heyice.com/products/custom-initial-letter-name-pendant)。三个英文选题及文案为编辑示例，品牌规则为本地设定。没有导入销售或搜索数据。不要根据案例判断现价、库存、材质或配送时效。示例草稿只保存在当前浏览器及当前来源的 localStorage 中，不会传至工作台账号。共享浏览器不要在此填写保密资料。

## 真实店铺

进入[内容中心](https://localhost:3458/#studio)，先在品牌知识库填写英文署名、目标市场、品牌口吻及禁止使用的宣传承诺。核对本店目录，只有当前主域名下有 HTTPS 链接的在线商品可加入稿件。店铺目录数据未实时更新，请在写稿前同步。

- 选题来自截止 3 天前的 28 天内 GSC 曝光至少 100 次且 CTR 低于 2% 的页面、GA4 至少 20 次落地会话且记录购买为零的页面，以及曝光至少 10 次的可见关键词。另列出近期监测问题的最近有效自动采样未命中项、待处理任务及商品指南。这些门槛是首版筛选规则。商品标题匹配只用于推荐。
- 写作支持大纲、正文、标题、粗体、列表、SEO 字段、预览和正文 HTML 导出。勾选最多 6 件商品后自动在文末插入链接。离开前保存。审核检查标题、摘要、正文、部分规格和承诺词，以及本店内容中心稿件的相似度。商品事实仅对照所选商品标题和已同步的简短摘要，无法验证所有陈述或商品与规格的一一对应关系。需人工核实商品页面和实际销售政策。
- 保存只更新本机数据库，修改已审核内容需重新提交。审核人需要在工作台确认。交付时复核稿件版本、店铺、品牌和商品快照，防止旧页面或重复点击再次创建草稿。首版为本人复核，无多人审批或历史版本回滚。

## 可选模型

在 apps/web/.env.local 设置 STUDIO_AI_SHOPS 为允许调用模型的永久 myshopify.com 域名，多店用逗号隔开。配置 OPENAI_API_KEY 和 OPENAI_MODEL，或 GEMINI_API_KEY 和 GEMINI_MODEL。重启服务。分别通过 [OpenAI Responses](https://developers.openai.com/api/docs) 与 [Gemini generateContent](https://ai.google.dev/api/generate-content) 请求支持 JSON 输出的文本模型。仅已连接且允许的店铺可调用。

选择商品生成英文选题和大纲，或对当前文章生成全文、改写、扩写、润色。确认后会向所选服务提供品牌资料、所选商品的标题、摘要、网址、标识及待编辑的稿件，请先移除私人信息。写作建议由用户选择是否采用。按返回的用量记录输入和输出令牌。可选填对应提供商的 INPUT_USD_PER_M 与 OUTPUT_USD_PER_M 单价，单位为每百万令牌美元，完整变量名见 .env.example。费用估算不含缓存折扣、分层定价或缺失的用量。未设置消费上限，测试期间请保持关闭或使用提供商侧限额。

## 可选 Shopify 草稿

保持 SHOPIFY_DRAFT_SHOPS 为空时，沿用默认只读权限。如要联调，先用开发店配置 Shopify 应用权限 read_products 和 write_content，将永久域名加入该变量，重启后重新授权。应用可以使用内容写入权限，工作台实际仅实现了[创建文章](https://shopify.dev/docs/api/admin-graphql/latest/mutations/articleCreate)的未发布草稿路径。选择博客、核对署名和文章，手动确认后发送。文章包含正文、商品链接及 SEO 元字段。未实现自动发布、覆盖现有博客文章或修改商品。

如果网络超时后状态显示「需核对 Shopify」或长期「发送中」，先手动核对 Shopify 后台的博客草稿和本地记录。系统不会自行重发结果不确定的请求。要撤销写入能力，移除名单、重启服务，并在 Shopify 侧恢复只读授权。
