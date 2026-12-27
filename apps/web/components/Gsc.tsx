"use client";
import { demosEnabled } from "@/lib/demos";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useConfirm } from "./Confirmation";
import { DateField } from "./DateField";
import { Checkbox } from "./ui/checkbox";
import { useEffect, useRef, useState } from "react";
import { Download, ArrowRight } from "lucide-react";
import { FieldSelect } from "./FieldSelect";
import { demoEnd, demoReport } from "@/lib/gsc-demo";
import {
  groupNames,
  groups,
  windows,
  signals,
  type Filter,
  type Board,
  type Group,
  type Signal,
  type Row,
} from "@/lib/gsc";
import { shift } from "@/lib/traffic";
import { download } from "@/lib/csv";
import { createDraft, type Task } from "./Plan";
type Props = { id?: string; onTask?: (t: Task) => void };
type Result = {
  site: string;
  max: string;
  min: string;
  filter: Filter;
  board: Board;
  ready: boolean;
};
const number = (value?: number) =>
  value == null ? "—" : value.toLocaleString("zh-CN");
const percent = (ratio: number) => (ratio * 100).toFixed(2) + "%";
const change = (n: number, precision = 0) =>
  (n > 0 ? "+" : "") + n.toFixed(precision);
const devices: Record<string, string> = {
  MOBILE: "手机",
  DESKTOP: "电脑",
  TABLET: "平板",
};
const countries: Record<string, string> = {
  USA: "美国",
  GBR: "英国",
  AUS: "澳大利亚",
  CAN: "加拿大",
  CHN: "中国",
  DEU: "德国",
  FRA: "法国",
  IND: "印度",
  JPN: "日本",
};
const advice = {
  low: "复核主词的搜索意图，检查标题和摘要。",
  near: "补充选购依据和内链，再观察排名。",
  overlap: "同一市场和设备下出现多个页面，核对各页意图后再决定是否合并。",
  decay: "对照曝光和排名，检查需求变化、页面改版及内容时效。",
};
async function request(id: string, params: object) {
  const res = await fetch("/api/gsc", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, ...params }),
  });
  const value = await res.json();
  if (!res.ok) throw new Error(value.error || "请求失败，请重新登录。");
  return value;
}
async function read(id?: string, filter?: Filter): Promise<Result> {
  if (id) return request(id, { action: "read", ...filter });
  const f = filter ?? { end: demoEnd, size: 14, device: "", country: "" };
  return {
    site: "heyice.example",
    min: shift(demoEnd, -89),
    max: demoEnd,
    filter: f,
    board: await demoReport(f),
    ready: false,
  };
}
export default function Gsc({ id, onTask }: Props) {
  const ask = useConfirm();
  const [data, set] = useState<Result>(),
    [busy, wait] = useState(true),
    [error, fail] = useState(""),
    [progress, note] = useState("");
  const [running, run] = useState(false),
    stop = useRef(false);
  useEffect(() => {
    let live = true;
    read(id)
      .then((v) => {
        if (live) set(v);
      })
      .catch(() => {
        if (live) fail("无法读取本店数据，请刷新重试。");
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
      stop.current = true;
    };
  }, [id]);
  async function refresh(filter: Filter) {
    if (data && windows(filter).from < data.min) {
      fail(
        "所选周期的上期早于 " +
          data.min +
          "，请缩短周期或推迟截止日。仍显示上次的结果。",
      );
      return;
    }
    wait(true);
    fail("");
    note("");
    try {
      set(await read(id, filter));
    } catch {
      fail("无法应用筛选，仍显示上次的结果。请检查日期和连接。");
    } finally {
      wait(false);
    }
  }
  async function fill(form: FormData) {
    if (!data || !id) return;
    const days = Number(form.get("days")),
      force = form.has("force"),
      skipAi = form.has("skipAi");
    const { end } = data.filter;
    if (
      !(await ask(
        "确认只读查询 " +
          data.site +
          "，从 " +
          shift(end, 1 - days) +
          " 到 " +
          end +
          "？将使用 Google API 配额。" +
          (force ? "会覆盖已保存的对应明细。" : ""),
      ))
    )
      return;
    stop.current = false;
    run(true);
    wait(true);
    fail("");
    note("");
    let done = 0,
      skipped = 0;
    try {
      for (; done < days && !stop.current; done++) {
        const day = shift(end, -done);
        note("正在检查 " + day + " · 已完成 " + done + " / " + days + " 天");
        const result = await request(id, {
          action: "sync",
          day,
          site: data.site,
          confirm: true,
          force,
          skipAi,
        });
        if (result.skipped) skipped++;
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : "同步中断，请重试。");
    }
    note(
      (done === days ? "回填完成" : "回填已暂停") +
        " · 完成 " +
        done +
        " / " +
        days +
        " 天，其中跳过 " +
        skipped +
        " 天。",
    );
    try {
      set(await read(id, data.filter));
    } catch {
      fail("无法重新加载，请刷新查看最新结果。");
    }
    run(false);
    wait(false);
  }
  const f = data?.filter,
    board = data?.board;
  return (
    <div className="rs gsc">
      <div className="rs-hero">
        <div>
          <span>{id ? "GOOGLE SEARCH CONSOLE" : "HEYICE · 模拟数据"}</span>
          <h1>GSC 深度分析</h1>
          <p>查看关键词带来的落地页，找出值得优先优化的内容。</p>
        </div>
        {demosEnabled && (
          <a href={id ? "/heyice/gsc" : "/#gsc"}>
            {id ? "查看 HeyIce 案例" : "进入工作台"} <ArrowRight size={15} />
          </a>
        )}
      </div>
      {error && (
        <div role="alert" className="rs-msg">
          {error}
        </div>
      )}
      <div role="status" className="rs-msg">
        {progress || (busy ? "正在读取报表…" : "")}
      </div>
      {data && !data.site && (
        <section>
          <h2>尚未绑定本店的 GSC 站点</h2>
          <p>
            在店铺管理连接 Google，并选择与店铺主域名匹配的 Search Console
            资源。连接后，在这里按需回填历史明细。
          </p>
          <a className="rs-link" href="#sources">
            前往管理连接 →
          </a>
        </section>
      )}
      {data && board && f && (
        <>
          <section>
            <form
              key={JSON.stringify(f)}
              onSubmit={(e) => {
                e.preventDefault();
                const values = new FormData(e.currentTarget);
                refresh({
                  end: String(values.get("end")),
                  size: Number(values.get("size")),
                  country: String(values.get("country")),
                  device: String(values.get("device")),
                });
              }}
            >
              <fieldset disabled={busy}>
                <legend>{data.site}</legend>
                <div className="rs-flex rs-tools">
                  <label>
                    截止日
                    <DateField
                      label="截止日"
                      name="end"
                      min={shift(data.min, 13)}
                      max={data.max}
                      defaultValue={f.end}
                    />
                  </label>
                  <label>
                    对比周期
                    <FieldSelect
                      className="data-[size=default]:h-10"
                      label="对比周期"
                      name="size"
                      defaultValue={String(f.size)}
                      disabled={busy}
                      options={[7, 14, 28].map((n) => [String(n), n + " 天"])}
                    />
                  </label>
                  <label>
                    国家或地区
                    <FieldSelect
                      className="data-[size=default]:h-10"
                      label="国家或地区"
                      name="country"
                      defaultValue={f.country}
                      disabled={busy}
                      options={[
                        ["", "全部"],
                        ...[...new Set([...board.countries, f.country])]
                          .filter(Boolean)
                          .map((c): [string, string] => [
                            c,
                            (countries[c] || c) + " · " + c,
                          ]),
                      ]}
                    />
                  </label>
                  <label>
                    设备
                    <FieldSelect
                      className="data-[size=default]:h-10"
                      label="设备"
                      name="device"
                      defaultValue={f.device}
                      disabled={busy}
                      options={[
                        ["", "全部"],
                        ...[...new Set([...board.devices, f.device])]
                          .filter(Boolean)
                          .map((d): [string, string] => [d, devices[d] || d]),
                      ]}
                    />
                  </label>
                  <Button className="primary">应用筛选</Button>
                </div>
              </fieldset>
            </form>
            <p>
              本期 {windows(f).start} 至 {f.end}　上期 {windows(f).from} 至{" "}
              {windows(f).until}　·　{f.country || "全部国家"} /{" "}
              {devices[f.device] || f.device || "全部设备"}
            </p>
            {id && (
              <details open={!board.pages.current || undefined}>
                <summary>回填历史明细</summary>
                {data.ready ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      fill(new FormData(e.currentTarget));
                    }}
                  >
                    <fieldset disabled={busy}>
                      <legend>截至 {f.end}，包含所有国家和设备</legend>
                      <div className="rs-flex rs-tools">
                        <label>
                          回填范围
                          <FieldSelect
                            className="data-[size=default]:h-10"
                            key={f.size}
                            label="回填范围"
                            name="days"
                            defaultValue={String(f.size * 2)}
                            disabled={busy}
                            options={[1, 14, 28, 56, 90].map((n) => [
                              String(n),
                              n +
                                " 天" +
                                (n === f.size * 2 ? "（本期和上期）" : ""),
                              shift(f.end, 1 - n) < data.min,
                            ])}
                          />
                        </label>
                        <label>
                          <Checkbox name="skipAi" />
                          暂不查询 AI 搜索
                        </label>
                        <label>
                          <Checkbox name="force" />
                          重新获取已有日期
                        </label>
                        <Button className="primary">开始回填</Button>
                      </div>
                    </fieldset>
                    <p>
                      按天从近到远读取，默认只补缺失明细。离开页面后不再发起下一天的请求，重新选择相同范围可继续。此处单独回填，与流量归因的每日同步分开。
                    </p>
                  </form>
                ) : (
                  <p>
                    服务端 Google OAuth 配置不完整，请在店铺管理检查应用设置。
                  </p>
                )}
              </details>
            )}
            {running && (
              <button
                className="rs-btn"
                onClick={() => {
                  stop.current = true;
                  note("完成当天后暂停…");
                }}
              >
                暂停回填
              </button>
            )}
          </section>
          <Report key={JSON.stringify(f)} data={data} onTask={onTask} />
        </>
      )}
    </div>
  );
}

