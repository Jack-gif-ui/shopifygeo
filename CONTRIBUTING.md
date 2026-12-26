# 参与 ShopifyGEO

项目由 [@Jack-gif-ui](https://github.com/Jack-gif-ui) 维护。感谢每一位复现问题、核对报表、补充文档和提交代码的贡献者。代码提交可在 [GitHub 贡献者记录](https://github.com/Jack-gif-ui/shopifygeo/graphs/contributors) 查看。

## 桌面界面开发

修改前运行 `npm run design:read`，查看[设计规范](DESIGN.md)与[项目 Skill](.agents/skills/shopifygeo-design/SKILL.md)。修改后在独立本机环境运行 `npm run design:verify`，使用 1440 × 960 的 Chrome 检查正式工作台和演示页。查看 `design-artifacts/results` 内截图，修复后重新运行。请勿提交测试账号数据或本机报告。

## 报告问题

优先用 [README 中的 HeyIce 案例](README.md#用-heyice-试一次内容优化) 或测试店铺复现。在 [Issues](https://github.com/Jack-gif-ui/shopifygeo/issues) 写明发生问题的页面、复现步骤、预期结果和实际结果。

- 界面问题请附浏览器版本、窗口尺寸和脱敏截图。
- 指标问题请附数据来源、日期范围、时区、筛选条件和缺失天数。可参考[数据核对](docs/RECONCILIATION.md)。
- 请勿上传真实商家报表、账户邮箱、访问令牌、OAuth 回调参数、证书私钥或环境文件。

## 准备开发环境

按 [README](README.md#本地启动) 安装依赖并初始化数据库。开始修改前，先查看[开发约定](AGENTS.md)与[近期进度](docs/PROGRESS.md)。

| 场景 | 操作 |
| --- | --- |
| 日常开发 | 在仓库根目录运行 `npm run dev`，已有的本机开发数据库会自动启动 |
| 拉取了新依赖或迁移 | 重新运行 `npm ci` 和 `npm run setup` |
| 预览生产构建 | 停止开发服务后运行 `npm run build` 和 `npm start`。两种服务共用端口 3210 |
| 本机 HTTPS 授权 | 按 [Shopify 接入指南](docs/SHOPIFY.md) 设置凭证与本机证书，启动数据库并构建后运行 `npm run shopify:check:https` 和 `npm run start:https`，访问 `https://localhost:3458` |
| 停止服务 | 用 Ctrl+C 停止前端，运行 `npm run db:stop` 关闭数据库，已有数据保留 |

本地 PostgreSQL 监听 `127.0.0.1:55432`，数据目录为 `.local/postgres`。请分别备份数据库和密钥。项目目前用于本机开发，注册开放，尚未配置邮件验证、密码找回和生产备份。

使用外部 PostgreSQL 时，按[环境变量模板](apps/web/.env.example) 准备独立的 `apps/web/.env.local`。确认连接到开发数据库，再运行 `npm run db:generate` 与 `npm run db:migrate`，跳过本地数据库脚本和 `npm run setup`。

## 修改与验证

- 在独立分支完成一项改动。使用 npm 和严格 TypeScript，组件放在 `apps/web/components`，纯计算逻辑放在 `apps/web/lib`。新依赖固定版本并提交锁文件。
- 使用模拟数据或测试店铺。自动化测试不得发布文章或写入真实店铺。凭证仅在服务端读取。
- 保持店铺之间、演示与正式数据之间的隔离。区分未接入、采样失败和真实零值。GSC 的 AI 搜索数据与主动采样分别统计。
- 行为变化请补充回归测试。界面改动请检查键盘操作、窄窗口和中文长标题。多店铺改动请在一家创建任务，切换到另一家，再切回刷新，确认任务只出现在原店铺。

行为改动提交前，在根目录启动本机数据库并运行以下检查。浏览器测试需要 Chrome。Playwright 会复用端口 3210 上的服务，建议先停止旧服务，让测试使用刚生成的构建。

```sh
npm run db:start
npm run check
npm test
npm run build
npm run test:browser
```

仅修改文档时，请检查 Markdown 链接、图片和命令是否与仓库一致，并运行 `git diff --check`。

## 提交与署名

1. 用 `git var GIT_AUTHOR_IDENT` 在本机核对提交身份。请使用与本人 GitHub 账号关联的邮箱，或从 [GitHub 邮箱设置](https://github.com/settings/emails) 复制自己的隐私邮箱。仅调整当前仓库时可用 `git config --local user.email "你的提交邮箱"`。
2. 更新 [docs/PROGRESS.md](docs/PROGRESS.md)，说明改动与验证结果。提交前检查 `git diff --cached`，排除密钥、本地数据库和无关文件。
3. 向 `main` 提交 Pull Request，写清解决的问题、验证步骤和未验证范围。界面变化可附脱敏的前后对比图。
