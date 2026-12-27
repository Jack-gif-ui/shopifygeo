# Lightsail 部署

适用于 Ubuntu 上原先使用单站安装脚本安装的 GEOFlow26。需要 Docker Engine、支持 `up --wait-timeout` 的 Docker Compose、Git、Python 3.10+、curl、openssl 与 sudo 权限。原域名应指向本机，公网允许访问 80、443。数据库和应用端口仅在 Compose 网络中可用。

**首次升级到 Google 登录前**，先完成下文的[客户端与回调配置](#google-登录与旧账号)。缺少配置时登录按钮停用，没有密码登录兜底。更新后旧会话失效，原有账号、店铺和报表保留。

## 已部署的 ShopifyGEO 日常更新

开发使用 `main`，生产使用 `production`。生产分支已移除演示页面和模拟操作。测试样本仅在 `apps/web/tests/fixtures` 内使用，Docker 构建排除整个测试目录。

1. 要发布新功能，在开发机上执行 `git fetch origin && git switch production && git merge --ff-only origin/production`，再用 `git cherry-pick <已验收的提交号>` 逐个引入业务改动。核对差异，在独立测试库上运行 `npm run check && npm test && npm run build && npm run test:browser`。通过后执行 `git push origin production`，再用 `git switch main` 回到开发分支。不要用 `main` 覆盖生产分支。
2. 在 Lightsail 上执行以下单行命令。它只适用于没有数据库迁移和基础设施改动的 Web 更新。已有服务复用 `deploy/.env`、`deploy/app.env` 和原数据卷。首次替换命令不适用于日常更新。

```sh
sudo bash -ec 'cd /opt/shopifygeo && git fetch origin production && git switch --detach FETCH_HEAD && git log -1 --oneline && cd deploy && bash lightsail.sh check-login && docker compose --env-file .env -p shopifygeo -f compose.yaml up -d --build --no-deps --wait --wait-timeout 150 web'
```

3. 确认 Web 容器为 `Healthy`。用正式域名检查首页返回 200，登录页和登录后的侧栏无演示入口，`/demo`、`/heyice` 与 `/heyice/research` 返回 404。

## 首次替换

**不可逆操作。** `replace` 在终端确认后删除该实例上的旧项目目录 `/opt/geoflow26`，包括 PostgreSQL、Redis、上传文件、配置、旧 Compose 服务和卷以及专用 app、web 镜像。不生成备份，不迁移账号或授权。不会主动删除云快照、其他项目、共享基础镜像或全局构建缓存。若需要恢复旧站，请在确认前自行创建快照并确认可恢复。操作期间请保持终端在线。

在服务器将核对过的发布版本检出到 `/opt/shopifygeo`，由 root 管理该目录。请将下面的 `your.domain` 换成旧站已配置的完整域名。

```sh
sudo bash /opt/shopifygeo/deploy/lightsail.sh replace your.domain
```

脚本核对原站与挂载并生成新站密钥。首次生成 app.env 后会因缺少 Google 登录配置而停止。按下文配置，保留生成的密钥，重新执行同一条 replace 命令，构建新镜像并验证配置。上述准备阶段不会切走旧站。核对提示的旧站、目录、容器与卷后，输入屏幕显示的确认词。清理后才启动新的 PostgreSQL 并应用迁移。Caddy 申请证书并检查 HTTPS，随后直接从首页使用 Google 登录。

- 确认前中断可直接重跑 `replace`。若清理过程中报错，请保留报错并先检查旧站状态，不要强行删除其他目录或卷。
- 旧目录已经清除后，如果迁移或证书申请失败，请检查 DNS、端口和服务状态，修复后执行 `start`。
- `start` 复用已构建的镜像和已有数据库，不会再清理旧站。请勿删除 `deploy/.env`、`deploy/app.env` 和新站的数据卷。
- 使用持久会话（例如 tmux）可以避免 SSH 断线中断执行。服务器本地机器的私有代理设置无需复制。

```sh
sudo bash /opt/shopifygeo/deploy/lightsail.sh status
sudo bash /opt/shopifygeo/deploy/lightsail.sh start
```

## Google 登录与旧账号

1. 在 [Google Cloud 的 OAuth 客户端](https://console.cloud.google.com/auth/clients) 选择 Web 应用。按实际环境登记下表的完整重定向 URI。登录只申请 `openid email profile`。客户登录后自行添加店铺、授权 Shopify，再按店铺选接 GSC 和 GA4。两种 Google 授权可以使用不同账号。
2. 在服务器运行 `sudoedit /opt/shopifygeo/deploy/app.env`。本地开发使用 `apps/web/.env.local`。推荐给登录单独设置 `GOOGLE_LOGIN_CLIENT_ID` 和 `GOOGLE_LOGIN_CLIENT_SECRET`。两项都留空时复用 `GOOGLE_CLIENT_ID` 和 `GOOGLE_CLIENT_SECRET`，这时要在同一客户端保留两个回调。仅配置登录客户端也能注册，报表功能需另外配置后一对凭证。不要把密钥发给客户或提交 Git。
3. 在服务器新代码目录使用 `sudo bash /opt/shopifygeo/deploy/lightsail.sh check-login` 检查变量是否齐全。它无法校验凭证有效性、回调和受众设置。更新容器后用无痕窗口实际登录，确认没有报表权限请求。首次登录自动注册，后续登录回到原工作台。无需预建账号，首位用户没有额外权限。

| 用途 | 登录回调 |
| --- | --- |
| 正式站 | `https://your.domain/api/auth/callback/google` |
| 本地开发 | `http://127.0.0.1:3210/api/auth/callback/google` |
| 本地 HTTPS | `https://localhost:3458/api/auth/callback/google` |

**旧密码账号**　未验证的旧邮箱不会自动合并。先通过独立渠道核对原工作台、店铺归属与 Gmail 或 Google Workspace 邮箱持有人，确认是同一人。仅在新容器已上线后，为核对过的旧账号逐个执行以下命令。不要批量确认，也不要凭邮箱相同直接认领。

```sh
sudo bash /opt/shopifygeo/deploy/lightsail.sh confirm-google
```

按提示核对店铺数量和邮箱。确认后标记旧邮箱已验证并注销旧会话，用户仍需用该邮箱通过 Google 验证。首次绑定后按 Google 身份标识登录。此命令不新建账号或转移店铺。原邮箱无法通过 Gmail 或 Workspace 登录时，请暂停迁移并单独核实。新用户直接使用[商家接入指南](../docs/merchant/README.md)。

参考 [Better Auth Google](https://www.better-auth.com/docs/authentication/google) 和 [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)。

### 店铺接入条件

1. **先确认店铺能安装应用。** 在 Shopify Dev Dashboard 核对生产应用的分发范围。根据 [Shopify 分发规则](https://shopify.dev/docs/apps/launch/distribution)，自定义分发通常覆盖单店或同一 Plus 组织的多家店。面向多家互不关联的商家，需按公开分发要求完成审核。当前服务共用一组 Shopify 应用凭证，新增账号不会扩大安装范围。不要用新客户的密钥覆盖现有配置。
2. **核对授权配置。** 按下方「连接店铺」核对生产域名、回调和权限。默认只读。客户要接 Google 时，按需启用 Search Console API、Google Analytics Admin API 和 Google Analytics Data API。若 Google OAuth 仍为 [Testing](https://support.google.com/cloud/answer/15549945?hl=en)，请确认实际授权的 Google 账号已列为测试用户，正式交付前检查发布状态及验证要求。

## 连接店铺

用 `sudoedit /opt/shopifygeo/deploy/app.env` 在服务器本地补充 [Shopify](../docs/SHOPIFY.md) 和 [Google](../docs/TRAFFIC.md) 的环境变量。保留自动生成的 `BETTER_AUTH_SECRET` 与 `SHOPIFY_TOKEN_KEY`，不要使用已泄露的旧密钥。工作台按 `deploy/.env` 的 `SITE_HOST` 设置 HTTPS 地址。补充后执行 `start`。在两家服务的应用后台分别登记以下地址，并在工作台重新授权。

| 项目 | 地址 |
| --- | --- |
| Shopify 应用 URL | `https://your.domain` |
| Shopify 回调 | `https://your.domain/api/shopify/callback` |
| Shopify 卸载通知 | `https://your.domain/api/shopify/uninstalled` |
| Google 店铺报表回调（可选） | `https://your.domain/api/google/callback` |

生产数据写入前请配置加密备份与恢复演练，分别保护 PostgreSQL 和部署密钥。此脚本不包含定期备份。