function Report({ data, onTask }: { data: Result; onTask?: Props["onTask"] }) {
  const { board, filter: f } = data;
  const [kind, view] = useState<Group>("pages"),
    [flag, choose] = useState<Signal | "">(""),
    [q, search] = useState(""),
    [url, drill] = useState(""),
    [exact, match] = useState(""),
    [requestedPage, go] = useState(0);
  const active = board[kind],
    isTerm = kind === "terms",
    ai = kind === "ai";
  const rows = active.detail.filter(
    (r) =>
      (!flag || r.flags.includes(flag)) &&
      (!url || r.url === url) &&
      (!exact || r.query === exact) &&
      [r.query, r.title, r.url].some((s) =>
        s.toLowerCase().includes(q.trim().toLowerCase()),
      ),
  );
  function switchTo(group: Group, tag: Signal | "" = "", address = "") {
    view(group);
    choose(tag);
    search("");
    go(0);
    drill(address);
    match("");
  }
  const signalList = Object.keys(signals) as Signal[];
  const size = 20,
    page = Math.min(
      requestedPage,
      Math.max(0, Math.ceil(rows.length / size) - 1),
    ),
    offset = page * size;
  const summary = board.pages.summary;
  const title = groupNames[kind];
  const period = windows(f);
  const context = [
    data.site,
    period.start + " 至 " + f.end,
    f.country || "全部国家",
    f.device || "全部设备",
  ].join(" · ");
  function exportRows() {
    download((onTask ? "gsc-" : "heyice-demo-") + kind + "-" + f.end, [
      [
        "站点",
        "口径",
        "开始",
        "截止",
        "上期开始",
        "上期截止",
        "国家",
        "设备",
        "当前已取天数",
        "上期已取天数",
        "触顶天数",
        "关键词",
        "页面",
        "标题",
        "曝光",
        "点击",
        "CTR",
        "平均排名",
        "上期曝光",
        "上期点击",
        "上期平均排名",
        "排名提升",
        "信号",
        "竞争样本",
      ],
      ...rows.map((r) => [
        data.site,
        title,
        period.start,
        f.end,
        period.from,
        period.until,
        f.country || "全部",
        f.device || "全部",
        active.current,
        active.previous,
        active.limited,
        r.query,
        r.url,
        r.title,
        r.impressions,
        r.clicks,
        percent(r.ctr),
        r.position ?? "",
        r.prior?.impressions ?? "",
        r.prior?.clicks ?? "",
        r.prior?.position ?? "",
        r.movement ?? "",
        r.flags.map((k) => signals[k]).join("、"),
        r.competition,
      ]),
    ]);
  }
  function task(row: Row) {
    onTask?.({
      ...createDraft(),
      title: ("搜索优化 · " + (row.query || row.title || row.url)).slice(
        0,
        200,
      ),
      url: row.url,
      body: [
        context,
        title +
          " · 曝光 " +
          row.impressions +
          " · 点击 " +
          row.clicks +
          " · CTR " +
          percent(row.ctr),
        row.position != null ? "平均排名 " + row.position.toFixed(1) : "",
        ...row.flags.map((k) => signals[k] + " · " + advice[k]),
        row.competition,
      ]
        .filter(Boolean)
        .join("\n"),
    });
  }
  return (
    <>
      <div className="rs-stats">
        <div>
          <span>页面曝光 · 含 AI</span>
          <strong>{number(summary?.impressions)}</strong>
          <small>
            {board.pages.current} / {f.size} 天
          </small>
        </div>
        <div>
          <span>页面点击</span>
          <strong>{number(summary?.clicks)}</strong>
          <small>{summary ? "CTR " + percent(summary.ctr) : "暂无记录"}</small>
        </div>
        <div>
          <span>其中 · AI 搜索点击</span>
          <strong>{number(board.ai.summary?.clicks)}</strong>
          <small>
            曝光 {number(board.ai.summary?.impressions)} · {board.ai.current} /{" "}
            {f.size} 天
          </small>
        </div>
      </div>
      <section>
        <div className="rs-flex">
          <h2>优化机会</h2>
          <small>按本期明细筛选</small>
        </div>
        <div className="gsc-signals">
          {signalList.map((k) => {
            const group = k === "near" || k === "overlap" ? "terms" : "pages";
            const a = board[group],
              count = a.detail.filter((r) => r.flags.includes(k)).length;
            return (
              <button
                key={k}
                aria-pressed={flag === k}
                onClick={() => switchTo(group, flag === k ? "" : k)}
              >
                {signals[k]}{" "}
                <strong>
                  {!a.total ||
                  (k === "decay" &&
                    (a.current < f.size || a.previous < f.size || a.limited))
                    ? "—"
                    : count}
                </strong>
                <small>{group === "terms" ? "关键词 × 页面" : "页面"}</small>
              </button>
            );
          })}
        </div>
        {flag && (
          <p className="rs-insight">
            {signals[flag]} · {advice[flag]}{" "}
            <button className="rs-link" onClick={() => switchTo(kind)}>
              清除条件
            </button>
          </p>
        )}
        <div className="rs-tabs">
          {groups.map((k) => (
            <button
              key={k}
              aria-pressed={kind === k}
              onClick={() => switchTo(k)}
            >
              {groupNames[k]}
            </button>
          ))}
        </div>
        <div className="rs-flex">
          <Input
            className="w-auto max-w-full"
            type="search"
            aria-label="搜索明细"
            value={q}
            placeholder={isTerm ? "搜索关键词、标题或 URL" : "搜索标题或 URL"}
            onChange={(e) => {
              search(e.target.value);
              go(0);
            }}
          />
          <small>{rows.length} 条明细</small>
          <button
            className="rs-btn"
            disabled={!rows.length}
            onClick={exportRows}
          >
            <Download size={15} />
            导出 CSV
          </button>
        </div>
        {(url || exact) && (
          <div className="rs-insight">
            {url ? "限定页面" : "限定关键词"} · {url || exact}{" "}
            <button className="rs-link" onClick={() => switchTo("terms")}>
              查看全部关键词
            </button>
          </div>
        )}
        <p>
          已读取本期 {active.current} / {f.size} 天，上期 {active.previous} /{" "}
          {f.size} 天。
          {active.limited > 0 &&
            "有 " + active.limited + " 天达到单日行数上限。"}
          {(active.current < f.size ||
            active.previous < f.size ||
            active.limited > 0) &&
            "覆盖不完整，暂不计算环比。"}
          {ai
            ? "AI 搜索已计入总体，仅展示 Google 返回的页面表现，无平均排名，无法据此确认某次回答引用。"
            : isTerm
              ? "部分查询可能被省略。关键词合计与页面总量可能不同。"
              : "点击页面可查看带来曝光的关键词。"}
        </p>
        {active.total > active.detail.length && (
          <p className="rs-msg">
            共 {active.total} 条，仅提供曝光前 {active.detail.length}{" "}
            条的筛选、机会计数与导出。
          </p>
        )}
        {!rows.length ? (
          <div className="gsc-empty">
            {!active.current
              ? ai && f.end < "2026-05-18"
                ? "此日期尚无 AI 搜索报表。"
                : "本期尚无已回填的" + title + "明细。"
              : !active.total
                ? "已读取的日期没有匹配记录。"
                : "没有符合筛选条件的明细。"}
          </div>
        ) : (
          <div
            role="region"
            aria-label="搜索表现明细"
            tabIndex={0}
            className="rs-grid"
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">{isTerm ? "关键词 / 落地页" : "落地页"}</th>
                  {[
                    "曝光",
                    "点击",
                    "点击变化",
                    "CTR",
                    ...(ai ? [] : ["平均排名", "排名变化", "优化信号"]),
                    ...(onTask ? ["操作"] : []),
                  ].map((h) => (
                    <th scope="col" key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(offset, offset + size).map((r) => (
                  <tr key={JSON.stringify([r.url, r.query])}>
                    <th scope="row">
                      {isTerm ? (
                        <>
                          <button
                            className="rs-link"
                            onClick={() => {
                              switchTo("terms");
                              match(r.query);
                            }}
                          >
                            {r.query}
                          </button>
                          <small>{r.title}</small>
                        </>
                      ) : ai ? (
                        <b>{r.title || new URL(r.url).pathname}</b>
                      ) : (
                        <button
                          className="rs-link"
                          onClick={() => switchTo("terms", "", r.url)}
                        >
                          {r.title || new URL(r.url).pathname}
                        </button>
                      )}
                      <a href={r.url} target="_blank" rel="noreferrer">
                        <small>{r.url} ↗</small>
                      </a>
                    </th>
                    <td>{number(r.impressions)}</td>
                    <td>{number(r.clicks)}</td>
                    <td>{r.prior ? change(r.clicks - r.prior.clicks) : "—"}</td>
                    <td>{percent(r.ctr)}</td>
                    {!ai && (
                      <>
                        <td>{r.position?.toFixed(1) ?? "—"}</td>
                        <td
                          className={
                            r.movement === null || Math.abs(r.movement) < 0.05
                              ? ""
                              : r.movement > 0
                                ? "gsc-up"
                                : "gsc-down"
                          }
                        >
                          {r.movement === null ? "—" : change(r.movement, 1)}
                        </td>
                        <td>
                          {r.flags.map((k) => (
                            <small key={k}>{signals[k]}</small>
                          ))}
                          {r.competition && <small>{r.competition}</small>}
                        </td>
                      </>
                    )}
                    {onTask && (
                      <td>
                        <button className="rs-link" onClick={() => task(r)}>
                          创建任务
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > size && (
          <div className="rs-flex">
            <button
              className="rs-btn"
              disabled={!page}
              onClick={() => go(page - 1)}
            >
              上一页
            </button>
            {page + 1} / {Math.ceil(rows.length / size)}
            <button
              className="rs-btn"
              disabled={offset + size >= rows.length}
              onClick={() => go(page + 1)}
            >
              下一页
            </button>
          </div>
        )}
        <details>
          <summary>指标口径与判断条件</summary>
          <p>
            按页面汇总，排名按曝光加权，变化为正表示提升。缺少任一期的记录时显示
            —。仅列出本期有曝光的行，查询缺失不计为零。数据源可能只返回部分明细。
          </p>
          <p>
            高曝光低点击率指页面曝光至少 100 且 CTR 低于
            2%。点击衰退指上期点击至少 10 次、本期下降至少
            30%。多页竞争指同一国家、设备和关键词有多个落地页，建议逐一核实搜索意图。
          </p>
        </details>
      </section>
    </>
  );
}
