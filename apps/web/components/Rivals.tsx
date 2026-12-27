import { demosEnabled } from "@/lib/demos";
import { Button } from "./ui/button";
import { FieldSelect, type Option } from "./FieldSelect";
import { useMemo, useState } from "react";
import { compare, type Competition } from "@/lib/competition";
import type { Actions } from "./Insights";
import { download } from "@/lib/csv";

export default function Rivals({
  data: d,
  actions: a,
}: {
  data: Competition;
  actions: Actions;
}) {
  const [channel, pick] = useState(""),
    [market, area] = useState(""),
    [source, setSource] = useState(""),
    [domain, focus] = useState("");
  const all = useMemo(() => compare(d), [d]);
  const result = useMemo(
    () =>
      channel || market || source || domain
        ? compare(d, channel, market, source, domain)
        : all,
    [d, channel, market, source, domain, all],
  );
  const rate = (n: number) =>
    result.valid ? ((100 * n) / result.valid).toFixed(1) + "%" : "—";
  const [limit, more] = useState(15);
  return (
    <>
      <div className="card ins-box">
        <div className="ins-flex">
          <label>
            平台
            <FieldSelect
              value={channel}
              onValueChange={(next) => pick(next)}
              label="平台"
              options={[
                ["", "全部平台"],
                ...[...new Set(d.samples.map((s) => s.channel))].map(
                  (c): Option => [c, c],
                ),
              ]}
            />
          </label>
          <label>
            市场
            <FieldSelect
              value={market}
              onValueChange={(next) => area(next)}
              label="市场"
              options={[
                ["", "全部市场"],
                ...[...new Set(d.samples.map((s) => s.market))].map(
                  (c): Option => [c, c.toUpperCase()],
                ),
              ]}
            />
          </label>
          <label>
            来源
            <FieldSelect
              value={source}
              onValueChange={(next) => setSource(next)}
              label="来源"
              options={[
                ["", "全部采样"],
                ["manual", "手动"],
                ["api", "自动"],
              ]}
            />
          </label>
          <label>
            对比网站
            <FieldSelect
              value={domain}
              onValueChange={(next) => focus(next)}
              label="对比网站"
              options={[
                ["", "全部已关注竞品"],
                ...all.domains.map((x): Option => [
                  x.host,
                  x.host + (x.tracked ? " · 已关注" : ""),
                ]),
              ]}
            />
          </label>
          <Button
            variant="outline"
            disabled={!result.evidence.length}
            className="control"
            onClick={() =>
              download("引用证据-" + a.end, [
                [
                  "日期",
                  "平台",
                  "市场",
                  "来源",
                  "问题",
                  "目标",
                  "本店被引用",
                  "外部来源",
                ],
                ...result.evidence.flatMap((x) =>
                  x.links.map((url) => [
                    x.day,
                    x.channel,
                    x.market,
                    x.source,
                    x.question,
                    x.target,
                    x.ours ? "是" : "否",
                    url,
                  ]),
                ),
              ])
            }
          >
            导出引用证据
          </Button>
        </div>
        <div className="ins-cards">
          {[
            ["有效回答", result.valid],
            ["本店引用率", rate(result.hits)],
            ["共同引用", result.both],
            ["仅对方被引用", result.missed],
            ["已排除", result.excluded],
          ].map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
        <p>
          按有效回答统计，每个网站在同一回答只计一次。本店按域名判断，提及名称不算引用。共同引用和仅对方被引用按所选网站计算。未出现概览、失败和不完整回答排除。
        </p>
        {!a.demo && (
          <p>
            沿用
            <a className="link" href="#research">
              搜索研究
            </a>
            中的竞品名单，也可选择其他引用来源进行单次对比。
            <a className="link" href="#monitor">
              管理监测问题
            </a>
          </p>
        )}
      </div>
      {!result.valid && (
        <p className="card ins-box">
          没有可用的回答，请检查筛选条件和采样记录。
          {demosEnabled && !a.demo && (
            <a className="link" href="/heyice/competition">
              查看 HeyIce 模拟案例
            </a>
          )}
        </p>
      )}
      <div className="ins-split">
        <section className="card ins-box">
          <h3>网站引用率</h3>
          <p>
            本店 · {result.hits} / {result.valid}
          </p>
          {result.domains.slice(0, limit).map((x) => (
            <button
              key={x.host}
              className="ins-article"
              aria-pressed={domain === x.host}
              onClick={() => focus(x.host === domain ? "" : x.host)}
            >
              {x.host}
              <small>
                {x.tracked ? "已关注竞品" : "其他来源"} · {x.count} 次 ·{" "}
                {rate(x.count)}
              </small>
              <span className="ins-bar" aria-hidden>
                <i style={{ width: rate(x.count) }} />
              </span>
            </button>
          ))}
        </section>
        <section className="card ins-box">
          <h3>内容缺口 · {result.gaps.length}</h3>
          <p>
            以下回答引用了对方，未引用本店。优先查看重复出现的问题，核实内容后创建任务。
          </p>
          {!result.gaps.length && <p>当前对比范围暂无缺口证据。</p>}
          {result.gaps.slice(0, limit).map((g, i) => (
            <div key={i} className="ins-gap">
              <strong>{g.question}</strong>
              <p>
                {g.channel} · {g.market.toUpperCase()} · {g.count} 次 ·{" "}
                {[...g.domains].join("、")}
              </p>
              <small>监测目标 {g.target}</small>
              <details>
                <summary>查看对方来源 · {g.links.size}</summary>
                {[...g.links].map((u) => (
                  <a
                    key={u}
                    className="link"
                    href={u}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {u}
                  </a>
                ))}
              </details>
              <button
                className="link"
                onClick={() =>
                  a.task(
                    "补充买家问题 · " + g.question,
                    g.target,
                    [
                      g.question,
                      g.channel + " · " + g.market,
                      a.start + " 至 " + a.end,
                      "对方独有引用 " + g.count + " 次",
                      "核实产品事实，补齐买家决策所需的依据，更新后复测。",
                      ...[...g.links].slice(0, 10),
                    ].join("\n"),
                  )
                }
              >
                {a.demo ? "预览优化任务" : "创建优化任务"}
              </button>
            </div>
          ))}
        </section>
      </div>
      <details className="card ins-box">
        <summary>高频外部页面 · {result.pages.length}</summary>
        {result.pages.slice(0, limit).map((p) => (
          <div className="ins-line" key={p.url}>
            <a
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              className="link"
            >
              {p.url}
            </a>
            <span>
              {p.count} 条回答 · {p.questions.size} 个问题
            </span>
          </div>
        ))}
      </details>
      <details className="card ins-box">
        <summary>引用明细 · {result.evidence.length}</summary>
        {result.evidence.slice(0, limit).map((x, i) => (
          <div className="ins-gap" key={i}>
            <strong>{x.question}</strong>
            <p>
              {x.day} · {x.market} · {x.channel} ·{" "}
              {x.source === "manual" ? "手动" : "自动"} ·{" "}
              {x.ours ? "共同引用" : "仅对方被引用"}
            </p>
            {x.links.map((u) => (
              <a
                className="link"
                key={u}
                href={u}
                target="_blank"
                rel="noopener noreferrer"
              >
                {u}
              </a>
            ))}
          </div>
        ))}
      </details>
      {Math.max(
        result.evidence.length,
        result.pages.length,
        result.domains.length,
        result.gaps.length,
      ) > limit && (
        <Button
          variant="outline"
          className="control"
          onClick={() => more(limit + 25)}
        >
          显示更多记录
        </Button>
      )}
    </>
  );
}
