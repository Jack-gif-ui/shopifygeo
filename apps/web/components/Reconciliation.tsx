"use client";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useConfirm } from "./Confirmation";
import { useState } from "react";
import { Download, CalendarDays, RefreshCw } from "lucide-react";
import { download } from "@/lib/csv";
import { kinds, recent, type Kind } from "@/lib/traffic";
import { coverage, ranges, reconcile, sources } from "@/lib/reconciliation";
import type { TrafficReport } from "@/lib/server/traffic";

type Props = {
  report: TrafficReport;
  busy: boolean;
  ready: boolean;
  run: (action: string, fields?: object) => Promise<void>;
};
const format = (v: number | null) =>
  v == null ? "—" : v.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
const span = ({ from, to }: { from: string; to: string }) =>
  from === to ? from : from + " 至 " + to;
const group = (days: string[]) => ranges(days).map(span).join("、");

export function Reconciliation({ report: r, busy, ready, run }: Props) {
  const ask = useConfirm();
  const [kind, pick] = useState<Kind>(
    r.site || !r.property ? "overall" : "ga4",
  );
  const c = coverage(r, kind);
  const end = recent().end;
  const gaps = ranges(c.missing.filter((d) => d <= end));
  const cards = kinds.map((k) => coverage(r, k));
  return (
    <section className="card service-settings recon">
      <h2>Google 数据核对</h2>
      <p>日报截至 3 天前。选择数据源，查看缺失日期或对比 Google 后台数字。</p>
      <div className="tr-flex recon-period">
        <strong>
          <CalendarDays size={16} aria-hidden="true" />
          {r.start} 至 {r.end}
        </strong>
        <div className="period-options" role="group" aria-label="核对周期">
          {[7, 14, 28].map((n) => (
            <button
              key={n}
              type="button"
              className="link"
              disabled={busy}
              aria-pressed={r.dates.length === n && r.end === end}
              onClick={() => run("read", recent(new Date(), n))}
            >
              近 {n} 天
            </button>
          ))}
        </div>
        <Button
          variant="outline"
          type="button"
          className="control"
          disabled={busy}
          onClick={() => run("read")}
        >
          <RefreshCw size={14} aria-hidden="true" /> 重读本地数据
        </Button>
      </div>
      <div className="recon-cards" role="group" aria-label="选择核对数据源">
        {cards.map((s) => (
          <button
            type="button"
            disabled={busy}
            aria-pressed={kind === s.kind}
            key={s.kind}
            onClick={() => pick(s.kind)}
          >
            <strong>{sources[s.kind]}</strong>
            <span>
              {s.property ? s.count + " / " + s.days.length + " 天" : "未绑定"}
            </span>
            {s.property && (
              <span className="coverage-strip" aria-hidden="true">
                {s.days.map(({ day, row, limited, empty }) => (
                  <i
                    key={day}
                    data-state={
                      !row ? "missing" : limited || empty ? "check" : "ok"
                    }
                  />
                ))}
              </span>
            )}
            <small>
              {!s.property
                ? {
                    overall: "网页搜索点击与曝光",
                    generativeAi: "AI 搜索点击与曝光",
                    ga4: "访问会话与购买收入",
                  }[s.kind]
                : s.reason ||
                  (s.kind === "ga4" && !s.currency ? "请核对币种" : "日报齐全")}
            </small>
          </button>
        ))}
      </div>
      {cards.some((s) => s.property) && (
        <div className="coverage-key">
          <span>每格代表一天</span>
          <span>已同步</span>
          <span>待核实</span>
          <span>缺失</span>
        </div>
      )}
      {c.csv && <p>已找到整期 CSV。它不计入逐日覆盖或本次差异核对。</p>}
      {!c.property ? (
        <div className="check-empty">
          <div>
            <strong>
              {kind === "ga4" ? "尚未绑定 GA4 媒体资源" : "尚未绑定 GSC 站点"}
            </strong>
            <p>连接后可检查日报是否齐全，并核对全店或单个页面的数据。</p>
          </div>
          <a className="control" href="#sources">
            前往数据连接
          </a>
        </div>
      ) : (
        <>
          <p>
            主域名 {r.origin}
            {c.property !== r.origin &&
              c.property !== r.origin + "/" &&
              " · 资源 " + c.property}
            {kind !== "ga4" || c.count > 0
              ? " · " + (c.zone || "时区缺失或不一致")
              : ""}
            {kind === "ga4" &&
              c.count > 0 &&
              " · " + (c.currency || "币种缺失或不一致")}
          </p>
          {c.empty.length > 0 && (
            <p>
              已查询但无明细　{group(c.empty)}
              。请核对域名、资源和当日流量，空结果不计为零。
            </p>
          )}
          {c.limited.length > 0 && (
            <p>数据受限　{group(c.limited)}。请核对抽样、阈值或合并行提示。</p>
          )}
          {c.missing.length > 0 && (
            <div className="recon-gaps">
              <strong>缺失日报</strong>
              {gaps.map((g) => (
                <div key={g.from} className="tr-flex">
                  <span>{span(g)}</span>
                  {ready && (
                    <button
                      type="button"
                      disabled={busy || r.running}
                      className="link"
                      onClick={async () => {
                        if (
                          await ask(
                            "从 Google 补齐 " +
                              sources[kind] +
                              " 的 " +
                              span(g) +
                              " 日报？仅写入缺失日期。",
                          )
                        )
                          void run("fillGap", {
                            ...g,
                            kind,
                            property: c.property,
                            origin: r.origin,
                            confirm: true,
                          });
                      }}
                    >
                      补齐此段
                    </button>
                  )}
                </div>
              ))}
              {!ready && <span>完成 Google 授权后可按日期补齐。</span>}
            </div>
          )}
          <CrossCheck
            key={JSON.stringify([r.start, r.end, kind, c.property, r.origin])}
            report={r}
            kind={kind}
            busy={busy}
          />
        </>
      )}
    </section>
  );
}

