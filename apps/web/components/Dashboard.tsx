"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard,
  ChartNoAxesCombined,
  Sparkles,
  FileChartColumn,
  SquarePen,
  Plug,
  PanelLeft,
  Download,
  Search,
  CircleHelp,
  ChevronRight,
  ChevronsUpDown,
  Menu,
  X,
  Store,
  Check,
  ArrowRight,
  Lightbulb,
  Globe2,
} from "lucide-react";
import { report, platforms, fmt, type Row } from "@/lib/metrics";
import { download, type SearchRow } from "@/lib/csv";
import type { Catalog } from "@/lib/shopify";
import { Analytics, Metrics, Period, Provider } from "./Overview";
import { Pages, Detail, PageIcon } from "./Pages";
import { Sources } from "./Sources";
import { createDraft, Editor, Plan, taskKey, type Task } from "./Plan";

const nav = [
  ["overview", "数据概览", LayoutDashboard, "工作台"],
  ["seo", "搜索表现", ChartNoAxesCombined, "分析"],
  ["geo", "AI 引用监控", Sparkles, "分析"],
  ["pages", "页面分析", FileChartColumn, "分析"],
  ["ideas", "内容机会", Lightbulb, "内容管理"],
  ["plan", "内容计划", SquarePen, "内容管理"],
  ["sources", "数据源连接", Plug, "店铺设置"],
] as const;
type View = (typeof nav)[number][0];
type Overlay = "help" | "search" | "shop" | "editor" | "detail" | null;
export default function Dashboard() {
  const [view, show] = useState<View>("overview"),
    [days, setDays] = useState(28),
    [collapsed, collapse] = useState(false),
    [mobile, drawer] = useState(false);
  const [dialog, open] = useState<Overlay>(null),
    [term, search] = useState(""),
    [selected, pick] = useState(""),
    [provider, filter] = useState(-1);
  const [tasks, list] = useState<Task[]>([]),
    [draft, setDraft] = useState<Task | null>(null),
    [storageError, notice] = useState("");
  const [catalog, store] = useState<Catalog | null>(null),
    [csv, setCsv] = useState<SearchRow[]>([]);
  const box = useRef<HTMLDialogElement>(null);
  const now = useMemo(() => report(days), [days]),
    before = useMemo(() => report(days, days), [days]);
  const row = now.rows.find((r) => r.url === selected);
  const section = nav.find((n) => n[0] === view)!;
  const dataView = !["sources", "plan"].includes(view);
  function go(v: View, p = -1) {
    open(null);
    drawer(false);
    filter(p);
    show(v);
    if (location.hash !== "#" + v) location.hash = v;
    window.scrollTo(0, 0);
  }
  function details(r: Row) {
    pick(r.url);
    open("detail");
  }
  function edit(t: Task) {
    setDraft(t);
    open("editor");
  }
  function persist(next: Task[]) {
    try {
      localStorage.setItem(taskKey, JSON.stringify(next));
      list(next);
      notice("");
      go("plan");
    } catch {
      notice("无法保存，请检查本机浏览器存储空间或权限。");
    }
  }
  useEffect(() => {
    function route() {
      show(nav.find((n) => n[0] === location.hash.slice(1))?.[0] ?? "overview");
      drawer(false);
      open(null);
    }
    function keys(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !box.current?.open
      ) {
        e.preventDefault();
        search("");
        open("search");
      }
      if (e.key === "Escape") drawer(false);
    }
    route();
    try {
      const data = JSON.parse(localStorage.getItem(taskKey) ?? "[]");
      if (Array.isArray(data)) list(data);
    } catch {
      notice("本地草稿读取失败。");
    }
    window.addEventListener("hashchange", route);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("hashchange", route);
      window.removeEventListener("keydown", keys);
    };
  }, []);
  useEffect(() => {
    if (dialog) {
      if (!box.current?.open) box.current?.showModal();
      box.current?.scrollTo(0, 0);
      box.current?.querySelector<HTMLElement>("input")?.focus();
    } else box.current?.close();
  }, [dialog]);
  function exportData() {
    const first = now.period[0].date,
      last = now.period.at(-1)!.date;
    download("ShopifyGEO-demo-" + first + "-" + last, [
      [
        "URL",
        "页面标题",
        "开始",
        "结束",
        "Google 搜索曝光",
        "Google 搜索点击",
        "AI 搜索曝光",
        "AI 搜索点击",
        ...platforms,
        "AI 引用",
        "关联销售额 USD",
        "数据类型",
      ],
      ...now.rows.map((r) => [
        r.url,
        r.title,
        first,
        last,
        r.impressions,
        r.clicks,
        r.aiImpressions,
        r.aiClicks,
        ...r.sources,
        r.cites,
        r.revenue,
        "演示数据",
      ]),
    ]);
  }
  const matches = now.rows.filter((r) =>
    (r.title + r.path + r.question)
      .toLowerCase()
      .includes(term.trim().toLowerCase()),
  );
  const title = {
    help: "指标说明",
    shop: "店铺工作区",
    search: "快速搜索",
    detail: "页面详情",
    editor: "内容任务",
  };
  return (
    <div
      className={
        "shell" + (collapsed ? " compact" : "") + (mobile ? " mobile-open" : "")
      }
    >
      <a
        className="skip"
        href="#workspace"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("workspace")?.focus();
        }}
      >
        跳到主要内容
      </a>
      {mobile && (
        <button
          className="shade"
          aria-label="关闭菜单"
          onClick={() => drawer(false)}
        />
      )}
      <aside className="rail">
        <div className="brand">
          <img src="/icon.svg" alt="" width="32" height="32" />
          <span>
            Shopify<span>GEO</span>
          </span>
        </div>
        <button
          className="shop"
          onClick={() => {
            drawer(false);
            open("shop");
          }}
          aria-label="店铺工作区"
        >
          <span className="bag">
            <Store size={17} />
          </span>
          <span className="shopname">
            DearDeer<small>deardeer.com</small>
          </span>
          <ChevronsUpDown size={15} />
        </button>
        <nav aria-label="主菜单">
          {nav.map(([id, label, Icon, group], i) => (
            <div key={id}>
              {nav[i - 1]?.[3] !== group && i > 0 && (
                <div className="nav-label">{group}</div>
              )}
              <a
                aria-current={view === id ? "page" : undefined}
                title={label}
                href={"#" + id}
                onClick={(e) => {
                  e.preventDefault();
                  go(id);
                }}
              >
                <Icon size={18} />
                <span>{label}</span>
                {id === "plan" && tasks.length > 0 && (
                  <small>{tasks.length}</small>
                )}
              </a>
            </div>
          ))}
        </nav>
        <div className="profile">
          <div>DD</div>
          <span>
            DearDeer<small>演示工作区</small>
          </span>
        </div>
      </aside>
      <div className="workspace">
        <header className="top">
          <button
            aria-label="折叠侧栏"
            className="icon desktop"
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft size={18} />
          </button>
          <button
            aria-label="打开菜单"
            className="icon mobile"
            onClick={() => drawer(true)}
          >
            <Menu size={20} />
          </button>
          <span className="crumb">
            {section[3]} <ChevronRight size={14} />
          </span>
          <b>{section[1]}</b>
          <div className="spacer" />
          <a className="link" href="/">
            我的店铺
          </a>
          <button
            className="finder"
            aria-label="快速搜索"
            onClick={() => {
              search("");
              open("search");
            }}
          >
            <Search size={16} />
            <span>搜索页面...</span>
            <kbd>⌘ K</kbd>
          </button>
          <button
            className="icon"
            aria-label="指标说明"
            onClick={() => open("help")}
          >
            <CircleHelp size={18} />
          </button>
        </header>
        <main id="workspace" tabIndex={-1}>
          <div className="heading">
            <div>
              <h1>
                {section[1]}
                {view !== "sources" && (
                  <span className="badge">
                    <i />
                    演示店铺
                  </span>
                )}
              </h1>
              <p>
                {dataView
                  ? now.period[0].date.replaceAll("-", "/") +
                    " – " +
                    now.period.at(-1)!.date.replaceAll("-", "/") +
                    "  ·  " +
                    (view === "geo"
                      ? "模拟回答中引用店铺页面的次数"
                      : view === "ideas"
                        ? "基于本期页面表现的建议"
                        : "对比前 " + days + " 天  ·  演示数据")
                  : view === "plan"
                    ? "整理选题、优化已有页面，保存本地草稿。"
                    : "本机只读预览，导入结果不会写入演示店铺。"}
              </p>
            </div>
            {dataView && (
              <div className="actions">
                <Period days={days} setDays={setDays} />
                <button
                  className="primary"
                  onClick={exportData}
                  title="导出当前时段的全部页面数据"
                >
                  <Download size={16} />
                  导出报表
                </button>
              </div>
            )}
          </div>
          {(view === "overview" || view === "seo") && (
            <>
              <Metrics now={now} before={before} />
              <Analytics
                seo={view === "seo"}
                now={now}
                onProvider={(id) => go("geo", id)}
              />
            </>
          )}
          {view === "geo" && (
            <div className="metrics">
              {platforms.map((p, i) => (
                <button
                  key={p}
                  className="card channel"
                  aria-pressed={provider === i}
                  onClick={() => filter(provider === i ? -1 : i)}
                >
                  <Provider index={i} />
                  <strong>{fmt(now.sources[i])}</strong>
                  <small>次模拟引用</small>
                </button>
              ))}
            </div>
          )}
          {["overview", "pages", "geo", "seo"].includes(view) && (
            <Pages
              key={view}
              rows={now.rows}
              detail={details}
              more={view === "overview" ? () => go("pages") : undefined}
              geo={view === "geo"}
              provider={provider}
              selectProvider={filter}
            />
          )}
          {view === "ideas" && (
            <section className="card inner">
              <h2>优先优化的页面</h2>
              <p>
                筛选点击率低于全站均值的页面，按达到均值时的点击差额排序。差额只用于排序，不代表增长预测。
              </p>
              {now.rows
                .map((r) => ({
                  ...r,
                  gap: Math.round(
                    (r.impressions * now.total.clicks) / now.total.impressions -
                      r.clicks,
                  ),
                }))
                .filter((r) => r.gap > 0)
                .sort((a, b) => b.gap - a.gap)
                .map((r) => (
                  <div className="idea" key={r.url}>
                    <PageIcon path={r.path} />
                    <div>
                      <b>{r.title}</b>
                      <p>
                        点击差额 {r.gap} · 建议在标题和开篇回应「{r.question}」
                      </p>
                    </div>
                    <button
                      className="control"
                      onClick={() => edit(createDraft(r))}
                    >
                      加入计划
                    </button>
                  </div>
                ))}
            </section>
          )}
          {view === "plan" && <Plan tasks={tasks} edit={edit} />}
          {view === "sources" && (
            <Sources
              rows={csv}
              setRows={setCsv}
              catalog={catalog}
              store={store}
            />
          )}
        </main>
      </div>
      <dialog
        ref={box}
        onCancel={() => open(null)}
        aria-labelledby="dialogTitle"
      >
        <div className="modal">
          <header>
            <h2 id="dialogTitle">{dialog && title[dialog]}</h2>
            <button
              className="icon"
              aria-label="关闭"
              onClick={() => open(null)}
            >
              <X size={19} />
            </button>
          </header>
          {dialog === "search" && (
            <>
              <input
                type="search"
                className="field"
                aria-label="搜索店铺页面"
                value={term}
                onChange={(e) => search(e.target.value)}
                placeholder="搜索演示店铺的标题、URL 或问题"
              />
              {matches.map((r) => (
                <button
                  className="page-link result"
                  key={r.path}
                  onClick={() => details(r)}
                >
                  <PageIcon path={r.path} />
                  <span className="page-title">
                    <b>{r.title}</b>
                    <span>{r.path}</span>
                  </span>
                </button>
              ))}
              {!matches.length && <p>暂无结果</p>}
            </>
          )}
          {dialog === "detail" && row && (
            <Detail row={row} plan={() => edit(createDraft(row))} />
          )}
          {dialog === "editor" && draft && (
            <>
              <Editor
                initial={draft}
                exists={tasks.some((t) => t.id === draft.id)}
                save={(t) =>
                  persist([t, ...tasks.filter((v) => v.id !== t.id)])
                }
                remove={() => persist(tasks.filter((v) => v.id !== draft.id))}
              />
              {storageError && <p role="alert">{storageError}</p>}
            </>
          )}
          {dialog === "help" && (
            <>
              <h3>Google 搜索与 AI 搜索</h3>
              <p>
                搜索总量已包含 AI 搜索。AI 搜索指 AI Overviews 和 AI Mode
                的合计曝光或点击，不含 Gemini 应用。
              </p>
              <h3>AI 引用</h3>
              <p>
                只有回答中出现具体 URL
                才记作引用。品牌提及和爬虫访问不计入。此版本使用模拟采样，不能代表真实用户看到的答案。
              </p>
              <h3>关联销售额</h3>
              <p>
                以该页面为入口的会话成交额，币种为美元。不能据此确认单次 AI
                引用带来的销售。
              </p>
              <h3>当前数据范围</h3>
              <p>
                演示店铺使用截至 2026 年 12 月 17
                日的固定样本，导出覆盖所选周期的全部页面。演示数据与已登录账号分开。
              </p>
            </>
          )}
          {dialog === "shop" && (
            <>
              <div className="summary-line">
                <span className="provider">
                  <Globe2 size={17} />
                  deardeer.com · 演示店铺
                </span>
                <Check color="#12a288" size={18} />
              </div>
              <p>
                当前工作台为本地演示环境。登录后可以预览已授权店铺的商品和文章。
              </p>
              <button className="primary" onClick={() => go("sources")}>
                前往数据源连接
                <ArrowRight size={16} />
              </button>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
