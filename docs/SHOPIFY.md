# 接入已有 Shopify 应用

## 1. 先准备账号和店铺

点击「使用 Google 账号继续」登录工作台，首次登录自动注册。登录不需要 GSC 或 GA4 权限。进入「店铺管理」添加店铺。到 Shopify 后台的「设置 → 域名」找到永久域名，如 `your-store.myshopify.com`。自定义前台域名会在授权后由 Shopify 返回。先用有安装权限的测试店验证。

## 2. 填写本机环境变量

在 [Shopify Dev Dashboard](https://dev.shopify.com/dashboard) 选择允许安装到目标店铺的应用。在应用设置中查看 Client ID 和 Client secret。将它们分别填入 [apps/web/.env.local](../apps/web/.env.local) 的 `SHOPIFY_CLIENT_ID` 和 `SHOPIFY_CLIENT_SECRET`，不要加 NEXT_PUBLIC_ 前缀，不要把凭证放到聊天或截图里。

保留数据库连接、BETTER_AUTH_SECRET 和 SHOPIFY_TOKEN_KEY。更换加密密钥会使已保存的授权无法解密。应用凭证供同一应用下的店铺共用，每家店分别授权。

## 3. 对齐应用地址

### 在当前 Mac 上测试浏览器授权

这台 Mac 已设置用户级 SSL 信任，证书只含 localhost，非 CA，证书和私钥保存在 Git 忽略目录 `.local/tls/`。不要提交或分发私钥。证书到期日可用 `openssl x509 -in .local/tls/localhost.crt -noout -enddate` 检查。证书失效后需要换发并重新信任。

已有生产构建时，在仓库根目录运行下列命令。若首次构建或修改了应用代码，在启动前执行 `npm run build`。

```sh
npm run db:start
npm run shopify:check:https
npm run start:https
```

HTTPS 启动脚本仅监听 127.0.0.1，进程内将 BETTER_AUTH_URL 设为 `https://localhost:3458`，不会改动 .env.local。普通 `npm start` 仍按环境文件配置启动。使用 HTTPS 联调请在同一台 Mac 的同一浏览器完成注册、登录、授权和回调。可在另一个终端用 `npm run test:https` 测试已启动的 HTTPS 服务。测试不会访问真实店铺。

在开发应用版本里配置下列值，确认保存的版本生效。

| 设置 | 值 |
|---|---|
| 应用 URL | `https://localhost:3458` |
| 允许的重定向 URL | `https://localhost:3458/api/shopify/callback` |
| 在 Shopify 后台中嵌入应用 | 关闭 |
| 使用旧版安装流程 | 勾选。当前代码通过 OAuth 请求传递权限范围 |
| 只读范围 | `read_products,read_content` |

在工作台以测试店永久域名添加店铺并发起授权。不要向 Shopify 注册 localhost 作为 Webhook 接收地址。[本机开发限制](https://shopify.dev/docs/apps/build/cli-for-apps/networking-options)包括 Shopify 无法从外部主动访问卸载通知路由。测试期间若在 Shopify 卸载应用，请同时在工作台手动断开。

### 外部 HTTPS 测试环境

在本机测试登录可保留默认地址。完整联调应使用你控制的 HTTPS 域名，将其反向代理到本机 127.0.0.1 的 3210 端口，或使用独立的 HTTPS 测试环境。保护测试环境访问，避免公开开放注册的开发实例。仅在本机访问无法接收 Shopify 服务器发出的卸载通知。

将 `BETTER_AUTH_URL` 设置为该 HTTPS 地址，不带路径。以下以 `https://app.example.com` 为例，请换成实际地址。环境变量更新后重启 Web 服务，从同一个地址重新登录。运行 `npm run shopify:check` 核对地址与配置是否齐全。命令不联网、不输出密钥，也无法验证商家授权。

| Dev Dashboard 中的配置 | 示例值 |
|---|---|
| App URL | `https://app.example.com` |
| Allowed redirection URLs | `https://app.example.com/api/shopify/callback` |
| 权限范围 | `read_products,read_content` |
| app/uninstalled 的 HTTPS 接收地址 | `https://app.example.com/api/shopify/uninstalled` |

本项目采用独立应用，从工作台发起[授权码流程](https://shopify.dev/docs/apps/build/authentication-authorization/authenticate-standalone-apps)。如果已有应用用于其他业务，请保留其现有地址和权限，优先使用独立测试配置。不要直接覆盖线上版本。使用 Shopify CLI 管理时，可参考以下[应用配置](https://shopify.dev/docs/apps/build/cli-for-apps/app-configuration)片段，按应用安装模式核对。启用下方选项时，由应用请求授权范围。

```toml
application_url = "https://app.example.com"
embedded = false

[access_scopes]
scopes = "read_products,read_content"
use_legacy_install_flow = true

[auth]
redirect_urls = ["https://app.example.com/api/shopify/callback"]

[webhooks]
api_version = "2026-10"

[[webhooks.subscriptions]]
topics = ["app/uninstalled"]
uri = "/api/shopify/uninstalled"
```

## 4. 商家确认和验收

1. 确认对应应用版本的设置已生效。回到工作台，进入目标店铺的「管理连接 → 数据连接」，点击「授权 Shopify」。核对 Shopify 确认页上的店名、应用和权限后，由商家决定是否批准。保持原浏览器登录，10 分钟内完成。
2. 返回后确认店铺显示「已连接」。在「管理连接 → 数据预览」读取店铺，对照商品标题、博客标题和前台域名。目录预览按需加载，不会修改店铺。
3. 可导入 GSC 网页 CSV 查看 URL 匹配。切换店铺时会清除页面上的目录预览和 CSV 数据。
4. 断开连接会清除本地令牌，保留内容任务。如需从 Shopify 撤销应用访问，在商家后台卸载应用。收到[已签名卸载通知](https://shopify.dev/docs/apps/build/webhooks/subscribe/https)后本系统清除相应连接。

## 常见问题

- 回调地址不匹配时，逐字比较协议、域名、端口和路径，确认使用同一应用的 Client ID。不要混用 localhost 和 127.0.0.1。
- 会话失效时，从应用地址重新登录并再次发起授权。不要刷新或分享带有授权码的回调地址。
- 提示该店已关联其他账号时，先由原账号断开连接。仅添加相同域名不会转移授权或任务。
- 读取失败时检查应用实际获批范围、网络和[离线令牌](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/offline-access-tokens)有效期。刷新令牌过期后需重新授权。


## Shopify 已安装但工作台显示待授权

先在原浏览器刷新工作台，在对应的店铺旁点一次「授权 Shopify」。请勿重放回调网址，也不要把地址栏链接、密钥或授权码贴到日志和聊天中。服务端只输出固定的错误类别。

| 类别 | 建议检查 |
|---|---|
| signature | 授权应用的 ID 和当前密钥是否配套，密钥轮换后是否重启了对应服务。签名采用 [Shopify 官方 Admin 查询参数处理方式](https://github.com/Shopify/shopify-app-js/blob/main/packages/apps/shopify-api/lib/utils/hmac-validator.ts) |
| invalid、incomplete | 回调是否完整，重定向 URL 是否为工作台的回调，是否从工作台发起 |
| clock、expired | 本机时间是否同步，是否在 10 分钟内完成授权 |
| changed、session、state | 是否在同一会话返回，有没有重复发起、旧标签页或重复访问 |
| domain、identity | 授权选择的店铺与工作台的 myshopify 域名是否一致 |
| token、scope | 客户端凭证、离线令牌和商品内容权限是否有效 |

安装完成后，工作台还需收到匹配的授权回调、兑换令牌并确认店铺身份。工作台显示「已连接」后，再进入数据源读取店铺进行验证。

## 内容草稿

默认只读配置维持不变。若需要单独开通未发布草稿写入，请按[内容中心接入说明](STUDIO.md)配置店铺名单及写入权限，再重新授权。
