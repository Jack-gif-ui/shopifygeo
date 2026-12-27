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

## 为新商家开通工作台

可直接把[商家接入指南](../docs/merchant/README.md)发给客户。以下步骤由服务方完成。

1. **先确认店铺能安装应用。** 收集客户的工作台邮箱、原始 `myshopify.com` 域名和官网地址。在 Shopify Dev Dashboard 核对生产应用的分发范围。根据 [Shopify 分发规则](https://shopify.dev/docs/apps/launch/distribution)，自定义分发通常覆盖单店或同一 Plus 组织的多家店。面向多家互不关联的商家，需按公开分发要求完成审核。当前服务共用一组 Shopify 应用凭证，新增账号不会扩大安装范围。不要用新客户的密钥覆盖现有配置。
2. **核对授权配置。** 按下方「连接店铺」核对生产域名、回调和权限。默认只读。客户要接 Google 时，按需启用 Search Console API、Google Analytics Admin API 和 Google Analytics Data API。若 Google OAuth 仍为 [Testing](https://support.google.com/cloud/answer/15549945?hl=en)，请确认实际授权的 Google 账号已列为测试用户，正式交付前检查发布状态及验证要求。
3. **创建独立账号。** 已部署的 Lightsail 实例上执行下方命令并按提示输入客户邮箱和独立密码（12–128 个字符）。无需重新部署，也无需开放公开注册。

   ```sh
   sudo bash /opt/shopifygeo/deploy/lightsail.sh account
   ```

4. **交付并验收。** 通过私密渠道交付工作台网址和登录信息。请客户在自己的工作台账号下自行添加店铺、授权并同步，确认一件商品的标题和网址。选接 Google 的客户再核对一段 7 天报表。不要在管理员个人工作区代建客户店铺，店铺数据归创建它的工作台账号。

## 连接店铺

用 `sudoedit /opt/shopifygeo/deploy/app.env` 在服务器本地补充 [Shopify](../docs/SHOPIFY.md) 和 [Google](../docs/TRAFFIC.md) 的环境变量。保留自动生成的 `BETTER_AUTH_SECRET` 与 `SHOPIFY_TOKEN_KEY`，不要使用已泄露的旧密钥。工作台按 `deploy/.env` 的 `SITE_HOST` 设置 HTTPS 地址。补充后执行 `start`。在两家服务的应用后台分别登记以下地址，并在工作台重新授权。

| 项目 | 地址 |
| --- | --- |
| Shopify 应用 URL | `https://your.domain` |
| Shopify 回调 | `https://your.domain/api/shopify/callback` |
| Shopify 卸载通知 | `https://your.domain/api/shopify/uninstalled` |
| Google 回调 | `https://your.domain/api/google/callback` |

生产数据写入前请配置加密备份与恢复演练，分别保护 PostgreSQL 和部署密钥。此脚本不包含定期备份。
