"use client";
import { demosEnabled } from "@/lib/demos";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useConfirm } from "./Confirmation";
import { FieldSelect, type Option } from "./FieldSelect";
import { useEffect, useRef, useState } from "react";
import {
  Download,
  Globe,
  Network,
  Search,
  SquarePen,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import {
  changeCount,
  groups,
  indexLabel,
  linkSuggestions,
  limit,
  results,
  type Board,
  type Run,
  type Page,
  type Issue,
} from "@/lib/audit";
import { download } from "@/lib/csv";
import { createDraft, type Task } from "./Plan";
const time = (v: string) => v.slice(0, 16).replace("T", " ") + " UTC";
const priority = ["未发现问题", "优先修复", "需要核对", "建议优化"];
type Row = { page: Page; issues: Issue[] };
function inboundCount(run: Run, page: Page) {
  return run.pages.some((source) => source.url !== page.url && source.facts)
    ? page.incoming.length
    : null;
}
function reportCSV(run: Run, rows: Row[], demo: boolean) {
  download((demo ? "heyice-demo-" : "seo-audit-") + run.at.slice(0, 10), [
    [
      "检查时间",
      "标题",
      "URL",
      "类型",
      "HTTP",
      "入链页数",
      "点击深度",
      "规范网址",
      "JSON-LD",
      "Google 索引",
      "优先级",
      "分类",
      "问题",
      "证据",
      "建议",
    ],
    ...rows.flatMap(({ page: p, issues }) =>
      (issues.length ? issues : [null]).map((i) => [
        run.at,
        p.title,
        p.url,
        p.kind,
        p.status ?? "",
        inboundCount(run, p) ?? "",
        p.depth ?? "",
        p.facts?.canonicals.join(" | ") ?? "",
        p.facts?.types.join(" | ") ?? "",
        indexLabel(p),
        priority[i?.level ?? 0],
        i?.group ?? "",
        i?.name ?? "",
        i?.proof ?? "",
        i?.action ?? "",
      ]),
    ),
  ]);
}
async function api(
  id: string,
  action: string,
  body: object = {},
): Promise<Board> {
  const res = await fetch("/api/audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, action, ...body }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "请重新登录工作台。");
  return data;
}
type Props = { id?: string; initial?: Board; onTask?: (task: Task) => void };
export default function Audit({ id, initial, onTask }: Props) {
  const ask = useConfirm();
  const [data, set] = useState(initial),
    [note, say] = useState(""),
    [busy, wait] = useState(false);
  const [batch, choose] = useState(1),
    [runId, selectRun] = useState(""),
    [filter, search] = useState(""),
    [level, rank] = useState(""),
    [group, category] = useState(""),
    [url, select] = useState("");
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    api(id, "read")
      .then((d) => {
        if (live) set(d);
      })
      .catch(() => {
        if (live) say("无法读取审计，请刷新重试。");
      });
    return () => {
      live = false;
    };
  }, [id]);
  if (!data) return <p role="status">{note || "正在加载审计记录…"}</p>;
  const d = data,
    run = d.runs.find((r) => r.id === runId) ?? d.runs[0],
    index = d.runs.indexOf(run);
  const comparison =
    run &&
    changeCount(
      run,
      d.runs.slice(index + 1).find((r) => r.batch === run.batch),
    );
  const rows = run ? results(run) : [],
    all = rows.flatMap((r) => r.issues);
  const visible = rows.filter(
    (r) =>
      (r.page.title + " " + r.page.url)
        .toLowerCase()
        .includes(filter.trim().toLowerCase()) &&
      ((!level && !group) ||
        r.issues.some(
          (i) =>
            (!level || String(i.level) === level) &&
            (!group || i.group === group),
        )),
  );
  const current = visible.find((r) => r.page.url === url) ?? visible[0],
    p = current?.page,
    f = p?.facts,
    parsed = rows.filter((r) => r.page.facts).length,
    suggestions = p && run ? linkSuggestions(p, run.pages) : [];
  const batches = Math.max(1, Math.ceil(d.count / limit));
  function reset() {
    search("");
    rank("");
    category("");
    select("");
  }
  function jump(value: string, clear = false) {
    if (clear) reset();
    select(value);
    requestAnimationFrame(() => panel.current?.focus());
  }
  async function runAction(action: "scan" | "inspect") {
    if (!id || busy) return;
    const scan = action === "scan";
    if (
      !(await ask(
        scan
          ? "将读取 " + d.origin + " 的 robots.txt、首页及本批目录页。继续吗？"
          : "通过 Google Search Console 查询此网址的索引记录，会使用一次 API 配额。继续吗？",
      ))
    )
      return;
    wait(true);
    say(scan ? "正在按目录顺序检查，请稍候…" : "正在查询 Google 索引…");
    try {
      const board = await api(
        id,
        action,
        scan
          ? { confirm: true, batch }
          : { confirm: true, runId: run.id, url: p.url },
      );
      set(board);
      selectRun("");
      if (scan) {
        reset();
        say("已保存本批审计。");
      } else {
        jump(p.url, true);
        say("已更新该页的 Google 索引记录。");
      }
    } catch (e) {
      say(e instanceof Error ? e.message : "检查失败，请重试。");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="rs au" aria-busy={busy}>
      {!id && (
        <header className="rs-hero">
          <div>
            <span>HEYICE　 /　 TECHNICAL SEO</span>
            <h1>技术 SEO 审计</h1>
            <p>嘻哈首饰店铺 · 两次模拟审计。页面、问题与索引记录均为示例。</p>
          </div>
          <a href="/#audit">正式工作台 ↗</a>
        </header>
      )}
      <div className="rs-flex rs-tools">
        <div>
          <strong>{d.origin || "尚未同步店面"}</strong>
          <small>首页 + {d.count} 个可检查的目录网址</small>
        </div>
        {id && (
          <>
            {demosEnabled && (
              <a
                href="/heyice/audit"
                target="_blank"
                rel="noreferrer"
                className="rs-link"
              >
                HeyIce 案例 ↗
              </a>
            )}
            <a className="rs-link" href="#catalog">
              同步目录
            </a>
            {batches > 1 && (
              <FieldSelect
                label="选择抓取批次"
                value={batch}
                onValueChange={(next) => choose(Number(next))}
                disabled={busy}
                options={Array.from({ length: batches }, (_, i) => [
                  i + 1,
                  "第 " + (i + 1) + " / " + batches + " 批",
                ])}
              />
            )}
            <Button
              className="primary"
              onClick={() => runAction("scan")}
              disabled={!d.connected || busy}
            >
              <Globe size={16} />
              开始审计
            </Button>
          </>
        )}
      </div>
      {id && (
        <p>
          每次检查首页与最多 {limit} 个同域目录页，读取原始 HTML。遵守
          robots.txt，不执行页面脚本。每店 65 秒内可启动一次。
        </p>
      )}
      <div className="rs-msg" role="status">
        {note}
      </div>
      {!run ? (
        <section>
          <h2>{d.connected ? "尚无审计记录" : "先连接 Shopify 并同步目录"}</h2>
          <p>
            {d.connected
              ? "点击「开始审计」读取店面。若仅有首页，请先检查商品、系列和文章的线上网址。"
              : "在「店铺管理」完成授权，再前往「页面诊断」同步。"}
            {!d.connected && demosEnabled && "可先查看 HeyIce 案例。"}
          </p>
        </section>
      ) : (
        <>
          <div className="rs-flex">
            <h2>
              审计结果{" "}
              <small>
                第 {run.batch} 批 · {run.robots}
              </small>
            </h2>
            <FieldSelect
              label="审计历史"
              disabled={busy}
              value={run.id}
              onValueChange={(next) => {
                selectRun(next);
                reset();
                say("");
              }}
              options={d.runs.map((r, i) => [
                r.id,
                (i === 0 ? "最新 · " : "") +
                  time(r.at) +
                  " · 第 " +
                  r.batch +
                  " 批",
              ])}
            />
            <button
              className="rs-btn"
              disabled={!visible.length || busy}
              onClick={() => reportCSV(run, visible, !id)}
            >
              <Download size={16} />
              导出 CSV
            </button>
          </div>
          <div className="au-stats">
            <div>
              <small>已解析页面</small>
              <b>
                {parsed} / {rows.length}
              </b>
              <small>全店候选 {run.total} 页</small>
            </div>
            <div>
              <small>优先修复</small>
              <b>{all.filter((i) => i.level === 1).length}</b>
              <small>
                涉及{" "}
                {rows.filter((r) => r.issues.some((i) => i.level === 1)).length}{" "}
                页
              </small>
            </div>
            <div>
              <small>样本内无入链</small>
              <b>
                {parsed > 1
                  ? all.filter((i) => i.name === "样本内无入链").length
                  : "—"}
              </b>
              <small>需核对其他入口</small>
            </div>
            <div>
              <small>结构化数据问题</small>
              <b>
                {parsed
                  ? all.filter((i) => i.group === "结构化数据").length
                  : "—"}
              </b>
              <small>按 JSON-LD 检查</small>
            </div>
          </div>
          {comparison && (
            <p className="au-compare">
              与上次同批页面相比，新增 {comparison.added} 项，已消失{" "}
              {comparison.cleared} 项。仅对比网页检查，排除 Google 查询。
            </p>
          )}
          <section>
            <fieldset>
              <legend>
                页面清单{" "}
                <small>
                  {visible.length} / {rows.length}
                </small>
              </legend>
              <div className="rs-flex">
                <Input
                  className="w-auto max-w-full"
                  aria-label="搜索审计页面"
                  placeholder="按标题或 URL 搜索"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
                <FieldSelect
                  label="问题分类"
                  value={group}
                  onValueChange={(next) => category(next)}
                  options={[
                    ["", "全部分类"],
                    ...groups.map((g): Option => [g, g]),
                  ]}
                />
                <FieldSelect
                  label="修复优先级"
                  value={level}
                  onValueChange={(next) => rank(next)}
                  options={[
                    ["", "全部优先级"],
                    ...priority.slice(1).map((n, i): Option => [i + 1, n]),
                  ]}
                />
                <button className="rs-link" onClick={reset}>
                  重置筛选
                </button>
              </div>
            </fieldset>
            {!visible.length ? (
              <p className="rs-empty">没有符合筛选条件的页面。</p>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-label="审计页面清单"
                className="rs-grid"
              >
                <table>
                  <thead>
                    <tr>
                      {[
                        "页面",
                        "HTTP",
                        "入链页数",
                        "首页深度",
                        "Google 索引",
                        "问题",
                        "最高优先级",
                      ].map((k) => (
                        <th scope="col" key={k}>
                          {k}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(({ page: v, issues }) => (
                      <tr key={v.url} className={p === v ? "au-active" : ""}>
                        <th scope="row">
                          <button
                            className="rs-link"
                            onClick={() => jump(v.url)}
                          >
                            {v.title} <ArrowRight size={13} />
                          </button>
                          <small>{v.kind}</small>
                        </th>
                        <td>{v.status ?? "—"}</td>
                        <td>{inboundCount(run, v) ?? "—"}</td>
                        <td>{v.depth ?? "—"}</td>
                        <td>{indexLabel(v)}</td>
                        <td>{issues.length}</td>
                        <td>
                          <span
                            className={"au-tag au-" + (issues[0]?.level ?? 0)}
                          >
                            {priority[issues[0]?.level ?? 0]}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p>
              首页深度是本批内最短链接路径的点击次数。缺少路径或入链只能说明样本覆盖有限。Google
              索引以单独查询结果为准。
            </p>
          </section>

          {p && (
            <section tabIndex={-1} ref={panel} aria-label="页面证据">
              <div className="rs-flex">
                <h2>{p.title}</h2>
                {id && onTask && current.issues.length > 0 && (
                  <Button
                    className="primary"
                    onClick={() =>
                      onTask({
                        ...createDraft(),
                        title: ("技术 SEO · " + p.title).slice(0, 200),
                        url: p.url,
                        body: [
                          time(run.at),
                          ...current.issues.map((i) =>
                            [
                              priority[i.level] + " · " + i.name,
                              i.proof,
                              i.action,
                            ].join("\n"),
                          ),
                          ...suggestions.map(
                            (s) =>
                              "建议补链入口 · " +
                              s.title +
                              "（共同词 " +
                              s.shared.slice(0, 4).join("、") +
                              "）\n" +
                              s.url,
                          ),
                        ].join("\n\n"),
                      })
                    }
                  >
                    <SquarePen size={16} />
                    创建修复任务
                  </Button>
                )}
              </div>
              {id ? (
                <a
                  className="rs-link"
                  target="_blank"
                  rel="noreferrer"
                  href={p.url}
                >
                  {p.url} ↗
                </a>
              ) : (
                <p>{p.url}</p>
              )}
              <div className="au-facts">
                <div>
                  <small>标题标签</small>
                  {f?.title || "—"}
                </div>
                <div>
                  <small>规范网址</small>
                  {f?.canonicals.join(" · ") || "—"}
                </div>
                <div>
                  <small>页面指令</small>
                  {!f
                    ? "未解析"
                    : [f.noindex ? "noindex" : "", f.nofollow ? "nofollow" : ""]
                        .filter(Boolean)
                        .join(", ") || "未见禁止指令"}
                </div>
                <div>
                  <small>JSON-LD 类型</small>
                  {f?.types.join(" · ") || "—"}
                </div>
              </div>
              {current.issues.length ? (
                current.issues.map((i) => (
                  <div key={i.name} className="au-finding">
                    <span className={"au-tag au-" + i.level}>
                      {priority[i.level]}
                    </span>
                    <div>
                      <b>{i.name}</b>
                      <small>证据 · {i.proof}</small>
                      <p>{i.action}</p>
                    </div>
                  </div>
                ))
              ) : (
                <p>
                  <CheckCircle2 size={16} /> 当前规则未发现问题。
                </p>
              )}
              {suggestions.length > 0 && (
                <div className="au-links">
                  <h3>建议补链入口</h3>
                  <small>
                    先确认目标页适合公开收录。以下页面从首页可达，标题与目标页有共同词，可检查是否适合添加链接。
                  </small>
                  {suggestions.map((s) => (
                    <div className="rs-flex" key={s.url}>
                      <button
                        className="rs-chip"
                        onClick={() => jump(s.url, true)}
                      >
                        {s.title}
                      </button>
                      <small>共同词 · {s.shared.slice(0, 4).join("、")}</small>
                    </div>
                  ))}
                </div>
              )}
              <div className="au-links">
                <h3>
                  <Network size={16} /> 本批链接
                </h3>
                {[
                  {
                    name: "链接到本页",
                    urls: inboundCount(run, p) === null ? null : p.incoming,
                  },
                  { name: "本页指向", urls: f?.out },
                ].map(({ name, urls }) => (
                  <div key={name}>
                    <small>
                      {name} · {urls?.length ?? "暂无可用样本"}
                    </small>
                    <div className="rs-flex">
                      {urls?.map((v) => (
                        <button
                          className="rs-chip"
                          onClick={() => jump(v, true)}
                          key={v}
                        >
                          {run.pages.find((x) => x.url === v)?.title}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="rs-flex">
                <h2>
                  Google 索引 <small>{indexLabel(p)}</small>
                </h2>
                {id && index === 0 && (
                  <button
                    disabled={busy || !d.google}
                    className="rs-btn"
                    onClick={() => runAction("inspect")}
                  >
                    <Search size={16} />
                    查询 Google 索引
                  </button>
                )}
              </div>
              {p.inspection ? (
                <div className="au-facts">
                  <div>
                    <small>{time(p.inspection.at)} · 检查结果</small>
                    {p.inspection.coverage || p.inspection.verdict}
                  </div>
                  <div>
                    <small>Google 选择的规范网址</small>
                    {p.inspection.googleCanonical || "—"}
                  </div>
                  <div>
                    <small>上次抓取</small>
                    {p.inspection.lastCrawl
                      ? time(p.inspection.lastCrawl)
                      : "—"}
                  </div>
                </div>
              ) : (
                <p>
                  {!id
                    ? "模拟页面未附查询记录。"
                    : !d.google
                      ? "请在流量归因中连接本店 Search Console。"
                      : index !== 0
                        ? "请从最新批次发起检查。"
                        : "按需检查 Google 保存的索引记录，每店每 45 秒一次。"}
                </p>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
