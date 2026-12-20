import { canonical } from "@/lib/monitor";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Boxes,
  BookOpen,
  Package,
  Layers,
  RefreshCw,
  ChevronRight,
  Download,
  Search,
  ChartNoAxesCombined,
  ScanSearch,
  ArrowUpRight,
  SquarePen,
  X,
} from "lucide-react";
import {
  type Desk,
  type Review,
  analyse,
  checklist,
  engines,
  scopeText,
  previousPeriod,
} from "@/lib/analysis";
import { download } from "@/lib/csv";
import { createDraft, type Task } from "./Plan";

type Props = {
  monitor: (url: string) => void;
  id: string;
  connected: boolean;
  connect: () => void;
  onTask: (t: Task) => void;
};
const categories = [
  ["全部页面", Layers],
  ["商品", Package],
  ["系列", Boxes],
  ["博客文章", BookOpen],
] as const;
const fmt = (n?: number) => (n == null ? "—" : n.toLocaleString("zh-CN"));
const today = () => new Date().toLocaleDateString("sv-SE");
type Run = (
  action: string,
  values?: Record<string, unknown>,
) => Promise<boolean>;
async function request(
  id: string,
  action: string,
  values: Record<string, unknown> = {},
): Promise<Desk | null> {
  const res = await fetch("/api/catalog", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, action, ...values }),
  });
  const body = await res.json();
  if (!res.ok) throw Error(body.error || "请求失败。");
  return body;
}
export function Library({ id, connected, connect, onTask, monitor }: Props) {
  const [desk, update] = useState<Desk | null>(null),
    [busy, wait] = useState("read"),
    [error, fail] = useState(""),
    [notice, tell] = useState("");
  const [kind, choose] = useState("全部页面"),
    [query, search] = useState(""),
    [filter, limit] = useState("当前目录"),
    [page, go] = useState(0);
  const [selected, pick] = useState(""),
    [order, sort] = useState("优先检查");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let mounted = true;
    request(id, "read")
      .then((d) => {
        if (mounted) update(d);
      })
      .catch(() => {
        if (mounted) fail("无法读取目录，请刷新重试。");
      })
      .finally(() => {
        if (mounted) wait("");
      });
    return () => {
      mounted = false;
    };
  }, [id]);
  useEffect(() => {
    if (selected) dialog.current?.showModal();
  }, [selected]);
  const report = desk?.report;
  const run: Run = async (action, values = {}) => {
    if (busy) return false;
    wait(action);
    fail("");
    tell("");
    try {
      const next = await request(id, action, {
        start: report?.start,
        end: report?.end,
        scope: report?.scope,
        ...values,
      });
      if (!next) return true;
      update(next);
      if (action === "sync") {
        go(0);
        tell(
          "已同步 " + next.pages.filter((p) => p.active).length + " 个页面。",
        );
      }
      if (action === "import" || action === "googleSync") {
        go(0);
        tell(
          next.report?.rows.length
            ? "已保存报表。"
            : "Google 未返回匹配的网页，已保存空报表。",
        );
      }
      return true;
    } catch (e) {
      fail(e instanceof Error ? e.message : "操作失败，请重试。");
      return false;
    } finally {
      wait("");
    }
  };
  const pages = useMemo(() => (desk ? analyse(desk) : []), [desk]);
  const active = pages.filter((p) => p.active);
  const review = pages.find((p) => p.gid === selected);
  const matching = active.filter((p) => p.metrics);
  const results = pages
    .filter(
      (p) =>
        (filter === "已移出目录" ? !p.active : p.active) &&
        (kind === "全部页面" || p.kind === kind) &&
        (p.title + " " + p.url + " " + p.aliases.join(" ") + " " + p.metaTitle)
          .toLowerCase()
          .includes(query.trim().toLowerCase()) &&
        (filter !== "有检查项" || p.checks.length > 0) &&
        (filter !== "无店铺网址" || !p.url) &&
        (filter !== "有搜索数据" || p.metrics) &&
        (filter !== "有引用记录" || p.cited) &&
        (filter !== "有展示无点击" ||
          (p.metrics?.impressions && p.metrics.clicks === 0)),
    )
    .sort((a, b) =>
      order === "展示次数"
        ? (b.metrics?.impressions ?? -1) - (a.metrics?.impressions ?? -1)
        : order === "点击次数"
          ? (b.metrics?.clicks ?? -1) - (a.metrics?.clicks ?? -1)
          : order === "最近更新"
            ? b.sourceUpdatedAt.localeCompare(a.sourceUpdatedAt)
            : b.checks.length - a.checks.length,
    );
  const last = Math.max(0, Math.ceil(results.length / 10) - 1),
    index = Math.min(page, last);
  function exportRows() {
    download("shopify-pages-" + today(), [
      [
        "类型",
        "标题",
        "网址",
        "状态",
        "检查建议",
        "来源",
        "搜索范围",
        "报表起始",
        "报表结束",
        "展示",
        "点击",
        "前期展示",
        "前期点击",
        "人工引用次数",
        "人工样本数",
      ],
      ...results.map((p) => [
        p.kind,
        p.title,
        p.url,
        p.availability,
        p.checks.join(" "),
        report?.source ?? "",
        report ? scopeText(report.scope) : "",
        report?.start ?? "",
        report?.end ?? "",
        p.metrics?.impressions ?? "",
        p.metrics?.clicks ?? "",
        p.baseline?.impressions ?? "",
        p.baseline?.clicks ?? "",
        p.observed ? p.cited : "",
        p.observed || "",
      ]),
    ]);
  }
  return (
    <div className="library">
      <div className="libbar">
        <span role="status">
          {busy === "read"
            ? "读取中…"
            : desk?.at
              ? "上次同步　" + new Date(desk.at).toLocaleString("zh-CN")
              : "尚未同步 Shopify 目录"}
        </span>
        <div className="actions">
          <button
            className="control"
            disabled={!results.length}
            onClick={exportRows}
          >
            <Download size={15} />
            导出筛选结果
          </button>
          <button
            className="primary"
            disabled={!!busy}
            onClick={() => (connected ? run("sync") : connect())}
          >
            <RefreshCw size={15} />
            {!connected
              ? "前往店铺管理"
              : busy === "sync"
                ? "正在同步…"
                : "同步 Shopify"}
          </button>
        </div>
      </div>
      {error && !selected && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice good" role="status">
          {notice}
        </p>
      )}
      {!connected && (
        <p className="notice">店铺尚未连接。已保存的数据仅代表历史快照。</p>
      )}
      <div className="libcounts">
        {categories.map(([label, Icon]) => (
          <button
            key={label}
            className="card"
            aria-pressed={label === kind}
            onClick={() => {
              choose(label);
              go(0);
              if (filter === "已移出目录") limit("当前目录");
            }}
          >
            <span>
              <Icon size={17} />
              {label}
            </span>
            <strong>
              {desk?.at
                ? fmt(
                    label === "全部页面"
                      ? active.length
                      : active.filter((p) => p.kind === label).length,
                  )
                : "—"}
            </strong>
          </button>
        ))}
      </div>
      <details className="card libreport">
        <summary>
          <ChartNoAxesCombined size={18} /> Google Search Console{" "}
          <span>
            {report
              ? scopeText(report.scope) +
                " · " +
                report.start +
                " 至 " +
                report.end +
                " · 匹配 " +
                matching.length +
                " 页 / " +
                report.rows.length +
                " 行"
              : desk?.google.site
                ? "同步网页报表"
                : "同步或导入网页报表"}
          </span>
          <ChevronRight size={17} />
        </summary>
        <div>
          <p>
            按完整网址匹配。整体搜索已包含生成式 AI
            搜索，两个范围请分开查看。展示和点击无法证明某条回答引用了本页。
          </p>
          {desk && (
            <SearchImport
              key={
                report?.start +
                "-" +
                report?.end +
                "-" +
                report?.scope +
                desk.google.site
              }
              connected={connected}
              desk={desk}
              run={run}
              disabled={!!busy}
            />
          )}
        </div>
      </details>
      <section className="card liblist">
        <div className="libbar">
          <h2 id="libtitle">
            页面清单 <small>{fmt(results.length)}</small>
          </h2>
          <div className="actions">
            <label className="control libsearch">
              <Search size={16} />
              <input
                type="search"
                placeholder="搜索标题或网址"
                aria-label="搜索标题或网址"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  go(0);
                }}
              />
            </label>
            <select
              className="control"
              value={filter}
              aria-label="筛选页面"
              onChange={(e) => {
                limit(e.target.value);
                go(0);
              }}
            >
              {[
                "当前目录",
                "有检查项",
                "无店铺网址",
                "有搜索数据",
                "有展示无点击",
                "有引用记录",
                "已移出目录",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <select
              className="control"
              value={order}
              aria-label="排序"
              onChange={(e) => {
                sort(e.target.value);
                go(0);
              }}
            >
              {["优先检查", "最近更新", "展示次数", "点击次数"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
        </div>
        {results.length ? (
          <div
            className="scroll"
            tabIndex={0}
            role="region"
            aria-labelledby="libtitle"
          >
            <table>
              <thead>
                <tr>
                  {[
                    "页面 / 网址",
                    "类型",
                    "SEO 检查",
                    "展示",
                    "点击",
                    "人工引用 / 核验",
                    "详情",
                  ].map((s) => (
                    <th key={s} scope="col">
                      {s}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {results.slice(index * 10, index * 10 + 10).map((p) => (
                  <tr key={p.gid}>
                    <th scope="row">
                      <button
                        className="libtitle"
                        onClick={() => {
                          fail("");
                          pick(p.gid);
                        }}
                        title={p.title}
                      >
                        <b>{p.title}</b>
                        <small>
                          {p.url ? new URL(p.url).pathname : p.availability}
                        </small>
                      </button>
                    </th>
                    <td>{p.kind}</td>
                    <td>
                      <span className={p.checks.length ? "badge" : "tag"}>
                        {p.checks.length ? p.checks.length + " 项待查" : "通过"}
                      </span>
                    </td>
                    <td>{fmt(p.metrics?.impressions)}</td>
                    <td>{fmt(p.metrics?.clicks)}</td>
                    <td>{p.observed ? p.cited + " / " + p.observed : "—"}</td>
                    <td>
                      <button
                        className="icon"
                        aria-label={"诊断 " + p.title}
                        onClick={() => {
                          fail("");
                          pick(p.gid);
                        }}
                      >
                        <ChevronRight size={17} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <ScanSearch size={30} />
            <h3>
              {!desk?.at
                ? "同步后可查看页面诊断"
                : !active.length && filter !== "已移出目录"
                  ? "店铺目录为空"
                  : "没有匹配的页面"}
            </h3>
            <p>
              {!desk?.at
                ? "同步只读取商品、系列和博客文章，不会改动店铺。"
                : "可调整搜索与筛选条件。"}
            </p>
          </div>
        )}
        <div className="libbar libfoot">
          <span>— 表示无匹配数据或尚未核验。系列及文章网址按路径推算。</span>
          <div className="actions">
            <button
              className="control"
              disabled={!index}
              onClick={() => go(index - 1)}
            >
              上一页
            </button>
            {index + 1} / {last + 1}
            <button
              className="control"
              disabled={index === last}
              onClick={() => go(index + 1)}
            >
              下一页
            </button>
          </div>
        </div>
      </section>
      <dialog
        ref={dialog}
        aria-labelledby="review-title"
        onClose={() => {
          pick("");
          fail("");
        }}
      >
        {review && (
          <div className="modal">
            <header>
              <h2 id="review-title">页面诊断 · {review.kind}</h2>
              <button
                className="icon"
                aria-label="关闭"
                onClick={() => dialog.current?.close()}
              >
                <X size={18} />
              </button>
            </header>
            <h3>{review.title}</h3>
            <p>
              {review.availability} · Shopify 更新于{" "}
              {review.sourceUpdatedAt.slice(0, 10)}
            </p>
            {review.url && (
              <a
                className="link"
                target="_blank"
                rel="noreferrer"
                href={review.url}
              >
                {review.url}
                <ArrowUpRight size={15} />
              </a>
            )}
            {review.aliases.map((url) => (
              <p key={url}>曾用网址　{url}</p>
            ))}
            <div className="stats">
              <span>
                展示<strong>{fmt(review.metrics?.impressions)}</strong>
              </span>
              <span>
                点击<strong>{fmt(review.metrics?.clicks)}</strong>
              </span>
              <span>
                人工引用 / 核验
                <strong>
                  {review.observed
                    ? review.cited + " / " + review.observed
                    : "—"}
                </strong>
              </span>
            </div>
            {report && (
              <p>
                {report.source} · {scopeText(report.scope)} · {report.start} 至{" "}
                {report.end}
                {!review.metrics && " · 未匹配当前网址"}
              </p>
            )}
            {report && review.url && review.active && (
              <Comparison report={report} review={review} />
            )}
            <section className="libseo">
              <h3>搜索信息与正文</h3>
              <b>{review.metaTitle || review.title}</b>
              <p>
                {review.metaDescription ||
                  "未设置独立描述，主题可能自动生成摘要。"}
              </p>
              <p>
                正文约 {review.textLength} 字符 ·{" "}
                {review.imageAlt === null
                  ? "未检测到主图"
                  : "主图替代文字　" + (review.imageAlt || "空")}
              </p>
              {review.excerpt && (
                <details>
                  <summary>查看正文摘录</summary>
                  <p>{review.excerpt}</p>
                </details>
              )}
            </section>
            <h3>建议检查 · {review.checks.length}</h3>
            <ul>
              {review.checks.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <p>
              依据 Shopify 字段检查，长度为编辑建议，尚未验证前台 HTML 或 Google
              收录状态。
            </p>
            <button
              className="primary"
              onClick={() => {
                dialog.current?.close();
                onTask({
                  ...createDraft(),
                  title: ("优化 " + review.title).slice(0, 200),
                  url: review.url,
                  body: checklist(review, desk?.report ?? null),
                });
              }}
            >
              <SquarePen size={15} />
              创建优化任务
            </button>
            {review.active && review.url && (
              <section className="libproof">
                <h3>监测问题中的引用</h3>
                <p>以下记录按回答中的来源网址匹配，独立于下方人工核验。</p>
                {desk?.citations[canonical(review.url)]?.map((c, i) => (
                  <p key={i}>
                    <b>{c.channel}</b> · {c.source === "api" ? "自动" : "录入"}{" "}
                    · {new Date(c.date).toLocaleDateString("zh-CN")}　
                    {c.question}
                  </p>
                )) ?? <p>尚未匹配到引用。</p>}
                <button
                  className="link"
                  onClick={() => {
                    dialog.current?.close();
                    monitor(review.url);
                  }}
                >
                  为此页新建监测问题 <ArrowUpRight size={15} />
                </button>
              </section>
            )}
            <Evidence
              key={review.gid}
              review={review}
              run={run}
              disabled={!!busy}
            />
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}

function Comparison({
  report,
  review,
}: {
  report: NonNullable<Desk["report"]>;
  review: Review;
}) {
  const period = previousPeriod(report);
  const current = review.metrics,
    previous = review.baseline;
  const delta = (n: number) => (n > 0 ? "+" : "") + fmt(n);
  return (
    <div className="libcomparison">
      <b>与前期对比</b>　{period.start} 至 {period.end}
      {current && previous ? (
        <p>
          展示 {delta(current.impressions - previous.impressions)} 次　·　点击{" "}
          {delta(current.clicks - previous.clicks)} 次
        </p>
      ) : (
        <p>需两期均有该网址的数据。请使用相同来源和搜索范围的连续等长报表。</p>
      )}
      {current && current.impressions > 0 && (
        <p>
          本期点击率 {((current.clicks / current.impressions) * 100).toFixed(2)}
          %
          {current.clicks === 0 ? "　建议核对标题和摘要是否回应搜索需求。" : ""}
        </p>
      )}
    </div>
  );
}
function SearchImport({
  connected,
  desk,
  run,
  disabled,
}: {
  desk: Desk;
  connected: boolean;
  run: Run;
  disabled: boolean;
}) {
  const [error, fail] = useState("");
  const [api, setApi] = useState(!!desk.google.site && desk.google.configured);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      data = new FormData(form),
      file = data.get("file");
    fail("");
    if (api) {
      await run("googleSync", {
        start: data.get("start"),
        end: data.get("end"),
        scope: data.get("scope"),
      });
      return;
    }
    if (!(file instanceof File) || !file.size || file.size > 5242880)
      return fail("请选择 5 MB 以内的非空 CSV。");
    try {
      if (
        await run("import", {
          start: data.get("start"),
          end: data.get("end"),
          scope: data.get("scope"),
          csv: await file.text(),
        })
      )
        form.reset();
    } catch {
      fail("文件读取失败。");
    }
  }
  return (
    <>
      <div className="actions gsc-auth">
        {desk.google.site && <span>已连接　{desk.google.site}</span>}
        <a className="link" href="#sources">
          管理数据源
        </a>
        {!connected && <p>请先在店铺管理中连接 Shopify。</p>}
      </div>
      {desk.report && (
        <div className="actions">
          <select
            className="control"
            aria-label="报表周期"
            disabled={disabled}
            value={desk.periods.findIndex(
              (r) =>
                r.start === desk.report?.start &&
                r.end === desk.report?.end &&
                r.scope === desk.report?.scope,
            )}
            onChange={(e) => run("read", desk.periods[Number(e.target.value)])}
          >
            {desk.periods.map((r, i) => (
              <option key={i} value={i}>
                {r.start} 至 {r.end} · {scopeText(r.scope)} · {r.source}
              </option>
            ))}
          </select>
          <button
            className="link error"
            disabled={disabled}
            onClick={() =>
              confirm("确定删除这期搜索报表？") && run("removeReport")
            }
          >
            删除该期
          </button>
        </div>
      )}
      <form className="actions" onSubmit={submit}>
        {desk.google.site && desk.google.configured && (
          <label>
            数据来源
            <select
              className="field"
              value={api ? "api" : "csv"}
              onChange={(e) => setApi(e.target.value === "api")}
            >
              <option value="api">Google API</option>
              <option value="csv">CSV</option>
            </select>
          </label>
        )}
        <label>
          搜索范围
          <select className="field" name="scope">
            <option value="overall">整体搜索</option>
            <option value="generativeAi">生成式 AI 搜索</option>
          </select>
        </label>
        <label>
          起始日期
          <input
            type="date"
            required
            name="start"
            className="field"
            max={today()}
          />
        </label>
        <label>
          结束日期
          <input
            type="date"
            required
            name="end"
            className="field"
            max={today()}
          />
        </label>
        {!api && (
          <label>
            网页 CSV
            <input
              className="field"
              type="file"
              required
              name="file"
              accept=".csv,text/csv"
            />
          </label>
        )}
        <button className="control" disabled={disabled}>
          {api ? "同步 Google 报表" : "保存报表"}
        </button>
      </form>
      <p>
        {api
          ? "Google API 返回最终数据中的主要网址，可能缺少部分网页。"
          : "请选择 5 MB 以内的 Pages.csv，日期和搜索范围须与导出的报表一致。"}
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  );
}

function Evidence({
  review: p,
  run,
  disabled,
}: {
  review: Review;
  run: Run;
  disabled: boolean;
}) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      data = Object.fromEntries(new FormData(form));
    if (
      await run("record", {
        ...data,
        cited: data.cited === "yes",
        url: p.url,
        gid: p.gid,
      })
    )
      form.reset();
  }
  return (
    <section className="libproof">
      <h3>AI 引用核验 · 手动记录</h3>
      <p>
        仅当回答的来源链接指向当前完整网址时，才记为引用。每条记录代表一次人工检查，统计覆盖全部日期。
      </p>
      {!p.url || !p.active ? (
        <p>当前无可核验网址。</p>
      ) : (
        <details>
          <summary>添加核验记录</summary>
          <form onSubmit={submit}>
            <div className="actions">
              <label>
                平台
                <select className="field" name="engine">
                  {engines.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                核验日期
                <input
                  className="field"
                  type="date"
                  name="day"
                  required
                  max={today()}
                  defaultValue={today()}
                />
              </label>
              <label>
                结果
                <select className="field" name="cited" defaultValue="" required>
                  <option value="" disabled>
                    请选择
                  </option>
                  <option value="yes">引用本页</option>
                  <option value="no">未引用本页</option>
                </select>
              </label>
            </div>
            <label>
              用户提问
              <input
                className="field"
                required
                maxLength={500}
                name="question"
              />
            </label>
            <label>
              回答摘录或分享链接
              <textarea
                className="field"
                name="proof"
                required
                maxLength={2000}
                rows={2}
              />
            </label>
            <button className="control" disabled={disabled}>
              保存核验
            </button>
          </form>
        </details>
      )}
      {p.history.map((s) => (
        <div className="librecord" key={s.id}>
          <strong>
            {s.engine} · {s.day} · {s.cited ? "已引用" : "未引用"}
          </strong>
          {s.url !== p.url && <p>旧网址，不计入当前统计　{s.url}</p>}
          <p>{s.question}</p>
          <p>{s.proof}</p>
          <button
            className="link error"
            disabled={disabled}
            onClick={() =>
              confirm("确定删除这条核验记录？") &&
              run("removeSample", { sampleId: s.id })
            }
          >
            删除记录
          </button>
        </div>
      ))}
    </section>
  );
}