function CrossCheck({
  report: r,
  kind,
  busy,
}: {
  report: TrafficReport;
  kind: Kind;
  busy: boolean;
}) {
  const [saved, setResult] = useState<{
    snapshot: TrafficReport;
    data: ReturnType<typeof reconcile>;
  }>();
  const result = saved?.snapshot === r ? saved.data : undefined;
  const [invalid, setInvalid] = useState("");
  const c = coverage(r, kind);
  const ga = kind === "ga4";
  const base = reconcile(r, kind, "", []);
  function exportCsv() {
    if (!result) return;
    download("数据核对-" + kind + "-" + r.end, [
      [
        "主域名",
        "数据源",
        "资源",
        "起始日",
        "截止日",
        "时区",
        "币种",
        "范围",
        "指标",
        "工作台已记录",
        "Google 后台",
        "差值",
        "差异率 (%)",
        "状态",
        "缺失日期",
        "无明细日期",
        "受限日期",
      ],
      ...result.metrics.map((m) => [
        r.origin,
        sources[kind],
        c.property ?? "",
        r.start,
        r.end,
        c.zone,
        c.currency,
        result.target || "全店",
        m.label,
        m.local ?? "",
        m.external ?? "",
        m.delta ?? "",
        m.rate == null ? "" : Number(m.rate.toFixed(2)),
        m.reason ||
          (m.external == null ? "未填写" : m.delta === 0 ? "一致" : "有差异"),
        group(c.missing),
        group(c.empty),
        group(c.limited),
      ]),
    ]);
  }
  return (
    <form
      method="post"
      aria-label="核对 Google 后台数字"
      autoComplete="off"
      onInput={() => {
        setResult(undefined);
        setInvalid("");
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const values = ["a", "b"].map((name) => String(data.get(name) ?? ""));
        try {
          const next = reconcile(
            r,
            kind,
            String(data.get("url") ?? ""),
            values,
          );
          setResult({ snapshot: r, data: next });
        } catch (error) {
          const message = error instanceof Error ? error.message : "";
          const name = message.includes(base.metrics[0].label)
            ? "a"
            : message.includes(base.metrics[1].label)
              ? "b"
              : "url";
          setInvalid(name);
          e.currentTarget
            .querySelector<HTMLInputElement>("#recon-" + name)
            ?.focus();
        }
      }}
    >
      <fieldset disabled={busy}>
        <legend>核对 Google 后台数字</legend>
        <p id="recon-help">
          {ga
            ? "按本店主机名筛选，使用落地页、会话来源和媒介汇总。购买收入按资源币种核对。"
            : "按本店主域名筛选网页明细并求和。" +
              (kind === "overall"
                ? "网页搜索已包含 AI 搜索。"
                : "仅核对 AI 搜索范围。")}{" "}
          输入相同日期的后台数字，可只填一项。数字仅用于本页，差值为工作台减去后台。
        </p>
        <label htmlFor="recon-url">页面网址（留空核对全店）</label>
        <Input
          className="w-auto max-w-full"
          id="recon-url"
          spellCheck={false}
          type="url"
          name="url"
          maxLength={4096}
          placeholder={r.origin + "/products/…"}
          aria-invalid={invalid === "url"}
          aria-describedby={
            invalid === "url" ? "recon-url-error" : "recon-help"
          }
          onInvalid={() => setInvalid("url")}
        />
        {invalid === "url" && (
          <span id="recon-url-error" role="alert">
            请输入当前店铺主域名下的完整网址。
          </span>
        )}
        <div className="recon-values">
          {base.metrics.map((m, i) => {
            const money = ga && i === 1,
              name = i === 0 ? "a" : "b";
            return (
              <div key={name}>
                <label htmlFor={"recon-" + name}>
                  {m.label}
                  {money && c.currency && "（" + c.currency + "）"}
                </label>
                <Input
                  className="w-auto max-w-full"
                  id={"recon-" + name}
                  type="number"
                  name={name}
                  inputMode={money ? "decimal" : "numeric"}
                  step={money ? "0.01" : "1"}
                  min={money ? -90071992547409 : 0}
                  max={money ? 90071992547409 : 9007199254740991}
                  placeholder="Google 后台数值"
                  aria-invalid={invalid === name}
                  aria-describedby={
                    invalid === name ? "recon-error-" + name : "recon-help"
                  }
                  onInvalid={(e) => {
                    if (
                      e.currentTarget.form?.querySelector(":invalid") ===
                      e.currentTarget
                    )
                      setInvalid(name);
                  }}
                />
                {invalid === name && (
                  <span role="alert" id={"recon-error-" + name}>
                    {money ? "请输入金额，最多两位小数。" : "请输入非负整数。"}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="tr-flex">
          <Button className="primary" type="submit">
            核对差异
          </Button>
          <button
            className="link"
            type="reset"
            onClick={() => {
              setResult(undefined);
              setInvalid("");
            }}
          >
            清空
          </button>
          {result && (
            <Button
              variant="outline"
              className="control"
              type="button"
              onClick={exportCsv}
            >
              <Download size={15} />
              导出核对 CSV
            </Button>
          )}
        </div>
      </fieldset>
      <div role="status">
        {result && (
          <>
            <p>
              {result.target || "全店"} · {sources[kind]} · {r.start} 至 {r.end}
            </p>
            {result.metrics.map((m) => (
              <div className="recon-result" key={m.label}>
                <strong>{m.label}</strong>
                <span>
                  工作台{m.reason && m.local != null ? "已记录" : ""}{" "}
                  {format(m.local)}
                </span>
                <span>后台 {format(m.external)}</span>
                <b>
                  {m.reason ||
                    (m.delta === null
                      ? "未填写"
                      : m.delta === 0
                        ? "一致"
                        : "差值 " +
                          format(m.delta) +
                          (m.rate === null
                            ? ""
                            : "（" + format(m.rate) + "%）"))}
                </b>
              </div>
            ))}
            {result.metrics.some((m) => m.delta != null && m.delta !== 0) && (
              <p>
                请核对日期、资源、页面筛选及归一化后的网址。工作台会去除 UTM
                等追踪参数，保留商品变体参数。
              </p>
            )}
          </>
        )}
      </div>
    </form>
  );
}
