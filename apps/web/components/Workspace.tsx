"use client";
import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  LayoutDashboard,
  Telescope,
  Check,
  ArrowRight,
  ChevronsUpDown,
  ChevronRight,
  ArrowLeft,
  Settings2,
  ListChecks,
  Bell,
  SlidersHorizontal,
  FileSearch,
  ExternalLink,
  Globe,
  LogOut,
  Menu,
  PanelsTopLeft,
  Pencil,
  Plus,
  ShieldCheck,
  Store,
  Trash2,
  X,
  Cable,
  FolderOpen,
  ScanSearch,
  Radio,
  BookOpenText,
  ChartNoAxesCombined,
} from "lucide-react";
import Overview from "./StoreOverview";
import { Operations, AlertSettings, Reviews } from "./Operations";
import Suggestions from "./Suggestions";
import Studio from "./Studio";
import Audit from "./Audit";
import Impact from "./Impact";
import Gsc from "./Gsc";
import Research from "./Research";
import Commerce from "./Commerce";
import dynamic from "next/dynamic";
import { Traffic } from "./Traffic";
import { MonitorCenter } from "./MonitorCenter";
import { Library } from "./Library";
import { Sources } from "./Sources";
import { Plan, Editor, type Task } from "./Plan";
import type { Catalog } from "@/lib/shopify";
import type { SearchRow } from "@/lib/csv";
import type { shopList } from "@/lib/server/directory";
import {
  ConnectionBadges,
  ShopifyConnection,
  ServiceSettings,
  shopStatus as status,
} from "./Connections";
const Insights = dynamic(() => import("./Insights"), {
  loading: () => <p role="status">正在加载分析工具…</p>,
});
type Shop = Awaited<ReturnType<typeof shopList>>[number];
type Props = {
  shops: Shop[];
  storeId?: string;
  name: string;
  email: string;
  configured: boolean;
  callback: string;
  tasks: Task[];
  result?: string;
};
const resultText: Record<string, string> = {
  ok: "Shopify 授权成功，可前往站点诊断同步目录。",
  invalid: "授权回调参数缺失或重复。请从店铺管理重新发起授权。",
  signature:
    "Shopify 回调签名不匹配。请核对同一应用的 Client ID 和当前密钥，更新后重启工作台。",
  clock: "回调时间超出 5 分钟。请检查电脑的自动时间设置并重新授权。",
  incomplete:
    "Shopify 未返回完整授权码和请求标识。请从工作台重新授权并确认应用安装方式。",
  state: "授权请求已使用或被新的请求替代。请从工作台重新授权。",
  expired: "授权请求已超过 10 分钟，请重新授权。",
  changed: "登录会话已变化。请在同一个浏览器窗口重新授权。",
  domain: "Shopify 返回的店铺与所选店铺不同，请核对永久域名。",
  token: "Shopify 令牌兑换失败。请核对应用密钥及离线令牌设置，再重新授权。",
  identity: "未能验证 Shopify 店铺身份，请核对永久域名和应用权限。",
  timeout: "Shopify 响应超时，请检查网络后重新授权。",
  configuration: "应用配置不完整，请检查授权设置。",
  session: "登录会话已失效，请重新登录后授权。",
  conflict: "这家 Shopify 店铺已被绑定，请先解除原连接。",
  scope: "未取得完整读取权限，请检查应用配置。",
  failed: "Shopify 授权未完成，请核对应用凭证、回调地址和店铺。",
};
const titles = {
  add: "添加店铺",
  switch: "切换店铺",
  rename: "编辑店铺名称",
  disconnect: "断开 Shopify",
  remove: "移除店铺",
  task: "内容任务",
  setup: "Shopify 授权设置",
};
const settingsPages = [
  ["sources", "数据连接", Cable],
  ["data-check", "数据核对", ListChecks],
  ["alerts", "预警通知", Bell],
  ["services", "服务配置", SlidersHorizontal],
  ["preview", "数据预览", FileSearch],
] as const;
const sections = [
  {
    key: "overview",
    label: "经营总览",
    icon: LayoutDashboard,
    pages: ["overview"],
  },
  {
    key: "stores",
    label: "店铺管理",
    icon: Store,
    pages: ["stores", ...settingsPages.map(([key]) => key)],
  },
  {
    key: "catalog",
    label: "站点诊断",
    icon: ScanSearch,
    pages: ["catalog", "audit"],
  },
  {
    key: "research",
    label: "搜索研究",
    icon: Telescope,
    pages: ["research", "gsc"],
  },
  {
    key: "monitor",
    label: "AI 引用监测",
    icon: Radio,
    pages: ["monitor", "competition"],
  },
  {
    key: "traffic",
    label: "流量归因",
    icon: ChartNoAxesCombined,
    pages: ["traffic", "commerce"],
  },
  {
    key: "studio",
    label: "内容中心",
    icon: BookOpenText,
    pages: ["plan", "suggestions", "studio", "impact", "value", "reviews"],
  },
] as const;
type Tab = (typeof sections)[number]["pages"][number];
const labels: Partial<Record<Tab, string>> = {
  traffic: "流量概览",
  commerce: "电商转化",
  research: "关键词与竞品",
  gsc: "GSC 深度分析",
  catalog: "页面诊断",
  audit: "技术审计",
  plan: "内容计划",
  suggestions: "优化建议",
  studio: "内容创作",
  impact: "文章复盘",
  reviews: "效果复查",
  value: "商业价值",
  monitor: "问题监测",
  competition: "引用竞争",
};
type ShopFilter = "all" | "connected" | "pending";
const link = (id: string) => "/?store=" + encodeURIComponent(id);
const pages: readonly Tab[] = sections.flatMap((s) => s.pages);
export default function Workspace({
  shops,
  storeId,
  name,
  email,
  configured,
  callback,
  tasks: initialTasks,
  result,
}: Props) {
  const active = shops.find((s) => s.id === storeId);
  const [tasks, setTasks] = useState(initialTasks);
  const [shopFilter, setShopFilter] = useState<ShopFilter>("all");
  const [google, setGoogle] = useState(active?.google);
  const [target, select] = useState(active),
    [tab, view] = useState<Tab>("stores"),
    [modal, open] = useState<keyof typeof titles | null>(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [mobile, drawer] = useState(false);
  const [watchTarget, targetPage] = useState("");
  const [draft, edit] = useState<Task | null>(null),
    [catalog, store] = useState<Catalog | null>(null),
    [rows, setRows] = useState<SearchRow[]>([]);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const applyHash = () => {
      const filter = new URLSearchParams(location.search).get("shopify");
      setShopFilter(
        filter === "pending" || filter === "connected" ? filter : "all",
      );
      const matched = location.hash.startsWith("#suggestions?")
        ? "suggestions"
        : pages.find((key) => location.hash === "#" + key);
      if (active) {
        view(matched ?? (result ? "stores" : "overview"));
        drawer(false);
        if (matched !== "monitor") targetPage("");
        window.scrollTo(0, 0);
      }
    };
    applyHash();
    window.addEventListener("hashchange", applyHash);
    window.addEventListener("popstate", applyHash);
    if (result)
      history.replaceState(
        null,
        "",
        active ? link(active.id) + "#stores" : "/",
      );
    return () => {
      window.removeEventListener("hashchange", applyHash);
      window.removeEventListener("popstate", applyHash);
    };
  }, [active, result]);
  useEffect(() => {
    if (modal) {
      ref.current?.showModal();
      ref.current?.querySelector("input")?.focus();
    } else ref.current?.close();
  }, [modal]);
  function show(m: keyof typeof titles | null, shop = active) {
    select(shop);
    fail("");
    open(m);
    drawer(false);
  }
  async function logout() {
    wait(true);
    fail("");
    try {
      const res = await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!res.ok) throw Error();
      location.replace("/");
    } catch {
      fail("退出失败，请重试。");
      wait(false);
    }
  }
  async function run(
    action: string,
    data: Record<string, unknown> = {},
    shop = target,
  ) {
    if (busy) return;
    if (action === "connect" && !configured) {
      show("setup", shop);
      return;
    }
    wait(true);
    fail("");
    try {
      const res = await fetch("/api/shops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, action, id: shop?.id }),
      });
      const out = await res.json();
      if (!res.ok) {
        fail(out.error || "请求失败。");
        wait(false);
        return;
      }
      if (out.url) location.assign(out.url);
      else {
        const href =
          action === "remove"
            ? (active && active.id !== shop?.id ? link(active.id) : "/") +
              "#stores"
            : link(out.shop?.id ?? shop?.id) +
              (action.endsWith("Task") ? "#plan" : "#stores");
        history.replaceState(null, "", href);
        location.reload();
      }
    } catch {
      fail("无法完成操作，请稍后重试。");
      wait(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (modal)
      void run(modal, Object.fromEntries(new FormData(e.currentTarget)));
  }
  const byStatus: Record<ShopFilter, Shop[]> = {
    all: shops,
    connected: [],
    pending: [],
  };
  for (const shop of shops)
    byStatus[status(shop) === "已连接" ? "connected" : "pending"].push(shop);
  const visibleShops = byStatus[shopFilter];
  function filterShops(value: ShopFilter) {
    if (value === shopFilter) return;
    const url = new URL(location.href);
    if (value === "all") url.searchParams.delete("shopify");
    else url.searchParams.set("shopify", value);
    url.hash = "stores";
    history.pushState(null, "", url);
    setShopFilter(value);
  }
  const section = sections.find((s) => s.pages.some((p) => p === tab))!;
  const heading = section.label;
  const managing = section.key === "stores";
  const settings = managing && tab !== "stores" && active;
  const main = useRef<HTMLElement>(null);
  const previousTab = useRef(tab);
  useEffect(() => {
    const wasSettings = settingsPages.some(
      ([key]) => key === previousTab.current,
    );
    previousTab.current = tab;
    if (settings && !wasSettings) {
      main.current?.focus({ preventScroll: true });
    } else if (wasSettings && tab === "stores") {
      document.getElementById("manage-current-store")?.focus();
    }
  }, [tab, settings]);
  function navigate(key: Tab) {
    targetPage("");
    view(key);
    setShopFilter("all");
    drawer(false);
    fail("");
    const dest = active ? link(active.id) + "#" + key : "/";
    if (location.pathname + location.search + location.hash !== dest)
      history.pushState(null, "", dest);
    window.scrollTo(0, 0);
  }
  return (
    <div className={"shell real" + (mobile ? " mobile-open" : "")}>
      <a
        className="skip"
        href="#workspace-main"
        onClick={(event) => {
          event.preventDefault();
          main.current?.focus();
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
          <img src="/icon.svg" width="32" height="32" alt="" />
          <span>
            Shopify<span>GEO</span>
          </span>
        </div>
        <button
          className="shop"
          aria-label="切换店铺"
          onClick={() => show(active ? "switch" : "add")}
        >
          <span className="bag">
            <Store size={17} />
          </span>
          <span className="shopname">
            {active?.name ?? "添加第一家店铺"}
            <small>{active?.domain ?? "连接 Shopify"}</small>
          </span>
          <ChevronsUpDown size={15} />
        </button>
        <nav aria-label="工作区">
          <div className="nav-label">我的工作区</div>
          {sections.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              disabled={!active && key !== "stores"}
              aria-current={key === section.key ? "page" : undefined}
              onClick={() => navigate(key)}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
          <div className="nav-label">体验</div>
          <a href="/demo">
            <PanelsTopLeft size={18} />
            演示工作台
            <ExternalLink size={14} />
          </a>
        </nav>
        <div className="profile">
          <div>{name.slice(0, 1).toUpperCase()}</div>
          <span>
            {name}
            <small title={email}>{email}</small>
          </span>
          <button
            disabled={busy}
            className="icon"
            aria-label="退出登录"
            title="退出登录"
            onClick={logout}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="top">
          <button
            className="mobile icon"
            aria-label="打开菜单"
            onClick={() => drawer(true)}
          >
            <Menu size={19} />
          </button>
          <span className="crumb">
            个人工作区
            <ChevronRight size={14} />
          </span>
          <b>{settings ? "店铺设置" : heading}</b>
          <div className="spacer" />
          <span className="user-label">{email}</span>
          <button className="link" disabled={busy} onClick={logout}>
            退出
          </button>
        </header>
        <main
          id="workspace-main"
          ref={main}
          tabIndex={-1}
          aria-labelledby={settings ? "settings-heading" : undefined}
        >
          {settings ? (
            <div className="settings-head">
              <a className="settings-back" href="#stores">
                <ArrowLeft aria-hidden="true" size={15} />
                返回店铺列表
              </a>
              <div className="heading">
                <div className="store-line">
                  <img src="/storefront.svg" width="56" height="56" alt="" />
                  <div className="store-title">
                    <h1 id="settings-heading">{settings.name}</h1>
                    <small translate="no">{settings.domain}</small>
                  </div>
                </div>
                <button className="control" onClick={() => show("setup")}>
                  <Settings2 aria-hidden="true" size={15} />
                  应用设置
                </button>
              </div>
              <nav className="settings-nav" aria-label="店铺设置">
                {settingsPages.map(([key, label, Icon]) => (
                  <a
                    key={key}
                    href={"#" + key}
                    aria-current={tab === key ? "page" : undefined}
                  >
                    <Icon aria-hidden="true" size={16} />
                    {label}
                  </a>
                ))}
              </nav>
            </div>
          ) : (
            <div className="heading">
              <div>
                <h1>{heading}</h1>
                <p>
                  {managing
                    ? "按 Shopify 授权状态筛选店铺，管理各店的数据连接。"
                    : active?.name + " · " + active?.domain}
                </p>
              </div>
              {managing && (
                <button className="primary" onClick={() => show("add")}>
                  <Plus aria-hidden="true" size={16} />
                  添加店铺
                </button>
              )}
            </div>
          )}
          {!managing && section.pages.length > 1 && (
            <div
              className="section-pages"
              role="group"
              aria-label={heading + "栏目"}
            >
              {section.pages.map((key) => (
                <button
                  key={key}
                  aria-current={key === tab ? "page" : undefined}
                  onClick={() => navigate(key)}
                >
                  {labels[key]}
                </button>
              ))}
            </div>
          )}
          {managing && result && Object.hasOwn(resultText, result) && (
            <div
              role="status"
              aria-live="polite"
              className={"notice " + (result === "ok" ? "good" : "")}
            >
              {resultText[result]}
            </div>
          )}
          {!modal && error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {tab === "stores" && (
            <>
              <section className="card directory" aria-label="我的店铺">
                <header>
                  {active ? (
                    <div
                      className="shop-filters"
                      role="group"
                      aria-label="按 Shopify 授权状态筛选"
                    >
                      {(
                        [
                          ["all", "全部店铺", shops.length],
                          ["connected", "已授权", byStatus.connected.length],
                          ["pending", "待授权", byStatus.pending.length],
                        ] as const
                      ).map(([key, label, count]) => (
                        <button
                          key={key}
                          aria-pressed={shopFilter === key}
                          onClick={() => filterShops(key)}
                        >
                          {label} <span>{count}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <h2>我的店铺</h2>
                  )}
                  <button className="link" onClick={() => show("setup")}>
                    应用设置
                    <ChevronRight aria-hidden="true" size={14} />
                  </button>
                </header>
                {!active ? (
                  <div className="onboard">
                    <div className="bag">
                      <Store aria-hidden="true" size={32} />
                    </div>
                    <h3>添加第一家 Shopify 店铺</h3>
                    <p>
                      先用店铺的 myshopify.com 域名创建工作区。
                      <br />
                      完成授权后，可以读取商品与博客文章。
                    </p>
                    <button className="primary" onClick={() => show("add")}>
                      开始添加
                      <ArrowRight aria-hidden="true" size={16} />
                    </button>
                  </div>
                ) : !visibleShops.length ? (
                  <div className="store-empty">
                    <p role="status">
                      {shopFilter === "connected"
                        ? "暂无已授权的 Shopify 店铺"
                        : "所有店铺均已完成 Shopify 授权"}
                    </p>
                    <button
                      className="link"
                      onClick={() => {
                        filterShops("all");
                        main.current
                          ?.querySelector<HTMLButtonElement>(
                            ".shop-filters button",
                          )
                          ?.focus();
                      }}
                    >
                      查看全部店铺
                    </button>
                  </div>
                ) : (
                  visibleShops.map((s, index) => (
                    <div key={s.id} className="store-entry">
                      <div className="store-line">
                        <img
                          src="/storefront.svg"
                          width="44"
                          loading={index > 6 ? "lazy" : "eager"}
                          height="44"
                          alt=""
                        />
                        <div className="store-title">
                          <b>{s.name}</b>
                          {active.id === s.id && (
                            <span className="tag">当前店铺</span>
                          )}
                          <small translate="no">{s.domain}</small>
                        </div>
                      </div>
                      <ConnectionBadges
                        shop={s}
                        google={
                          s.id === active.id && google ? google : s.google
                        }
                      />
                      <div className="actions store-actions">
                        <a
                          className="control manage-store"
                          id={
                            s.id === active.id
                              ? "manage-current-store"
                              : undefined
                          }
                          href={
                            s.id === active.id
                              ? "#sources"
                              : link(s.id) + "#sources"
                          }
                        >
                          <Cable aria-hidden="true" size={15} />
                          管理连接
                        </a>
                        {s.id !== active.id ? (
                          <a className="control" href={link(s.id)}>
                            切换到此店
                          </a>
                        ) : (
                          s.connectedAt && (
                            <a className="control" href="#catalog">
                              <FolderOpen size={15} aria-hidden="true" />
                              查看页面诊断
                            </a>
                          )
                        )}
                        <button
                          className="rename-store"
                          onClick={() => show("rename", s)}
                        >
                          <Pencil aria-hidden="true" size={14} />
                          改名
                        </button>
                        {!s.connectedAt && (
                          <button
                            className="icon error"
                            aria-label={"移除 " + s.name}
                            onClick={() => show("remove", s)}
                          >
                            <Trash2 aria-hidden="true" size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </section>
              <div className="policy">
                <ShieldCheck size={16} aria-hidden="true" />
                <p>
                  默认只读。开通写入权限并重新授权后，可将已审核的文章存为
                  Shopify 草稿，系统不会自动发布。
                </p>
              </div>
            </>
          )}
          {settings && (
            <section
              className="store-connections"
              key={settings.id}
              aria-label="数据源设置"
            >
              {tab === "sources" && (
                <ShopifyConnection
                  shop={settings}
                  busy={busy}
                  connect={() => run("connect", {}, settings)}
                  disconnect={() => show("disconnect", settings)}
                />
              )}
              <div hidden={tab !== "sources" && tab !== "data-check"}>
                <Traffic
                  id={settings.id}
                  onConnection={setGoogle}
                  checkData={tab === "data-check"}
                />
              </div>
              <div hidden={tab !== "alerts"}>
                <AlertSettings id={settings.id} />
              </div>
              {tab === "services" && <ServiceSettings shop={settings} />}
              <div hidden={tab !== "preview"} className="data-preview">
                <div className="preview-note">
                  <div>
                    <h2>店铺与搜索报表预览</h2>
                    <p>
                      可单独读取任一来源，或按完整网址匹配两份数据。刷新后清空预览。
                    </p>
                  </div>
                  <a className="link" href="#catalog">
                    前往页面诊断保存数据{" "}
                    <ChevronRight size={15} aria-hidden="true" />
                  </a>
                </div>
                <Sources
                  shopId={settings.id}
                  connected={Boolean(settings.connectedAt)}
                  onConnect={() => run("connect", {}, settings)}
                  rows={rows}
                  setRows={setRows}
                  store={store}
                  catalog={catalog}
                />
              </div>
            </section>
          )}
          {tab === "reviews" && active && (
            <Reviews id={active.id} key={active.id} />
          )}
          {tab === "overview" && active?.connectedAt && (
            <Operations
              id={active.id}
              key={`operations:${active.id}`}
              create={(t) => {
                edit(t);
                show("task");
              }}
            />
          )}
          {tab === "overview" && active && (
            <Overview key={`overview:${active.id}`} id={active.id} />
          )}
          {tab === "gsc" && active && (
            <Gsc
              key={active.id}
              id={active.id}
              onTask={(t) => {
                edit(t);
                show("task");
              }}
            />
          )}
          {tab === "research" && active && (
            <Research key={active.id} id={active.id} />
          )}
          {tab === "audit" && active && (
            <Audit
              key={active.id}
              id={active.id}
              onTask={(t) => {
                edit(t);
                show("task");
              }}
            />
          )}
          {(tab === "value" || tab === "competition") && active && (
            <Insights
              key={active.id + tab}
              mode={tab}
              id={active.id}
              onTask={(t) => {
                edit(t);
                show("task");
              }}
            />
          )}
          {tab === "impact" && active && (
            <Impact
              key={active.id}
              id={active.id}
              onTask={(t) => {
                edit(t);
                show("task");
              }}
            />
          )}
          {tab === "studio" && active && (
            <Studio key={active.id} id={active.id} />
          )}
          {tab === "commerce" && active && (
            <Commerce
              key={active.id}
              id={active.id}
              onTask={(t) => {
                edit(t);
                show("task");
              }}
            />
          )}
          {tab === "traffic" && active && (
            <Traffic
              key={active.id}
              id={active.id}
              onTask={(t) => {
                edit(t);
                show("task");
              }}
            />
          )}
          {tab === "monitor" && active && (
            <MonitorCenter
              initialTarget={watchTarget}
              key={active.id}
              id={active.id}
              onTask={(t) => {
                edit(t);
                show("task");
              }}
            />
          )}
          {tab === "catalog" && active && (
            <Library
              monitor={(url) => {
                targetPage(url);
                view("monitor");
                history.replaceState(null, "", link(active.id) + "#monitor");
                window.scrollTo(0, 0);
              }}
              key={active.id}
              id={active.id}
              connected={!!active.connectedAt}
              connect={() => navigate("sources")}
              onTask={(t) => {
                edit(t);
                show("task");
              }}
            />
          )}
          {tab === "suggestions" && active && (
            <Suggestions
              key={active.id}
              id={active.id}
              onTasks={(incoming) =>
                setTasks((old) => [
                  ...incoming,
                  ...old.filter((t) => !incoming.some((i) => i.id === t.id)),
                ])
              }
              edit={(t) => {
                edit(t);
                show("task");
              }}
            />
          )}
          {tab === "plan" && active && (
            <Plan
              remote
              tasks={tasks}
              edit={(t) => {
                edit(t);
                show("task");
              }}
            />
          )}
        </main>
      </div>
      <dialog
        ref={ref}
        onCancel={() => show(null)}
        aria-labelledby="manage-title"
      >
        <div className="modal">
          <header>
            <h2 id="manage-title">{modal && titles[modal]}</h2>
            <button
              className="icon"
              aria-label="关闭"
              onClick={() => show(null)}
            >
              <X size={19} />
            </button>
          </header>
          {modal === "switch" && (
            <>
              {shops.map((s) => (
                <a
                  key={s.id}
                  className="summary-line store-link"
                  href={link(s.id)}
                >
                  <Store size={18} />
                  <div>
                    {s.name}
                    <small translate="no">{s.domain}</small>
                  </div>
                  {s.id === storeId && <Check size={18} />}
                </a>
              ))}
              <button className="primary full" onClick={() => show("add")}>
                添加店铺
              </button>
            </>
          )}
          {(modal === "add" || modal === "rename") && (
            <form onSubmit={submit}>
              <label htmlFor="shopName">店铺名称</label>
              <input
                className="field"
                id="shopName"
                name="name"
                autoComplete="off"
                placeholder="例如 HeyIce Australia…"
                required
                maxLength={80}
                defaultValue={modal === "rename" ? target?.name : ""}
              />
              {modal === "add" && (
                <>
                  <label htmlFor="domain">Shopify 永久域名</label>
                  <input
                    className="field"
                    name="domain"
                    id="domain"
                    placeholder="例如 heyice.myshopify.com…"
                    spellCheck={false}
                    autoComplete="off"
                    autoCapitalize="none"
                    required
                  />
                  <p>
                    在 Shopify 后台的设置 → 域名中查看。请输入 myshopify.com
                    地址，稍后可继续授权。
                  </p>
                </>
              )}
              <button
                className="primary full"
                disabled={busy}
                aria-live="polite"
              >
                {busy
                  ? "正在保存…"
                  : modal === "add"
                    ? "保存并切换"
                    : "保存名称"}
              </button>
            </form>
          )}
          {modal === "setup" && (
            <>
              <div className="summary-line">
                <Globe size={16} />
                {configured ? "应用凭证已配置" : "应用凭证未配置"}
              </div>
              <p>
                在 Shopify Dev Dashboard
                配置独立应用，将以下完整地址加入允许的重定向网址。
              </p>
              <code>{callback}</code>
              {callback.startsWith("http://") && (
                <p>
                  当前为本机地址。联调时请将 BETTER_AUTH_URL 设为你控制的 HTTPS
                  地址，重启服务后从同一地址登录。
                </p>
              )}
              <p>卸载通知地址（app/uninstalled）</p>
              <code>{new URL("/api/shopify/uninstalled", callback).href}</code>
              <p>
                默认申请 read_products 和 read_content。开启草稿写入的店铺改用
                write_content。在服务端配置
                SHOPIFY_CLIENT_ID、SHOPIFY_CLIENT_SECRET，重启服务后再授权。请勿在此输入密钥。
              </p>
              <a
                className="primary"
                href="https://dev.shopify.com/dashboard"
                target="_blank"
                rel="noreferrer"
              >
                打开 Shopify 开发者后台
                <ExternalLink size={15} />
              </a>
            </>
          )}
          {modal === "task" && draft && (
            <Editor
              remote
              initial={draft}
              exists={tasks.some((t) => t.id === draft.id)}
              save={(task) => run("saveTask", { task }, active)}
              remove={() => run("deleteTask", { taskId: draft.id }, active)}
            />
          )}
          {modal === "disconnect" && (
            <form onSubmit={submit}>
              <p>
                这会从本系统清除 {target?.domain} 的 Shopify 和 Google
                令牌。自动采样会暂停，本地页面、报表、历史采样与任务保留。如要彻底撤销授权，请在
                Shopify 后台卸载应用。
              </p>
              <button className="primary danger" disabled={busy}>
                确认断开
              </button>
            </form>
          )}
          {modal === "remove" && (
            <form onSubmit={submit}>
              <p>
                将永久删除本系统中的店铺及其全部页面、报表、监测计划、采样和草稿。Shopify
                上的原始内容不受影响。
              </p>
              <label htmlFor="confirm">请完整输入 {target?.domain}</label>
              <input
                id="confirm"
                spellCheck={false}
                name="confirm"
                className="field"
                required
                autoComplete="off"
              />
              <button className="primary danger" disabled={busy}>
                确认移除
              </button>
            </form>
          )}
          {modal && error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
      </dialog>
    </div>
  );
}
