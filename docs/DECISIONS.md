# 关键决策

1. 独立新建 ShopifyGEO。GEOFlow 仅供业务研究，现有服务保持原状。
2. 面向独立后台，使用 Next.js 与 TypeScript。店铺是第一种外部数据源。第一版不要求安装 WordPress 插件、接入 CDN 或创建自己的内容站。
3. 先验证 URL 级工作流。以公开前台 URL 为分析对象，后续通过 Shopify GID 保持资源身份。当前未验证的跳转或多语言副本不自动合并。
4. 搜索实测、受控采样、访问与收入独立展示。正式采样区分 Gemini、ChatGPT、AI Overviews、AI Mode，保留渠道及采样方式。API 模拟回答不能冒充消费端真实曝光。
5. 不自动发布，不通过前端收集长期令牌。真实预览与演示库隔离。
