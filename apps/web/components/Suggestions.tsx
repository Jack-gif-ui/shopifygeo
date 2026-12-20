"use client";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Download,
  RefreshCw,
  ClipboardList,
} from "lucide-react";
import {
  brief,
  heading,
  priorities,
  sources,
  type Source,
} from "@/lib/suggestions";
import { example } from "@/lib/suggestions-demo";
import { range } from "@/lib/commerce";
import { download } from "@/lib/csv";
import type { suggestions } from "@/lib/server/suggestions";
import type { Task } from "./Plan";

type Data = NonNullable<Awaited<ReturnType<typeof suggestions>>>;
type Item = Data["items"][number];
type Props = {
  id?: string;
  onTasks?: (tasks: Task[]) => void;
  edit?: (task: Task) => void;
};
const links = {
  audit: "#audit",
  commerce: "#commerce",
  gsc: "#gsc",
  monitor: "#monitor",
};
const keys = Object.keys(sources) as Source[];
const unique = (r: Item) => Array.from(new Set(r.reasons.map((f) => f.source)));
async function request(
  id: string | undefined,
  days: number,
  selected?: string[],
): Promise<Data | null> {
  if (!id) return example(days);
  const res = await fetch("/api/suggestions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id,
      days,
      action: selected ? "plan" : "read",
      confirm: !!selected,
      selected,
    }),
  });
  const body = await res.json();
  if (!res.ok) throw Error(body.error || "请求失败，请重试。");
  return body.data;
}
export default function Suggestions({ id, onTasks, edit }: Props) {
  const [data, set] = useState<Data | null>(),
    [busy, wait] = useState(true),
    [error, fail] = useState(""),
    [notice, tell] = useState("");
  const [source, bySource] = useState(""),
    [level, byLevel] = useState(0),
    [stage, byStage] = useState("all"),
    [text, search] = useState("");
  const [picked, pick] = useState<string[]>([]),
    [limit, show] = useState(15);
  const [demo, simulate] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(
      location.hash.startsWith("#suggestions?")
        ? location.hash.slice("#suggestions?".length)
        : "",
    );
    const requested = Number(params.get("days"));
    search((params.get("url") ?? "").slice(0, 2048));
    request(id, [7, 14, 28].includes(requested) ? requested : 14)
      .then((d) => {
        if (active) set(d);
      })
      .catch(() => {
        if (active) fail("暂时无法读取建议，请刷新重试。");
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [id]);
  const days = data?.dates.days ?? 14,
    list = data?.items ?? [];
  const planned = (r: Item) => !!r.task || !!demo[r.url];
  const exactUrl = list.some((r) => r.url === text.trim());
  const filtered = list.filter(
    (r) =>
      (!source || unique(r).some((k) => k === source)) &&
      (!level || r.priority === level) &&
      (stage === "all" || (stage === "added") === planned(r)) &&
      (exactUrl
        ? r.url === text.trim()
        : [r.title, r.url, ...r.reasons.flatMap((v) => [v.name, v.proof])].some(
            (v) => v.toLowerCase().includes(text.trim().toLowerCase()),
          )),
  );
  function clear() {
    pick([]);
    show(15);
    tell("");
    fail("");
  }
  function reset() {
    clear();
    bySource("");
    byLevel(0);
    byStage("all");
    search("");
  }
  function merge(items: Item[]) {
    const tasks = items.flatMap((i) => (i.task ? [i.task] : []));
    if (tasks.length) onTasks?.(tasks);
  }
  async function refresh(n: number) {
    wait(true);
    clear();
    try {
      const result = await request(id, n);
      set(result);
      merge(result?.items ?? []);
      tell("已按已保存的数据更新建议。");
    } catch {
      fail("刷新失败，仍显示上次的清单。请稍后重试。");
    } finally {
      wait(false);
    }
  }
  async function plan(chosen: Item[]) {
    if (!data || !chosen.length || busy) return;
    if (!id) {
      simulate({
        ...demo,
        ...Object.fromEntries(chosen.map((r) => [r.url, brief(r, data.dates)])),
      });
      pick([]);
      tell("已模拟加入 " + chosen.length + " 条任务，刷新页面即可清除。");
      return;
    }
    if (
      !window.confirm(
        "将 " +
          chosen.length +
          " 条建议保存到本店内容计划？已关联的任务保留原内容，不会发布到 Shopify。",
      )
    )
      return;
    wait(true);
    fail("");
    tell("");
    try {
      const updated = await request(
        id,
        days,
        chosen.map((i) => i.key),
      );
      set(updated);
      pick([]);
      if (updated) {
        merge(updated.items);
        tell("新增 " + updated.count + " 条任务，已存在的任务保持不变。");
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : "保存失败，请刷新后重试。");
    } finally {
      wait(false);
    }
  }
  function exportCsv() {
    if (!data) return;
    const d = range(data.dates);
    download((id ? "shop" : "heyice-demo") + "-suggestions-" + d.end, [
      [
        "本期开始",
        "本期结束",
        "优先级",
        "网址",
        "页面",
        "状态",
        "来源",
        "首要问题",
        "任务说明",
      ],
      ...filtered.map((r) => [
        d.start,
        d.end,
        "P" + r.priority,
        r.url,
        r.title,
        r.task?.state || (demo[r.url] ? "模拟已加入" : "未加入"),
        unique(r)
          .map((k) => sources[k])
          .join("、"),
        r.reasons[0].name,
        brief(r, data.dates),
      ]),
    ]);
  }
  return (
    <div className="rs suggestions">
      <div className="rs-hero">
        <div>
          <span>{id ? "SHOPIFYGEO · 内容中心" : "HEYICE · 模拟数据"}</span>
          <h1>优化建议</h1>
          <p>每页合并为一条建议，按优先级查看依据，再加入内容计划。</p>
        </div>
        <a href={id ? "/heyice/suggestions" : "/#suggestions"}>
          {id ? "查看 HeyIce 案例" : "进入工作台"} <ArrowRight size={15} />
        </a>
      </div>
      <div role="status" className="rs-msg">
        {busy ? "正在核对店铺数据…" : notice}
      </div>
      {error && (
        <div className="rs-msg" role="alert">
          {error}
        </div>
      )}
      {data === null ? (
        <section>
          <h2>请先连接 Shopify 店铺</h2>
          <p>绑定后即可读取这家店铺已保存的分析记录。</p>
          <a className="rs-link" href="#sources">
            前往店铺管理 →
          </a>
        </section>
      ) : (
        <section>
          <div className="rs-flex">
            <h2>分析范围</h2>
            <label>
              近期数据　
              <select
                disabled={busy}
                value={days}
                onChange={(e) => refresh(Number(e.target.value))}
              >
                {[7, 14, 28].map((v) => (
                  <option key={v} value={v}>
                    {v} 天
                  </option>
                ))}
              </select>
            </label>
            <button
              className="rs-btn"
              disabled={busy}
              onClick={() => refresh(days)}
            >
              <RefreshCw size={15} />
              刷新建议
            </button>
          </div>
          {data && (
            <>
              <div className="sg-coverage">
                {keys.map((k) => (
                  <div key={k}>
                    <b>{sources[k]}</b>
                    <small>{data.coverage[k]}</small>
                    {id && (
                      <a className="rs-link" href={links[k]}>
                        查看{sources[k]} ↗
                      </a>
                    )}
                  </div>
                ))}
              </div>
              <p>
                GSC 和 GA4 按 {range(data.dates).start} 至 {data.dates.end}{" "}
                统计。采样与审计截至 {data.today}。刷新只读取本地记录。
              </p>
              <details>
                <summary>
                  优先级与数据限制
                  {data.notes.length > 0
                    ? " · " + data.notes.length + " 项提示"
                    : ""}
                </summary>
                {data.notes.map((t) => (
                  <p key={t}>{t}</p>
                ))}
                <p>
                  P1 包括高优先级技术问题，或至少两个来源分别触发 P2。P2
                  涵盖点击下降、低点击率、同词多页、转化异常、引用变化及需核实的技术问题。P3
                  用于排名机会和一般改进。
                </p>
                <p>
                  同级先看技术紧急程度，再按会话、曝光排序。只比较同一问题、地区、平台及采样方式下的有效页面记录。多项现象同时出现，仍需逐项核实原因。
                </p>
                <p>
                  同一网址只关联一个建议任务。再次分析会保留已有任务的状态和内容。
                  {!id && "演示任务只保存在当前页面。"}
                </p>
              </details>
            </>
          )}
        </section>
      )}
      {data && (
        <>
          <section aria-labelledby="sg-list">
            <div className="rs-flex">
              <h2 id="sg-list">
                建议清单{" "}
                <small>
                  {filtered.length} / {list.length} 页
                </small>
              </h2>
              <button
                className="rs-btn"
                disabled={!filtered.length}
                onClick={exportCsv}
              >
                <Download size={15} />
                导出 CSV
              </button>
            </div>
            {data.total > list.length && (
              <p>
                共 {data.total} 个页面，先展示优先级最高的 {list.length}{" "}
                页。筛选和导出仅覆盖这些页面。
              </p>
            )}
            <fieldset disabled={busy}>
              <legend className="sg-hide">筛选优化建议</legend>
              <div className="sg-levels">
                {[0, 1, 2, 3].map((i) => (
                  <button
                    key={i}
                    aria-pressed={level === i}
                    onClick={() => {
                      clear();
                      byLevel(i);
                    }}
                  >
                    <span>
                      {i ? "P" + i + " · " + priorities[i - 1] : "全部建议"}
                    </span>
                    <b>{list.filter((r) => !i || r.priority === i).length}</b>
                  </button>
                ))}
              </div>
              <div className="rs-flex rs-tools">
                <label>
                  来源
                  <select
                    value={source}
                    onChange={(e) => {
                      clear();
                      bySource(e.target.value);
                    }}
                  >
                    <option value="">全部来源</option>
                    {keys.map((k) => (
                      <option key={k} value={k}>
                        {sources[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  任务
                  <select
                    value={stage}
                    onChange={(e) => {
                      clear();
                      byStage(e.target.value);
                    }}
                  >
                    <option value="all">全部状态</option>
                    <option value="new">未加入</option>
                    <option value="added">已加入</option>
                  </select>
                </label>
                <input
                  type="search"
                  aria-label="搜索优化建议"
                  placeholder="搜索页面、关键词或问题"
                  value={text}
                  onChange={(e) => {
                    clear();
                    search(e.target.value);
                  }}
                />
                <button className="rs-link" onClick={reset}>
                  重置
                </button>
              </div>
            </fieldset>
            <div className="rs-flex sg-bar">
              <button
                className="primary"
                disabled={busy || !picked.length}
                onClick={() =>
                  plan(filtered.filter((r) => picked.includes(r.key)))
                }
              >
                <ClipboardList size={16} />
                {id ? "批量加入计划" : "模拟批量加入"}（{picked.length}）
              </button>
              <button
                className="rs-link"
                disabled={busy}
                onClick={() =>
                  pick(
                    picked.length
                      ? []
                      : filtered
                          .slice(0, limit)
                          .filter((r) => !planned(r))
                          .slice(0, 20)
                          .map((r) => r.key),
                  )
                }
              >
                {picked.length ? "取消选择" : "选择可见未加入项"}
              </button>
              {id ? (
                <a className="rs-link" href="#plan">
                  查看内容计划 →
                </a>
              ) : (
                <small>仅模拟，不写入店铺</small>
              )}
            </div>
            {picked.length >= 20 && <p>每批最多 20 条。</p>}
            {!list.length ? (
              <div className="sg-empty">
                <b>当前数据未生成优化建议</b>
                <p>
                  检查上方的数据覆盖情况。可以先同步日报，或在站点诊断完成一次技术审计。
                </p>
                {id && (
                  <a className="rs-link" href="#audit">
                    前往技术审计 →
                  </a>
                )}
              </div>
            ) : !filtered.length ? (
              <p className="sg-empty">没有符合筛选条件的建议。</p>
            ) : null}
            {filtered.slice(0, limit).map((r) => (
              <article key={r.key}>
                <div className="sg-row">
                  {!planned(r) && (
                    <input
                      type="checkbox"
                      checked={picked.includes(r.key)}
                      disabled={
                        busy || (!picked.includes(r.key) && picked.length >= 20)
                      }
                      aria-label={"选择 " + r.title}
                      onChange={(e) =>
                        pick(
                          e.target.checked
                            ? [...picked, r.key]
                            : picked.filter((k) => k !== r.key),
                        )
                      }
                    />
                  )}
                  <span className={"sg-badge sg-p" + r.priority}>
                    P{r.priority}
                  </span>
                  <div className="sg-main">
                    <h3>
                      {r.reasons[0].name} · {r.title}
                    </h3>
                    <small>{r.url}</small>
                    <div className="sg-labels">
                      {unique(r).map((k) => (
                        <span key={k}>{sources[k]}</span>
                      ))}
                      <small>{r.reasons.length} 项依据</small>
                    </div>
                  </div>
                  {r.task ? (
                    <button className="rs-btn" onClick={() => edit?.(r.task!)}>
                      {r.task.state} · 查看任务
                    </button>
                  ) : demo[r.url] ? (
                    <b className="sg-ok">模拟已加入</b>
                  ) : (
                    <button
                      className="rs-btn"
                      disabled={busy}
                      onClick={() => plan([r])}
                    >
                      {id ? "加入内容计划" : "模拟加入计划"}
                    </button>
                  )}
                </div>
                <p className="sg-next">{r.reasons[0].action}</p>
                <details>
                  <summary>
                    查看依据与处理步骤 <ChevronDown size={15} />
                  </summary>
                  <p>{r.why}</p>
                  {r.context.map((c) => (
                    <small key={c}>{c}</small>
                  ))}
                  <ol>
                    {r.reasons.map((reason, i) => (
                      <li key={i}>
                        <b>
                          {sources[reason.source]} · {reason.name}
                        </b>
                        <p>{reason.proof}</p>
                        <p>{reason.action}</p>
                      </li>
                    ))}
                  </ol>
                  {id && (
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noreferrer"
                      className="rs-link"
                    >
                      查看店铺页面 ↗
                    </a>
                  )}
                  {demo[r.url] && <pre>{demo[r.url]}</pre>}
                </details>
              </article>
            ))}
            {filtered.length > limit && (
              <button className="rs-btn" onClick={() => show(limit + 15)}>
                显示更多建议
              </button>
            )}
          </section>
        </>
      )}
    </div>
  );
}
