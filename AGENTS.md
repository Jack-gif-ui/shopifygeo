# ShopifyGEO 开发约定

优先阅读 README.md 和 docs/PROGRESS.md。此项目与 GEOFlow 独立，勿复制该项目源码或修改其部署。

- 使用 npm workspaces 和严格 TypeScript。React 组件放在 apps/web/components，纯计算放在 lib。凭证只在服务端读取。
- 不把演示与商家数据合计。未接入、采样失败和真实零值分别表达。GSC 的 AI 搜索维度和四个平台主动采样分开。
- 开发默认使用模拟数据与测试店铺。不得在自动化测试中发布文章或写入真实商家数据。
- 行为改变时增加回归测试，执行 npm run check、npm test、npm run build、npm run test:browser。修改后更新 docs/PROGRESS.md。新依赖固定版本并纳入锁文件。
- 前端测试覆盖键盘、桌面侧栏折叠和中文长标题。保持切换店铺的边界清晰。增加正式连接前必须实现租户授权。

## 页面修改的必经步骤

- 每次开发或修改页面、组件、图表或样式前，先运行 `npm run design:read`，完整阅读根目录 DESIGN.md、.agents/skills/shopifygeo-design/SKILL.md 和设计变量，按该 Skill 执行。
- 修改后运行 `npm run design:verify`，实际查看 1440 × 960 桌面截图。涉及登录后页面或特殊状态时补充目标路径，不能只检查演示页。主动修复错位、留白、层级和溢出问题并重拍复查。交付时附截图及测试结果。
