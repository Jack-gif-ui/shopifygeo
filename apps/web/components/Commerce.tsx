"use client";
import { demosEnabled } from "@/lib/demos";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useConfirm } from "./Confirmation";
import { DateField } from "./DateField";
import { FieldSelect, type Option } from "./FieldSelect";
import { Fragment, useEffect, useState, useMemo } from "react";
import { Download, ArrowRight, RefreshCw } from "lucide-react";
import {
  analyse,
  initial,
  range,
  ratios,
  signals,
  type PageRow,
  type Signal,
  type Dates,
} from "@/lib/commerce";
import { demoCommerce, endDemo } from "@/lib/commerce-demo";
import { recent, shift } from "@/lib/traffic";
import type { readCommerce } from "@/lib/server/commerce";
import { download } from "@/lib/csv";
import { createDraft, type Task } from "./Plan";
type Result = NonNullable<Awaited<ReturnType<typeof readCommerce>>>;
type Props = { id?: string; onTask?: (task: Task) => void };
const n = (v: number | null | undefined) =>
  v == null ? "—" : v.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
const percent = (v: number | null | undefined) =>
  v == null ? "—" : (100 * v).toFixed(2) + "%";
async function api(id: string, b: object) {
  const res = await fetch("/api/traffic", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, ...b }),
  });
  const value = await res.json();
  if (!res.ok) throw new Error(value.error || "请重新登录后再试。");
  return value;
}
async function load(
  id: string | undefined,
  dates: Dates,
): Promise<Result | null> {
  return id
    ? (await api(id, { action: "commerce", ...dates })).data
    : demoCommerce(dates);
}
export default function Commerce({ id, onTask }: Props) {
  const ask = useConfirm();
  const max = id ? recent().end : endDemo;
  const [data, set] = useState<Result | null>(),
    [error, fail] = useState(""),
    [progress, status] = useState(""),
    [busy, wait] = useState(true);
  useEffect(() => {
    let live = true;
    load(id, { end: max, days: 14 })
      .then((r) => {
        if (live) set(r);
      })
      .catch(() => {
        if (live) fail("无法读取报表，请刷新重试。");
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, [id, max]);
  async function update(dates: Dates, sync = false) {
    const d = range(dates);
    if (!id && d.from < shift(endDemo, -89)) {
      fail("演示覆盖 90 天。请推迟截止日或缩短周期。");
      return;
    }
    if (
      sync &&
      !(await ask(
        "确认只读同步 " +
          data?.property +
          " 的 GA4 日报？将查询 " +
          d.from +
          " 至 " +
          d.end +
          "，并更新这两期的本地记录。",
      ))
    )
      return;
    wait(true);
    fail("");
    status("");
    let completed = 0;
    try {
      if (sync && id && data) {
        for (const [start, end] of [
          [d.start, d.end],
          [d.from, d.until],
        ]) {
          status("正在同步" + (completed ? "上期" : "本期") + " GA4 日报…");
          await api(id, {
            action: "commerceSync",
            start,
            end,
            confirm: true,
            origin: data.origin,
            property: data.property,
          });
          completed++;
        }
      }
    } catch (e) {
      fail(
        (completed ? "本期已保存。" : "") +
          (e instanceof Error ? e.message : "同步中断，请重试。"),
      );
    }
    try {
      set(await load(id, dates));
      status(completed === 2 ? "两期日报已更新。" : "");
    } catch {
      status("");
      fail("读取失败，仍显示上次的报表。请刷新重试。");
    } finally {
      wait(false);
    }
  }
  const dates = data?.board.dates;
  return (
    <div className="rs commerce">
      <div className="rs-hero">
        <div>
          <span>{id ? "GOOGLE ANALYTICS 4" : "HEYICE · 模拟数据"}</span>
          <h1>电商转化与内容价值</h1>
          <p>查看访客从哪一页进入店铺，哪些会话带来了购买。</p>
        </div>
        {demosEnabled && (
          <a href={id ? "/heyice/commerce" : "/#commerce"}>
            {id ? "查看 HeyIce 案例" : "进入工作台"} <ArrowRight size={16} />
          </a>
        )}
      </div>
      <div role="status" className="rs-msg">
        {progress || (busy ? "正在读取报表…" : "")}
      </div>
      {error && (
        <p role="alert" className="rs-msg">
          {error}
        </p>
      )}
      {data === null && (
        <section>
          <h2>尚未绑定 GA4 媒体资源</h2>
          <p>
            在店铺管理连接 Google 并选择这家店铺的 GA4
            资源。购买相关数据还需要店铺已配置电商事件。
          </p>
          <a href="#sources" className="rs-link">
            管理数据源 →
          </a>
        </section>
      )}
      {data && dates && (
        <>
          <section>
            <form
              key={dates.end + dates.days}
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                update({
                  days: Number(form.get("days")),
                  end: String(form.get("end")),
                });
              }}
            >
              <fieldset disabled={busy}>
                <legend>{data.label || data.property}</legend>
                <div className="rs-flex rs-tools">
                  <label>
                    截止日
                    <DateField
                      label="截止日"
                      name="end"
                      min={id ? "2000-03-01" : shift(endDemo, -76)}
                      max={max}
                      defaultValue={dates.end}
                    />
                  </label>
                  <label>
                    对比周期
                    <FieldSelect
                      name="days"
                      defaultValue={dates.days}
                      label="对比周期"
                      className="data-[size=default]:h-10"
                      options={[7, 14, 28].map((d) => [d, d + " 天"])}
                    />
                  </label>
                  <Button className="primary">查看报表</Button>
                  {id && (
                    <button
                      type="button"
                      className="rs-btn"
                      disabled={!data.ready}
                      onClick={() => update(dates, true)}
                    >
                      <RefreshCw size={15} />
                      同步当前两期
                    </button>
                  )}
                </div>
              </fieldset>
            </form>
            {id && !data.ready && (
              <p>服务器 Google 授权配置不完整，仅可查看本地日报。</p>
            )}
            <p>
              本期 {range(dates).start} 至 {dates.end} · 已取{" "}
              {data.board.coverage.current}/{dates.days} 天　上期{" "}
              {range(dates).from} 至 {range(dates).until} · 已取{" "}
              {data.board.coverage.previous}/{dates.days} 天　
              {data.board.zone || "时区缺失或不一致"}
            </p>
            {!data.board.comparable && (
              <p>
                两期日报不齐、时区缺失或不一致、存在抽样或阈值限制时，暂停计算环比。
                {data.board.coverage.limited > 0 &&
                  "其中 " + data.board.coverage.limited + " 天受限。"}
              </p>
            )}
          </section>
          {data.board.coverage.current ? (
            <Report key={dates.end + dates.days} data={data} onTask={onTask} />
          ) : (
            <section>
              <h2>本期还没有 GA4 日报</h2>
              <p>
                选择有数据的日期，或点击「同步当前两期」读取所示范围。同步只查询
                GA4。
              </p>
            </section>
          )}
        </>
      )}
    </div>
  );
}

const sortNames = {
  revenue: "购买收入",
  sessions: "会话",
  rate: "购买会话率",
  purchases: "购买次数",
  perSession: "每次会话收入",
} as const;
type Sort = keyof typeof sortNames;
const hints = {
  traffic: "检查文章与商品之间的内链和购买入口。",
  checkout: "核查购买事件、运费和支付流程。",
  sales: "检查带来购买的来源及落地内容。",
  decline: "对照两期会话、购买会话率和收入，排查需求或页面变化。",
};
function Report({
  data: { board },
  onTask,
}: {
  data: Result;
  onTask?: Props["onTask"];
}) {
  const [filter, set] = useState(initial),
    [sort, order] = useState<Sort>("revenue"),
    [page, go] = useState(0),
    [selected, open] = useState<string | null>(null);
  function apply(patch: Partial<typeof initial>) {
    set({ ...filter, ...patch });
    go(0);
    open(null);
  }
  const { now, prior, rows } = useMemo(
    () => analyse(board, filter),
    [board, filter],
  );
  const ranks = useMemo(() => {
    function metric(r: PageRow) {
      if (!r.now) return -Infinity;
      return (
        (sort === "rate" || sort === "perSession"
          ? ratios(r.now)[sort]
          : r.now[sort]) ?? -Infinity
      );
    }
    return [...rows].sort(
      (a, b) =>
        metric(b) - metric(a) ||
        (b.now?.sessions ?? 0) - (a.now?.sessions ?? 0) ||
        a.url.localeCompare(b.url),
    );
  }, [rows, sort]);
  const pageSize = 20,
    index = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
  const money = (v?: number | null) =>
    v == null || !board.currency ? "—" : board.currency + " " + n(v);
  const change = (v?: number | null, p?: number | null) =>
    v == null || p == null
      ? "—"
      : p === 0
        ? v === 0
          ? "持平"
          : "—"
        : (v > p ? "+" : "") + percent((v - p) / Math.abs(p));
  const { start, end, from, until } = range(board.dates);
  const group =
    filter.group === "AI" ? "所有 AI 来源" : filter.group || "全部来源";
  const amount = now ? ratios(now) : null;
  function create(r: PageRow) {
    if (!r.now || !onTask) return;
    onTask({
      ...createDraft(),
      url: r.url,
      title: ("转化优化 · " + (r.title || r.url)).slice(0, 200),
      body: [
        start + " 至 " + end + " · " + group,
        "GA4 落地页会话 " +
          n(r.now.sessions) +
          " · 购买 " +
          n(r.now.purchases) +
          " · 收入 " +
          money(r.now.revenue),
        "加购 " +
          n(r.now.carts) +
          " · 开始结账 " +
          n(r.now.checkouts) +
          " · 购买会话率 " +
          percent(ratios(r.now).rate),
        ...r.flags.map((k) => hints[k]),
      ].join("\n"),
    });
  }
  function exportCsv() {
    download((onTask ? "ga4-" : "heyice-demo-") + "commerce-" + end, [
      [
        "开始",
        "结束",
        "上期开始",
        "上期结束",
        "本期已取天数",
        "上期已取天数",
        "受限天数",
        "时区",
        "渠道",
        "类型",
        "标题",
        "落地页",
        "会话",
        "互动会话",
        "加购",
        "开始结账",
        "购买",
        "购买会话率",
        "币种",
        "购买收入",
        "每次会话收入",
        "上期会话",
        "上期购买",
        "上期收入",
        "信号",
      ],
      ...ranks.map((r) => {
        const v = r.now!,
          a = ratios(v);
        return [
          start,
          end,
          from,
          until,
          board.coverage.current,
          board.coverage.previous,
          board.coverage.limited,
          board.zone ?? "",
          group,
          r.kind,
          r.title,
          r.url,
          v.sessions,
          v.engaged,
          v.carts ?? "",
          v.checkouts ?? "",
          v.purchases,
          a.rate ?? "",
          board.currency ?? "",
          v.revenue ?? "",
          a.perSession ?? "",
          r.prior?.sessions ?? "",
          r.prior?.purchases ?? "",
          r.prior?.revenue ?? "",
          r.flags.map((k) => signals[k]).join("、"),
        ];
      }),
    ]);
  }
  return (
    <>
      <section>
        <fieldset>
          <legend>筛选落地页</legend>
          <div className="rs-flex rs-tools">
            <label>
              页面类型
              <FieldSelect
                value={filter.kind}
                onValueChange={(next) => apply({ kind: next })}
                label="页面类型"
                className="data-[size=default]:h-10"
                options={[
                  ["", "所有页面"],
                  ...[...new Set(board.rows.map((r) => r.kind))]
                    .sort()
                    .map((k): Option => [k, k]),
                ]}
              />
            </label>
            <label>
              渠道
              <FieldSelect
                value={filter.group}
                onValueChange={(next) => apply({ group: next })}
                label="渠道"
                className="data-[size=default]:h-10"
                options={[
                  ["", "全部来源"],
                  ["AI", "所有 AI 来源"],
                  ...[...new Set(board.rows.map((r) => r.group))]
                    .sort()
                    .map((k): Option => [k, k]),
                ]}
              />
            </label>
            <label>
              转化信号
              <FieldSelect
                value={filter.signal}
                onValueChange={(next) => apply({ signal: next as Signal | "" })}
                label="转化信号"
                className="data-[size=default]:h-10"
                options={[
                  ["", "全部信号"],
                  ...(Object.keys(signals) as Signal[]).map((k): Option => [
                    k,
                    signals[k],
                    k === "decline" && !board.comparableMoney,
                  ]),
                ]}
              />
            </label>
            <Input
              className="w-auto max-w-full"
              type="search"
              aria-label="搜索落地页"
              placeholder="标题或 URL"
              value={filter.query}
              onChange={(e) => apply({ query: e.target.value })}
            />
            <button className="rs-link" onClick={() => apply(initial)}>
              重置筛选
            </button>
          </div>
        </fieldset>
        {filter.signal && <p className="rs-insight">{hints[filter.signal]}</p>}
      </section>
      <div className="rs-stats">
        <div>
          <span>购买收入</span>
          <strong>{money(now?.revenue)}</strong>
          <small>较上期 {change(now?.revenue, prior?.revenue)}</small>
        </div>
        <div>
          <span>购买会话率</span>
          <strong>{percent(amount?.rate)}</strong>
          <small>上期 {percent(prior ? ratios(prior).rate : null)}</small>
        </div>
        <div>
          <span>每次会话收入</span>
          <strong>{money(amount?.perSession)}</strong>
          <small>上期 {money(prior ? ratios(prior).perSession : null)}</small>
        </div>
      </div>
      <section>
        <div className="rs-flex">
          <h2>会话与电商事件</h2>
          <small>
            {filter.kind || "所有页面"} · {group}
          </small>
        </div>
        <div className="co-events">
          {(
            [
              ["会话", now?.sessions, prior?.sessions],
              ["加购次数", now?.carts, prior?.carts],
              ["开始结账次数", now?.checkouts, prior?.checkouts],
              ["购买次数", now?.purchases, prior?.purchases],
            ] as const
          ).map(([k, v, p]) => (
            <div key={k}>
              <span>{k}</span>
              <strong>{n(v)}</strong>
              <small>较上期 {change(v, p)}</small>
            </div>
          ))}
        </div>
        <p>
          同一会话可能多次触发事件。购买会话率按会话数加权，表示发生过购买的会话占比。收入归到会话入口，无法证明某篇文章单独促成购买。
        </p>
        {now &&
          (!board.currency || (!board.comparableMoney && board.comparable)) && (
            <p>币种缺失、混合或两期不一致时，隐藏受影响的金额或环比。</p>
          )}
        {now &&
          (now.carts == null ||
            now.checkouts == null ||
            now.buySessions == null) && (
            <p>
              部分日报缺少扩展指标。可重新同步两期，若资源不支持相关指标则保留「—」。
            </p>
          )}
      </section>
      <section>
        <div className="rs-flex">
          <h2>
            落地页表现 <small>{rows.length} 页</small>
          </h2>
          <label>
            排序　
            <FieldSelect
              value={sort}
              onValueChange={(next) => {
                order(next as Sort);
                go(0);
                open(null);
              }}
              label="排序"
              className="data-[size=default]:h-10"
              options={(Object.keys(sortNames) as Sort[]).map((k) => [
                k,
                sortNames[k] + " ↓",
              ])}
            />
          </label>
          <button
            className="rs-btn"
            disabled={!rows.length}
            onClick={exportCsv}
          >
            <Download size={15} />
            导出 CSV
          </button>
        </div>
        {!rows.length ? (
          <p className="gsc-empty">
            {board.rows.some((r) => r.current)
              ? "没有符合筛选条件的落地页。"
              : "已读取的本期日报没有落地页记录。"}
          </p>
        ) : (
          <div
            className="rs-grid"
            tabIndex={0}
            role="region"
            aria-label="落地页转化明细"
          >
            <table>
              <thead>
                <tr>
                  {[
                    "落地页与来源",
                    "会话",
                    "加购",
                    "开始结账",
                    "购买",
                    "购买会话率",
                    "收入" + (board.currency ? " · " + board.currency : ""),
                    "收入环比",
                    "每次会话收入",
                    ...(onTask ? ["操作"] : []),
                  ].map((k) => (
                    <th scope="col" key={k}>
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ranks
                  .slice(index * pageSize, (index + 1) * pageSize)
                  .map((r) => {
                    const v = r.now!,
                      m = ratios(v);
                    return (
                      <Fragment key={r.url}>
                        <tr>
                          <th scope="row">
                            <button
                              className="rs-link"
                              aria-expanded={selected === r.url}
                              onClick={() =>
                                open(selected === r.url ? null : r.url)
                              }
                            >
                              {r.title || r.url || "落地页未知"}{" "}
                              {selected === r.url ? "−" : "＋"}
                            </button>
                            <small>
                              {[r.kind, ...r.flags.map((k) => signals[k])].join(
                                " · ",
                              )}
                            </small>
                            {r.url && r.title && (
                              <a href={r.url} target="_blank" rel="noreferrer">
                                <small>{r.url} ↗</small>
                              </a>
                            )}
                          </th>
                          <td>{n(v.sessions)}</td>
                          <td>{n(v.carts)}</td>
                          <td>{n(v.checkouts)}</td>
                          <td>{n(v.purchases)}</td>
                          <td>{percent(m.rate)}</td>
                          <td>{n(v.revenue)}</td>
                          <td>{change(v.revenue, r.prior?.revenue)}</td>
                          <td>{n(m.perSession)}</td>
                          {onTask && (
                            <td>
                              {r.url && (
                                <button
                                  className="rs-link"
                                  onClick={() => create(r)}
                                >
                                  创建任务
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                        {selected === r.url &&
                          r.sources
                            .filter((s) => s.current)
                            .map((s) => {
                              const x = s.current!,
                                a = ratios(x);
                              return (
                                <tr className="co-sub" key={s.group}>
                                  <th scope="row">{s.group}</th>
                                  <td>{n(x.sessions)}</td>
                                  <td>{n(x.carts)}</td>
                                  <td>{n(x.checkouts)}</td>
                                  <td>{n(x.purchases)}</td>
                                  <td>{percent(a.rate)}</td>
                                  <td>{n(x.revenue)}</td>
                                  <td>
                                    {change(x.revenue, s.previous?.revenue)}
                                  </td>
                                  <td>{n(a.perSession)}</td>
                                  {onTask && <td />}
                                </tr>
                              );
                            })}
                      </Fragment>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > pageSize && (
          <div className="rs-flex">
            <button
              className="rs-btn"
              disabled={!index}
              onClick={() => go(index - 1)}
            >
              上一页
            </button>
            {index + 1} / {Math.ceil(rows.length / pageSize)}
            <button
              className="rs-btn"
              disabled={(index + 1) * pageSize >= rows.length}
              onClick={() => go(index + 1)}
            >
              下一页
            </button>
          </div>
        )}
        <details>
          <summary>数据范围与信号说明</summary>
          <p>
            仅列出本期有记录的落地页。汇总卡片按各自周期统计，选择信号后仅比较命中该信号的页面。缺少记录或上期基数为零时，变化可能无法计算。
          </p>
          <p>
            有流量未购买指至少 100
            次会话、购买次数为零。有结账未购买只描述页面汇总，无法识别单个用户是否放弃结账。收入下降需两期同币种且上期收入为正。
          </p>
          <p>
            AI 来源根据已识别的会话来源汇总，不包含 Google
            自然搜索。页面类型优先使用 Shopify
            目录，未匹配时按路径判断。购买收入使用 GA4 口径，可能包含退款调整。
          </p>
        </details>
      </section>
    </>
  );
}
