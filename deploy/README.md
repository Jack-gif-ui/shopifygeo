# Lightsail 部署

适用于 Ubuntu 上原先使用单站安装脚本安装的 GEOFlow26。需要 Docker Engine、支持 `up --wait-timeout` 的 Docker Compose、Git、Python 3.10+、curl、openssl 与 sudo 权限。原域名应指向本机，公网允许访问 80、443。数据库和应用端口仅在 Compose 网络中可用。

## 已部署的 ShopifyGEO 日常更新

开发使用 `main`，生产使用 `production`。生产分支已移除演示页面和模拟操作。测试样本仅在 `apps/web/tests/fixtures` 内使用，Docker 构建排除整个测试目录。

1. 要发布新功能，在开发机上执行 `git fetch origin && git switch production && git merge --ff-only origin/production`，再用 `git cherry-pick <已验收的提交号>` 逐个引入业务改动。核对差异，在独立测试库上运行 `npm run check && npm test && npm run build && npm run test:browser`。通过后执行 `git push origin production`，再用 `git switch main` 回到开发分支。不要用 `main` 覆盖生产分支。
2. 在 Lightsail 上执行以下单行命令。它只适用于没有数据库迁移和基础设施改动的 Web 更新。已有服务复用 `deploy/.env`、`deploy/app.env` 和原数据卷。首次替换命令不适用于日常更新。

```sh
sudo bash -ec 'cd /opt/shopifygeo && git fetch origin production && git switch --detach FETCH_HEAD && git log -1 --oneline && cd deploy && docker compose --env-file .env -p shopifygeo -f compose.yaml up -d --build --no-deps --wait --wait-timeout 150 web'
```

3. 确认 Web 容器为 `Healthy`。用正式域名检查首页返回 200，登录页和登录后的侧栏无演示入口，`/demo`、`/heyice` 与 `/heyice/research` 返回 404。

## 首次替换

**不可逆操作。** `replace` 在终端确认后删除该实例上的旧项目目录 `/opt/geoflow26`，包括 PostgreSQL、Redis、上传文件、配置、旧 Compose 服务和卷以及专用 app、web 镜像。不生成备份，不迁移账号或授权。不会主动删除云快照、其他项目、共享基础镜像或全局构建缓存。若需要恢复旧站，请在确认前自行创建快照并确认可恢复。操作期间请保持终端在线。

在服务器将核对过的发布版本检出到 `/opt/shopifygeo`，由 root 管理该目录。请将下面的 `your.domain` 换成旧站已配置的完整域名。

```sh
sudo bash /opt/shopifygeo/deploy/lightsail.sh replace your.domain
```

脚本核对原站与挂载，生成新站密钥，构建新镜像并验证配置。上述准备阶段不会切走旧站。核对提示的旧站、目录、容器与卷后，输入屏幕显示的确认词。清理后才启动新的 PostgreSQL 并应用迁移。Caddy 申请证书并检查 HTTPS，随后按提示输入新账号邮箱和密码。线上禁止自行注册。

- 确认前中断可直接重跑 `replace`。若清理过程中报错，请保留报错并先检查旧站状态，不要强行删除其他目录或卷。
- 旧目录已经清除后，如果迁移或证书申请失败，请检查 DNS、端口和服务状态，修复后执行 `start` 再执行 `account`。仅建号失败时只需重试 `account`。
- `start` 复用已构建的镜像和已有数据库，不会再清理旧站。请勿删除 `deploy/.env`、`deploy/app.env` 和新站的数据卷。
- 使用持久会话（例如 tmux）可以避免 SSH 断线中断执行。服务器本地机器的私有代理设置无需复制。

```sh
sudo bash /opt/shopifygeo/deploy/lightsail.sh status
sudo bash /opt/shopifygeo/deploy/lightsail.sh start
sudo bash /opt/shopifygeo/deploy/lightsail.sh account
```

## 连接店铺

用 `sudoedit /opt/shopifygeo/deploy/app.env` 在服务器本地补充 [Shopify](../docs/SHOPIFY.md) 和 [Google](../docs/TRAFFIC.md) 的环境变量。保留自动生成的 `BETTER_AUTH_SECRET` 与 `SHOPIFY_TOKEN_KEY`，不要使用已泄露的旧密钥。工作台按 `deploy/.env` 的 `SITE_HOST` 设置 HTTPS 地址。补充后执行 `start`。在两家服务的应用后台分别登记以下地址，并在工作台重新授权。

| 项目 | 地址 |
| --- | --- |
| Shopify 应用 URL | `https://your.domain` |
| Shopify 回调 | `https://your.domain/api/shopify/callback` |
| Shopify 卸载通知 | `https://your.domain/api/shopify/uninstalled` |
| Google 回调 | `https://your.domain/api/google/callback` |

生产数据写入前请配置加密备份与恢复演练，分别保护 PostgreSQL 和部署密钥。此脚本不包含定期备份。
