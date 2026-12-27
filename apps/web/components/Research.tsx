"use client";
import { demosEnabled } from "@/lib/demos";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { useConfirm } from "./Confirmation";
import { useEffect, useState, useRef, type ReactNode } from "react";
import {
  ArrowUpRight,
  Download,
  Plus,
  Search,
  Telescope,
  PenLine,
  Trash2,
} from "lucide-react";
import { FieldSelect } from "./FieldSelect";
import { markets, type Market } from "@/lib/monitor";
import { download } from "@/lib/csv";
import { demoResearch } from "@/lib/research-demo";
import {
  breakdown,
  resultKind,
  clean,
  compare,
  domainsAfter,
  draftSeed,
  hostOf,
  intent,
  manual,
  matches,
  movement,
  newTerm,
  place,
  seedKey,
  type ResearchData,
  type Term,
  type Snap,
} from "@/lib/research";
const names = { demo: "模拟", manual: "手动", google: "SerpApi" };
const sandbox = "shopifygeo.heyice.research.v07";
const day = (s: Snap) => s.at.slice(0, 19).replace("T", " ") + " UTC";
function Grid({
  name,
  cols,
  children,
}: {
  name: string;
  cols: string[];
  children: ReactNode;
}) {
  return (
    <div tabIndex={0} role="region" aria-label={name} className="rs-grid">
      <table>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
async function call(
  id: string,
  action: string,
  params: object = {},
): Promise<{ data: ResearchData; current: string }> {
  const res = await fetch("/api/research", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, action, ...params }),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "请重新登录工作台。");
  return result;
}
function demoChange(
  d: ResearchData,
  action: string,
  p: Record<string, string>,
) {
  const data = { ...d };
  let current = "";
  if (action === "add") {
    current = crypto.randomUUID();
    const t = newTerm(p.keyword, p.market, p.device, d.terms);
    data.terms = [{ ...t, id: current, history: [] }, ...d.terms];
  } else if (action === "drop")
    data.terms = d.terms.filter((t) => t.id !== p.termId);
  else if (action === "import") {
    current = p.termId;
    const snap: Snap = {
      ...manual(p.csv),
      source: "manual",
      at: new Date().toISOString(),
    };
    data.terms = d.terms.map((t) =>
      t.id !== current
        ? t
        : {
            ...t,
            history: [
              snap,
              ...t.history.filter((s) => s.source === "manual").slice(0, 5),
              ...t.history.filter((s) => s.source === "demo"),
            ],
          },
    );
  } else if (action === "follow" || action === "unfollow")
    data.domains = domainsAfter(
      d.host,
      d.domains,
      p.domain,
      action === "unfollow",
    );
  localStorage.setItem(sandbox, JSON.stringify(data));
  return { data, current };
}
export default function Research({ id }: { id?: string }) {
  const ask = useConfirm();
  const [data, set] = useState<ResearchData>(),
    [note, say] = useState(""),
    [busy, wait] = useState(false);
  const [keyword, type] = useState(""),
    [market, region] = useState<Market>("us"),
    [device, platform] = useState<Term["device"]>("desktop"),
    [domain, enter] = useState("");
  const [section, tab] = useState(0),
    [selected, pick] = useState(""),
    [filter, search] = useState(""),
    [mode, classify] = useState("");
  const [csv, paste] = useState(""),
    [idx, history] = useState(0);
  const detail = useRef<HTMLElement>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        if (id) {
          const result = await call(id, "read");
          if (live) set(result.data);
        } else {
          const saved = localStorage.getItem(sandbox);
          set(saved ? JSON.parse(saved) : demoResearch());
        }
      } catch {
        if (live) say("无法读取搜索研究，请刷新重试。");
      }
    })();
    return () => {
      live = false;
    };
  }, [id]);
  if (!data) return <p role="status">{note || "正在读取关键词…"}</p>;
  const d = data,
    terms = d.terms.filter((t) => t.market === market && t.device === device),
    current = terms.find((t) => t.id === selected) ?? terms[0],
    snap = current?.history[idx];
  const analysis = snap && breakdown(snap, d.host);
  const visible = terms.filter(
    (t) =>
      t.keyword.includes(clean(filter)) &&
      (!mode || intent(t.keyword) === mode),
  );
  const mine = compare(terms, d.host, d.host);
  const competitors = d.domains
    .map((name) => ({ name, ...compare(terms, d.host, name) }))
    .sort((a, b) => b.hits - a.hits || b.top - a.top);
  const gaps = new Set(competitors.flatMap((x) => x.ahead.map((t) => t.id)));
  const query = (word: string) => d.queries.find((q) => clean(q.term) === word);
  const suggestions = [
    ...new Set([...d.queries.map((q) => q.term), ...d.products].map(clean)),
  ].filter(
    (k) =>
      k &&
      k.length <= 180 &&
      k.includes(clean(keyword)) &&
      !terms.some((t) => t.keyword === k),
  );
  function reset() {
    pick("");
    history(0);
    paste("");
    search("");
    classify("");
    say("");
    tab(0);
  }
  function inspect(t: Term) {
    pick(t.id);
    history(0);
    paste("");
    say("");
    tab(2);
    requestAnimationFrame(() => detail.current?.focus());
  }
  async function run(action: string, params: Record<string, string> = {}) {
    if (busy) return;
    wait(true);
    say("");
    try {
      const { data, current: next } = id
        ? await call(id, action, { ...params, confirm: action === "sample" })
        : demoChange(d, action, params);
      set(data);
      if (next) {
        pick(next);
        history(0);
      }
      if (action === "add") {
        type("");
        tab(0);
        search("");
        classify("");
        paste("");
        say("已跟踪「" + params.keyword + "」。选择关键词查看自然排名。");
      }
      if (action === "drop") reset();
      if (action === "follow") {
        enter("");
        say("已添加竞品 " + params.domain);
      }
      if (action === "sample" || action === "import") {
        paste("");
        say("已保存快照。");
      }
    } catch (e) {
      say(e instanceof Error ? e.message : "操作失败，请重试。");
      if (id && action === "sample")
        try {
          set((await call(id, "read")).data);
        } catch {}
    } finally {
      wait(false);
    }
  }
  function add(word: string) {
    return run("add", { keyword: word, market, device });
  }
  function write(t: Term) {
    try {
      sessionStorage.setItem(seedKey(id), JSON.stringify(draftSeed(t)));
      if (id) location.hash = "studio";
      else location.assign("/heyice#studio");
    } catch {
      say("浏览器存储不可用，请允许本网站使用会话存储。");
    }
  }
  function exportWords() {
    download((id ? "research" : "heyice-demo") + "-" + market + "-" + device, [
      [
        "关键词",
        "市场",
        "设备",
        "意图",
        "来源",
        "采样时间 UTC",
        "样本量",
        "本店",
        "变化",
        ...d.domains,
        "GSC 日期",
        "曝光",
        "点击",
        "平均位置",
      ],
      ...visible.map((t) => {
        const s = t.history[0],
          q = query(t.keyword);
        return [
          t.keyword,
          t.market,
          t.device,
          intent(t.keyword),
          s ? names[s.source] : "",
          s?.at ?? "",
          s?.rows.length ?? "",
          place(s, d.host),
          movement(t, d.host),
          ...d.domains.map((h) => place(s, h)),
          d.period,
          q?.impressions ?? "",
          q?.clicks ?? "",
          q?.position ?? "",
        ];
      }),
    ]);
  }
  return (
    <div className="rs">
      {!id && (
        <header className="rs-hero">
          <div>
            <span>HEYICE　 /　 SEARCH RESEARCH</span>
            <h1>嘻哈首饰搜索研究</h1>
            <p>排名、查询数据与竞品均为模拟示例。更改仅存在此浏览器。</p>
          </div>
          <button
            disabled={busy}
            onClick={async () => {
              if (
                await ask(
                  "重置本浏览器中的搜索研究示例？已保存的文章不受影响。",
                )
              ) {
                localStorage.removeItem(sandbox);
                set(demoResearch());
                region("us");
                platform("desktop");
                type("");
                enter("");
                reset();
              }
            }}
          >
            重置案例
          </button>
        </header>
      )}
      <div className="rs-flex rs-tools">
        <div>
          <strong>{d.host}</strong>
          <small>Google · 英语自然结果</small>
        </div>
        <label>
          市场
          <FieldSelect
            className="data-[size=default]:h-10"
            label="市场"
            disabled={busy}
            value={market}
            options={Object.entries(markets)}
            onValueChange={(value) => {
              region(value as Market);
              reset();
            }}
          />
        </label>
        <label>
          设备
          <FieldSelect
            className="data-[size=default]:h-10"
            label="设备"
            disabled={busy}
            value={device}
            options={[
              ["desktop", "桌面"],
              ["mobile", "手机"],
            ]}
            onValueChange={(value) => {
              platform(value as Term["device"]);
              reset();
            }}
          />
        </label>
        {demosEnabled && id && (
          <a
            className="rs-link"
            href="/heyice/research"
            target="_blank"
            rel="noreferrer"
          >
            HeyIce 示例 ↗
          </a>
        )}
      </div>
      <div className="rs-stats">
        {[
          ["跟踪关键词", terms.length, "已采样 " + mine.samples + " 个"],
          [
            "本店前十命中词",
            mine.samples ? mine.hits : "—",
            "前三名 " + (mine.samples ? mine.top : "—"),
          ],
          [
            "竞品领先词",
            mine.samples && competitors.length ? gaps.size : "—",
            "跟踪 " + competitors.length + " 个竞品",
          ],
        ].map(([k, n, sub]) => (
          <div key={k}>
            <span>{k}</span>
            <strong>{n}</strong>
            <small>{sub}</small>
          </div>
        ))}
      </div>
      <div className="rs-tabs">
        {["关键词库", "竞品对比", "SERP 详情"].map((title, i) => (
          <button
            key={i}
            disabled={busy || (i === 2 && !current)}
            aria-pressed={section === i}
            onClick={() => {
              tab(i);
              say("");
            }}
          >
            {title}
          </button>
        ))}
      </div>
      <div role="status" className="rs-msg">
        {note}
      </div>

      {section === 0 && (
        <>
          <section>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                add(keyword);
              }}
            >
              <fieldset disabled={busy}>
                <legend>跟踪新关键词</legend>
                <div className="rs-flex">
                  <Input
                    className="w-auto max-w-full"
                    aria-label="新关键词"
                    maxLength={180}
                    required
                    value={keyword}
                    onChange={(e) => type(e.target.value)}
                    placeholder="输入买家会搜索的英文词组"
                  />
                  <Button className="primary">
                    <Plus size={16} />
                    添加关键词
                  </Button>
                </div>
              </fieldset>
            </form>
            <p>
              输入关键词筛选候选。GSC 按近 28 天点击量取前 200
              个词，并补充本店商品标题。
              {!suggestions.length && "暂无新候选，可手动添加。"}
            </p>
            {!!suggestions.length && (
              <div className="rs-flex">
                {suggestions.slice(0, 6).map((k) => (
                  <button
                    disabled={busy}
                    key={k}
                    className="rs-chip"
                    onClick={() => add(k)}
                  >
                    ＋ {k} ·{" "}
                    {query(k)
                      ? "GSC · 曝光 " + query(k)!.impressions.toLocaleString()
                      : "商品"}
                  </button>
                ))}
              </div>
            )}
          </section>
          <section>
            <div className="rs-flex">
              <h2>
                关键词{" "}
                <small>
                  {visible.length} / {terms.length}
                </small>
              </h2>
              <Input
                className="w-auto max-w-full"
                aria-label="筛选关键词"
                placeholder="筛选关键词"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
              <FieldSelect
                className="data-[size=default]:h-10"
                label="筛选意图"
                value={mode}
                onValueChange={classify}
                options={[
                  ["", "全部意图"],
                  ...["对比", "指南", "购买", "探索"].map(
                    (v): [string, string] => [v, v],
                  ),
                ]}
              />
              <button
                className="rs-btn"
                disabled={!visible.length}
                onClick={exportWords}
              >
                <Download size={15} />
                导出 CSV
              </button>
            </div>
            {visible.length ? (
              <Grid
                name="关键词排名"
                cols={[
                  "关键词 / 意图",
                  "GSC 曝光",
                  "点击",
                  "平均位置",
                  "本店排名",
                  "同源变化",
                  "操作",
                ]}
              >
                {visible.map((t) => {
                  const g = query(t.keyword),
                    s = t.history[0];
                  return (
                    <tr key={t.id}>
                      <th scope="row">
                        <button
                          className="rs-link"
                          disabled={busy}
                          onClick={() => inspect(t)}
                        >
                          {t.keyword}
                        </button>
                        <small>
                          {intent(t.keyword)}
                          {gaps.has(t.id) ? " · 竞品领先" : ""}
                        </small>
                      </th>
                      <td>{g?.impressions.toLocaleString() ?? "—"}</td>
                      <td>{g?.clicks ?? "—"}</td>
                      <td>{g?.position?.toFixed(1) ?? "—"}</td>
                      <td>
                        {place(s, d.host)}
                        {s && (
                          <small>
                            {names[s.source]} · {s.rows.length} 条
                          </small>
                        )}
                      </td>
                      <td>{movement(t, d.host)}</td>
                      <td>
                        <button
                          disabled={busy}
                          className="rs-link"
                          onClick={() => write(t)}
                        >
                          写大纲
                        </button>{" "}
                        <button
                          className="rs-trash"
                          disabled={busy}
                          aria-label={"移除 " + t.keyword}
                          onClick={async () => {
                            if (
                              await ask(
                                "移除「" + t.keyword + "」及其全部排名快照？",
                              )
                            )
                              run("drop", { termId: t.id });
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </Grid>
            ) : (
              <p className="rs-empty">
                {terms.length
                  ? "没有符合筛选条件的关键词。"
                  : "当前市场和设备暂无关键词。添加一个词后即可录入排名。"}
              </p>
            )}
            <p>
              GSC 整体搜索 · {d.period} ·
              已同步的全市场、全设备数据，曝光量不代表搜索量。—
              表示数据不足。意图按词语推断。
            </p>
          </section>
        </>
      )}
      {section === 1 && (
        <>
          <section>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run("follow", { domain });
              }}
            >
              <fieldset disabled={busy}>
                <legend>跟踪竞品域名</legend>
                <div className="rs-flex">
                  <Input
                    className="w-auto max-w-full"
                    aria-label="竞品域名"
                    maxLength={300}
                    value={domain}
                    onChange={(e) => enter(e.target.value)}
                    required
                    placeholder="例如 brand.com"
                  />
                  <Button className="primary">
                    <Plus size={16} />
                    添加竞品
                  </Button>
                </div>
              </fieldset>
            </form>
            <p>
              网站按域名和子域名归并，跨市场共用。仅对比当前市场与设备下每个词的最新自然结果。
            </p>
          </section>
          <section>
            <h2>自然搜索覆盖</h2>
            <Grid
              name="竞品覆盖对比"
              cols={[
                "网站",
                "进入前十 / 已采样",
                "前三名",
                "领先本店的关键词",
                "操作",
              ]}
            >
              {[{ name: d.host, ...mine }, ...competitors].map(
                ({ name, hits, samples, top, ahead }) => (
                  <tr key={name}>
                    <th scope="row">
                      {name}
                      {name === d.host && <small>本店</small>}
                    </th>
                    <td>
                      {samples ? (
                        <>
                          {hits} / {samples}
                          <progress
                            aria-label={name + " 覆盖率"}
                            value={hits}
                            max={samples}
                          />
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>{samples ? top : "—"}</td>
                    <td>
                      {ahead.length
                        ? ahead.map((t) => (
                            <button
                              disabled={busy}
                              className="rs-link rs-gap"
                              key={t.id}
                              onClick={() => inspect(t)}
                            >
                              {t.keyword} ↗
                            </button>
                          ))
                        : "—"}
                    </td>
                    <td>
                      {name !== d.host && (
                        <button
                          disabled={busy}
                          className="rs-link"
                          onClick={() => run("unfollow", { domain: name })}
                        >
                          取消跟踪
                        </button>
                      )}
                    </td>
                  </tr>
                ),
              )}
            </Grid>
            <p>
              每个词取网站最佳位置。双方都有名次时直接比较，缺少本店时仅在十条完整结果中判定竞品领先。
            </p>
          </section>
          {terms.length > 0 && (
            <section>
              <h2>逐词排名</h2>
              <Grid
                name="关键词竞争矩阵"
                cols={["关键词", "本店", ...d.domains]}
              >
                {terms.map((t) => (
                  <tr key={t.id}>
                    <th scope="row">
                      <button
                        className="rs-link"
                        disabled={busy}
                        onClick={() => inspect(t)}
                      >
                        {t.keyword}
                      </button>
                      <small>
                        {t.history[0] &&
                          names[t.history[0].source] +
                            " · " +
                            day(t.history[0])}
                      </small>
                    </th>
                    {[d.host, ...d.domains].map((h) => (
                      <td key={h}>{place(t.history[0], h)}</td>
                    ))}
                  </tr>
                ))}
              </Grid>
            </section>
          )}
        </>
      )}

      {section === 2 && current && (
        <>
          <section ref={detail} tabIndex={-1}>
            <div className="rs-flex">
              <h2>{current.keyword}</h2>
              <Button
                disabled={busy}
                className="primary"
                onClick={() => write(current)}
              >
                <PenLine size={15} />
                用最新结果写大纲
              </Button>
            </div>
            <p>
              {current.market.toUpperCase()} ·{" "}
              {current.device === "desktop" ? "桌面" : "手机"} ·{" "}
              {intent(current.keyword)} ·{" "}
              {d.limit
                ? "过去 24 小时剩余 " + d.remaining + " / " + d.limit + " 次"
                : "付费查询已关闭，可手动录入"}
            </p>
            <div className="rs-flex">
              <FieldSelect
                className="data-[size=default]:h-10"
                label="选择关键词"
                value={current.id}
                disabled={busy}
                onValueChange={(value) =>
                  inspect(terms.find((t) => t.id === value)!)
                }
                options={terms.map((t) => [t.id, t.keyword])}
              />
              {!!snap && (
                <FieldSelect
                  className="data-[size=default]:h-10"
                  label="查看快照"
                  value={String(idx)}
                  disabled={busy}
                  onValueChange={(value) => history(Number(value))}
                  options={current.history.map((s, i) => [
                    String(i),
                    (i === 0 ? "最新 · " : "") +
                      day(s) +
                      " · " +
                      names[s.source] +
                      " · " +
                      place(s, d.host),
                  ])}
                />
              )}
              {id && (
                <button
                  className="rs-btn"
                  disabled={busy || !d.remaining}
                  onClick={async () => {
                    if (
                      await ask(
                        "将关键词和市场、设备发送至 SerpApi 查询一次，可能产生费用。继续吗？",
                      )
                    )
                      run("sample", { termId: current.id });
                  }}
                >
                  <Search size={15} />
                  {busy ? "处理中…" : "查询 Google"}
                </button>
              )}
            </div>
            <details key={current.id}>
              <summary>手动录入排名 CSV</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run("import", { termId: current.id, csv });
                }}
              >
                <fieldset disabled={busy}>
                  <legend>按「排名,标题,网址」粘贴 1–10 行</legend>
                  <Textarea
                    className="field-sizing-fixed"
                    aria-label="排名数据"
                    required
                    rows={4}
                    value={csv}
                    onChange={(e) => paste(e.target.value)}
                    maxLength={50000}
                    placeholder={
                      '1,"A title, with comma",https://brand.com/guide'
                    }
                  />
                  <button className="rs-btn">保存快照</button>
                </fieldset>
              </form>
            </details>
          </section>
          {snap ? (
            <>
              <section>
                <div className="rs-flex">
                  <h2>自然结果 · {snap.rows.length} 条</h2>
                  <strong>本店 {place(snap, d.host)}</strong>
                </div>
                {analysis && (
                  <div className="rs-insight">
                    <div className="rs-flex">
                      <b>结果构成</b>
                      {analysis.counts.map(([kind, count]) => (
                        <span key={kind}>
                          {kind} {count}
                        </span>
                      ))}
                      <small>按 URL 路径推测</small>
                    </div>
                    <p>{analysis.tip}</p>
                  </div>
                )}
                {snap.rows.length < 10 && (
                  <p>样本不完整，未见的网站仍有可能进入前十。</p>
                )}
                {snap.rows.map((r) => {
                  const host = hostOf(r.url),
                    own = matches(host, d.host),
                    follow = d.domains.some((h) => matches(host, h));
                  return (
                    <div
                      className={"rs-result" + (own ? " rs-mine" : "")}
                      key={r.rank}
                    >
                      <strong>{r.rank}</strong>
                      <div>
                        <small>
                          {host} · {resultKind(r.url)}
                          {own ? " · 本店" : follow ? " · 竞品" : ""}
                        </small>
                        {snap.source === "demo" ? (
                          <b>{r.title}</b>
                        ) : (
                          <a
                            className="rs-link"
                            href={r.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {r.title} <ArrowUpRight size={14} />
                          </a>
                        )}
                        {r.snippet && <p>{r.snippet}</p>}
                      </div>
                      {!own && !follow && (
                        <button
                          disabled={busy}
                          className="rs-link"
                          onClick={() => run("follow", { domain: host })}
                        >
                          ＋ 跟踪
                        </button>
                      )}
                    </div>
                  );
                })}
              </section>
              {(snap.questions.length > 0 || snap.related.length > 0) && (
                <section>
                  <h2>相关问题与搜索词</h2>
                  <p>点击词组加入当前关键词库。新词不会自动触发查询。</p>
                  <div className="rs-flex">
                    {[...new Set([...snap.questions, ...snap.related])].map(
                      (word) => (
                        <button
                          key={word}
                          className="rs-chip"
                          disabled={
                            busy || terms.some((t) => t.keyword === clean(word))
                          }
                          onClick={() => add(word)}
                        >
                          ＋ {word}
                        </button>
                      ),
                    )}
                  </div>
                </section>
              )}
            </>
          ) : (
            <section className="rs-empty">
              <Telescope size={30} />
              <p>还没有自然排名。展开「手动录入排名 CSV」保存第一份快照。</p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
