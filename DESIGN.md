# ShopifyGEO 界面规范

独立站运营者每天需要找出哪些页面值得优先处理，判断依据是否充分，再去执行。以 IBM Carbon 的生产型数据界面为主体系。保留 Next.js App Router、React、Tailwind v4、shadcn/ui（Radix）、Lucide 和 ECharts。不要引入第二套组件库或改变数据口径。

## 选型与取舍

| 官方依据 | 对本产品的贡献 | 项目决策 |
| --- | --- | --- |
| [IBM Carbon 间距](https://carbondesignsystem.com/building-blocks/foundations/spacing/overview) · [2x Grid](https://carbondesignsystem.com/elements/2x-grid/overview/) · [表格](https://carbondesignsystem.com/components/data-table/style/) | 以离散间距表达信息亲疏，栅格和多档行高适合跨店比较、审计和批量任务 | 主体系。父容器管理间距，过滤器、KPI、明细分别成组。常规表头与数据行基线均为 40，保留产品中性色与小圆角 |
| [Microsoft Fluent 2 布局](https://fluent2.microsoft.design/layout) | 4px 节奏，随容器缩放、移位和重排 | 侧栏收起后根据可用宽度调整工具栏。先换行、再重排，不能靠缩小字号塞进一行 |
| [Google Material 3 典型布局](https://m3.material.io/foundations/layout/canonical-layouts) · [Google 自适应示例](https://developer.android.com/develop/ui/compose/layouts/adaptive/canonical-layouts) | 列表与详情、主内容与辅助面板有不同阅读顺序 | 趋势与证据宽屏约 2∶1，窄屏按阅读顺序堆叠。详情收进 Sheet，返回保留筛选、选中项与滚动位置 |
| [Apple HIG 布局](https://developer.apple.com/design/human-interface-guidelines/layout) | 安全区、可读宽度和内容适配 | 桌面窗口保留边距，长标题、日期与弹层单独验收。桌面保留紧凑表格和键盘操作 |

下表是项目对以上原则的具体映射。实现以 [tokens.css](apps/web/app/tokens.css) 为准，由 [globals.css](apps/web/app/globals.css) 载入。Tailwind 通过 `@theme inline` 消费相同变量。改动基准值时同步更新此表和回归检查。

## Design Tokens

按默认 16px 根字号标注像素值，允许浏览器字号调整。

| 用途 | 变量或工具类 | 规格 |
| --- | --- | --- |
| 字体 | font-sans / font-mono | Inter、苹方、微软雅黑、系统黑体。数字用 tabular-nums，路径、ID、日志用等宽 |
| 层级 | --text-page / --text-section / --text-body / --text-caption | 页标题 20/28 600，分区 14/20 600，数据 13/20 400，说明 12/18 400。--metric-size 指标 20–28 600 |
| 底色 | --background / --card / --sidebar / --muted / --accent | 白、白、#fafafa、#f5f5f5、#ebebeb |
| 文字和操作 | --foreground / --primary / --primary-foreground / --muted-foreground / --placeholder | #0a0a0a、#0a0a0a、白、#525252、#737373。每个任务区一个主动作，其余 outline 或 ghost |
| 线与焦点 | --border / --input / --ring | 1px #e5e5e5、#e5e5e5、2px #171717，焦点偏移 2px。选中同时有字重或边线 |
| 状态和图表 | --success / --warning / --destructive，--chart-1/2/3 | 绿、琥珀、红只表示有文字说明的状态。图表用 #404040、#a3a3a3、#737373 配合虚实线和标签 |
| 间距 | --space-1 … --space-10 | 2、4、8、12、16、24、32、40、48、64。图标配文字 8，同组 12，区块 --grid-gap，页边 --page-x |
| 表面 | --radius-sm/md/lg，--shadow-panel / --shadow-overlay | 4/6/8px。卡片 1px 轻投影，浮层独立投影。禁止逐层叠加阴影 |
| 组件 | --control-size / --row-size / --header-size | 常规输入、选择和按钮 32，表格行最小 40，顶栏 48，常规图标 16，状态点 6 |

| 视口 | 逻辑栅格 --grid-columns | --page-x / --grid-gap / --panel-pad | 布局 |
| --- | --- | --- | --- |
| ≥ 90rem | 16 | 32 / 16 / 24 | 数据区最大 1600，示例最大 1200，KPI 四列 |
| 80rem 至 < 90rem | 16 | 24 / 16 / 16 | 笔记本四列，收紧卡片内边距，长筛选行按容器重排 |

仅在 1440 × 960 的桌面窗口验收，在同一窗口检查工作台侧栏展开和折叠。其余尺寸不做专项设计、截图或验收。视口决定页面骨架，组件按自身容器决定是否再降列。仅表格、代码等本身需要横向浏览的区域可以局部滚动。避免用全局 overflow-x:hidden、裁剪或缩放掩盖问题。

## 交付检查

1. 修改前运行 `npm run design:read`，读取本文、项目 Skill 和实际变量。列出页面路径、核心任务、空状态、数据状态和可触达的交互。不改变接口、授权和提交行为。未接入、真实零值、失败、演示必须区分。
2. 先在隔离开发环境运行 `npm run design:verify` 记录基线。使用 Node 26、npm 11 和本机 Chrome，在本机隔离副本先执行 `npm ci` 和 `npm run setup`。对比前保存旧的 design-artifacts 目录。禁止使用生产凭证或向真实店铺写入。
3. 完成后重新运行 `npm run design:verify`。它执行类型检查、生产构建，在本机开发集群创建随机命名的临时 PostgreSQL 库，迁移后仅在 127.0.0.1:3241 启动独立前端。默认覆盖登录、演示、日历和临时账号的总览、数据连接、搜索研究与优化建议。正常结束或测试失败后清理本次创建的临时库。只有已构建且源码未变时才单跑 `npm run design:review`。截图保存在 `design-artifacts/results`，执行 `npx playwright show-report design-artifacts/report` 查看报告。使用外部数据库时可在构建后运行 `npm run design:public` 只检查公开页面，仍需在隔离环境完成正式页验收。
4. 公开样本不覆盖登录后所有页面。修改正式页面、弹层、筛选或状态时，必须在隔离测试库用虚拟账号复现对应路径，补充桌面截图和断言。检查键盘、长中文、日期切换、表格末列、错误及空态。不能以相似演示替代。
5. 逐张查看截图，先检查首屏任务顺序、留白和对齐，再检查长页底部、溢出和遮挡。自动检测通过也要看图。发现问题直接修复源组件或共用变量，重建、重拍、复查，直至通过。失败时保留证据，说明具体阻塞，不跳过检查。
