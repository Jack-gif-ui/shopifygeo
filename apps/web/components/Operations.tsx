"use client";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { Switch } from "./ui/switch";
import { FieldSelect } from "./FieldSelect";
import { useEffect, useState } from "react";
import { Bell, CalendarRange, ArrowRight } from "lucide-react";
import {
  defaults,
  limits,
  toggles,
  numberText,
  type Rules,
  type Digest,
  type Week,
} from "@/lib/operations";
import { shift } from "@/lib/traffic";
import { measureNames } from "@/lib/follow-up";
import type { Task } from "./Plan";
import type { reminders, inspectTask } from "@/lib/server/follow-up";

async function send<T>(
  id: string,
  action: string,
  params: Record<string, unknown> = {},
): Promise<T> {
  const res = await fetch("/api/operations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, action, ...params }),
  });
  const payload = await res.json();
  if (!res.ok) throw Error(payload.error || "无法读取本店记录");
  return payload.data;
}
const message = (e: unknown) =>
  e instanceof Error && !(e instanceof TypeError || e instanceof SyntaxError)
    ? e.message
    : "请检查连接后重试。";
const checks = [
  ["search", ["clickDrop", "minClicks"]],
  ["sales", ["revenueDrop", "minRevenue"]],
  ["conversion", ["sessions"]],
  ["ai", ["misses"]],
  ["sync", ["gap"]],
  ["rank", []],
  ["audit", []],
] as const;
const remindersOnHome = ["recovery", "weekly", "review"] as const;

export function AlertSettings({ id }: { id: string }) {
  const [dirty, mark] = useState(false);
  const [rules, set] = useState<Rules>(),
    [busy, wait] = useState(false),
    [notice, tell] = useState("");
  useEffect(() => {
    let alive = true;
    send<Rules>(id, "settings")
      .then((r) => {
        if (alive) set(r);
      })
      .catch((e) => {
        if (alive) tell(message(e));
      });
    return () => {
      alive = false;
    };
  }, [id]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const toggle = (key: keyof typeof toggles) => (
    <label className="rule-toggle" key={key}>
      <Switch
        name={key}
        id={"alert-" + key}
        defaultChecked={rules?.[key]}
        onCheckedChange={() => {
          mark(true);
          tell("");
        }}
      />
      {toggles[key]}
    </label>
  );
  return (
    <section className="card service-settings ops rule-settings">
      <h2>经营预警与通知偏好</h2>
      <p>每天及 Google 同步后检查一次。关闭规则后，下次检查时清除对应预警。</p>
      {rules && (
        <form
          autoComplete="off"
          onChange={() => {
            mark(true);
            tell("");
          }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const data = new FormData(e.currentTarget),
              next = { ...defaults };
            for (const k of Object.keys(limits) as (keyof typeof limits)[])
              next[k] = Number(data.get(k));
            for (const k of Object.keys(toggles) as (keyof typeof toggles)[])
              next[k] = data.has(k);
            wait(true);
            tell("");
            try {
              set(await send<Rules>(id, "configure", { rules: next }));
              mark(false);
              tell("规则已保存，下次检查时生效。");
            } catch (e) {
              tell(message(e));
            } finally {
              wait(false);
            }
          }}
        >
          <fieldset disabled={busy}>
            <legend>预警规则</legend>
            <p>点击和收入按连续两个 7 天周期对比。关闭的规则会保留阈值。</p>
            {checks.map(([key, fields]) => (
              <div className="rule-line" key={key}>
                {toggle(key)}
                {fields.map((k) => {
                  const [title, min, max] = limits[k];
                  return (
                    <label
                      className="rule-limit"
                      key={k}
                      htmlFor={"alert-" + k}
                    >
                      {title}
                      <Input
                        type="number"
                        inputMode="numeric"
                        className="field"
                        name={k}
                        id={"alert-" + k}
                        min={min}
                        max={max}
                        step={1}
                        required
                        defaultValue={rules[k]}
                      />
                    </label>
                  );
                })}
              </div>
            ))}
          </fieldset>
          <fieldset disabled={busy}>
            <legend>首页提醒</legend>
            <div className="rule-home">{remindersOnHome.map(toggle)}</div>
          </fieldset>
          <div className="save-rules">
            <Button className="primary" disabled={busy}>
              {busy ? "正在保存…" : "保存预警设置"}
            </Button>
            <span role="status" aria-live="polite">
              {notice || (dirty ? "有未保存的修改" : "仅在工作台内提醒")}
            </span>
          </div>
        </form>
      )}
      {!rules && <p role="status">{notice || "正在读取预警规则…"}</p>}
    </section>
  );
}
type Entry = { title: string; url: string; proof: string; action: string };
type Create = (task: Task) => void;
function Evidence({
  row,
  create,
  period,
}: {
  row: Entry;
  create?: Create;
  period: string;
}) {
  const [mock, show] = useState(false);
  const body = [period, row.proof, "建议操作", row.action].join("\n");
  return (
    <div className="ops-evidence">
      <b>{row.title}</b>
      {row.url && <small>{row.url}</small>}
      <p>{row.proof}</p>
      <p>{row.action}</p>
      <button
        className="link"
        onClick={() =>
          create
            ? create({
                id: crypto.randomUUID(),
                url: row.url.length <= 2048 ? row.url : "",
                title: row.title.slice(0, 200),
                body,
                state: "待处理",
              })
            : show(!mock)
        }
      >
        {create ? "创建优化任务" : mock ? "收起模拟草稿" : "预览模拟任务"}{" "}
        <ArrowRight size={14} />
      </button>
      {mock && <p className="ops-note">{body}</p>}
    </div>
  );
}
function Report({ week: w, create }: { week: Week; create?: Create }) {
  const period = w.start + " 至 " + w.end;
  const highlights = w.metrics
    .slice(0, 3)
    .flatMap(({ name, value, before }) => {
      if (value == null || before == null || before <= 0) return [];
      const change = (100 * (value - before)) / before;
      return [
        name.split(" ")[0] +
          (change === 0
            ? "持平"
            : (change > 0 ? "增长" : "下降") +
              numberText(Math.abs(change)) +
              "%"),
      ];
    });
  return (
    <div className="ops-report">
      <h3>{period}</h3>
      <p className="ops-note">
        {highlights.length
          ? "较上周，" + highlights.join("，") + "。"
          : "本周缺少可计算环比的指标，建议先核对两周的数据覆盖。"}
        {w.actions[0] ? " 建议先检查 " + w.actions[0].title + "。" : ""}
      </p>
      <p>
        上期 {w.from} 至 {shift(w.start, -1)} · {w.coverage.gsc}（GSC） · GA4{" "}
        {w.coverage.commerce}
      </p>
      <div className="ops-metrics">
        {w.metrics.map(({ name, value, before }) => (
          <div key={name}>
            <span>{name}</span>
            <b>{value == null ? "—" : numberText(value)}</b>
            <small>
              上期 {before == null ? "—" : numberText(before)}{" "}
              {value != null &&
              before != null &&
              before > 0 &&
              name !== "引用命中页面"
                ? " · " +
                  (value > before ? "+" : "") +
                  numberText((100 * (value - before)) / before) +
                  "%"
                : ""}
            </small>
          </div>
        ))}
      </div>
      <p>
        有效页面采样 {w.valid} 次，上期 {w.old} 次。相比上期新增命中页面{" "}
        {w.newPages ?? "—"}。样本构成可能变化。
      </p>
      <h3>
        优先事项 · 共 {w.total} 条建议，{w.urgent} 条 P1
      </h3>
      {w.total > w.actions.length && (
        <p>列出优先级最高的 {w.actions.length} 条。</p>
      )}
      {w.actions.length ? (
        w.actions.map((a) => (
          <Evidence key={a.url} row={a} create={create} period={period} />
        ))
      ) : (
        <p>现有数据没有触发建议。</p>
      )}
    </div>
  );
}
type Result = { digest: Digest | null; rules: Rules; count: number };
async function demo(): Promise<Result> {
  const { demoInputs } = await import("@/lib/suggestions-demo");
  const { weekly, weekEnd, check } = await import("@/lib/operations");
  const data = await demoInputs(7),
    end = weekEnd(data.dates.end);
  const weeks = await Promise.all(
    [end, shift(end, -7)].map(async (date) =>
      weekly(await demoInputs(7, date)),
    ),
  );
  return {
    digest: {
      at: data.today + "T12:00:00Z",
      incidents: check(data, defaults, []),
      weeks,
    },
    rules: defaults,
    count: 0,
  };
}
export function Operations({ id, create }: { id?: string; create?: Create }) {
  const [result, set] = useState<Result>(),
    [loading, wait] = useState(true),
    [error, fail] = useState(""),
    [attempt, refresh] = useState(0),
    [index, pick] = useState(0);
  useEffect(() => {
    let alive = true;
    wait(true);
    fail("");
    (id ? send<Result>(id, attempt ? "refresh" : "read") : demo())
      .then((d) => {
        if (alive) {
          set(d);
          pick(0);
        }
      })
      .catch((e) => {
        if (alive) {
          set(undefined);
          fail(message(e));
        }
      })
      .finally(() => {
        if (alive) wait(false);
      });
    return () => {
      alive = false;
    };
  }, [id, attempt]);
  if (!result?.digest && !loading && !error) return null;
  const d = result?.digest,
    r = result?.rules,
    week = d?.weeks[index],
    active = d?.incidents.filter((a) => !a.resolved) ?? [],
    restored = d?.incidents.filter((a) => a.resolved) ?? [];
  return (
    <section className="ops ops-box" aria-label="经营提醒与周报">
      <div className="ops-bar">
        <h2>
          <Bell size={17} />
          经营提醒
        </h2>
        {d && <small>检查于 {d.at.slice(0, 16).replace("T", " ")} UTC</small>}
        {id && (
          <a className="link" href="#alerts">
            预警设置
          </a>
        )}
        <button
          className="link"
          disabled={loading}
          onClick={() => refresh(attempt + 1)}
        >
          重新检查
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">检查已保存的记录…</p>}
      {d && r && (
        <>
          {result.count > 0 && (
            <a className="ops-due" href="#reviews">
              有 {result.count} 项优化到期复查 <ArrowRight size={15} />
            </a>
          )}
          <div className="ops-list">
            <details>
              <summary>
                异常预警 <strong>{active.length}</strong>{" "}
                {r.recovery && restored.length > 0
                  ? " · 已恢复 " + restored.length
                  : ""}
              </summary>
              <p>
                最近七天与前七天对比，报表截至 {shift(d.at.slice(0, 10), -3)}
                。技术审计、关键词与 AI 采样使用近 30 天记录。
              </p>
              {active.length === 0 && (
                <p>现有记录未触发预警。请同时检查数据覆盖。</p>
              )}
              {active.map((a) => (
                <div className="ops-incident" key={a.key}>
                  <small>
                    {a.pending ? "证据不足，待复核" : "首次发现 " + a.since} ·
                    最近确认 {a.seen}
                  </small>
                  <Evidence row={a} create={create} period={a.seen} />
                </div>
              ))}
              {r.recovery &&
                restored.map((a) => (
                  <p className="ops-good" key={a.key}>
                    {a.resolved} 已恢复 · {a.title} {a.url}
                  </p>
                ))}
            </details>
            {week && (
              <details>
                <summary>
                  经营周报 {r.weekly && <span> · 截至 {d.weeks[0].end}</span>}
                </summary>
                <label htmlFor="op-week">选择自然周</label>
                <FieldSelect
                  className="w-full"
                  id="op-week"
                  value={index}
                  onValueChange={(next) => pick(Number(next))}
                  options={d.weeks.map((w, i) => [i, w.start + " 至 " + w.end])}
                />
                <Report key={week.end} week={week} create={create} />
              </details>
            )}
          </div>
        </>
      )}
    </section>
  );
}
type List = Awaited<ReturnType<typeof reminders>>;
type Detail = Awaited<ReturnType<typeof inspectTask>>;
export function Reviews({ id }: { id: string }) {
  const [list, set] = useState<List>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [detail, view] = useState<Detail>(),
    [selected, pick] = useState("");
  useEffect(() => {
    let alive = true;
    send<List>(id, "reviews")
      .then((d) => {
        if (alive) set(d);
      })
      .catch((e) => {
        if (alive) fail(message(e));
      });
    return () => {
      alive = false;
    };
  }, [id]);
  async function inspect(taskId: string, size: number, ack = false) {
    wait(true);
    fail("");
    pick(taskId);
    view(undefined);
    try {
      const data = await send<Detail>(id, ack ? "reviewed" : "detail", {
        taskId,
        size,
      });
      view(data);
      if (ack) set(await send<List>(id, "reviews"));
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="ops ops-box" aria-label="任务效果复查">
      <h2>
        <CalendarRange size={18} />
        优化效果复查
      </h2>
      <p>
        完成任务时保存截至前三天的基准。完成次日起观察 7、14、28
        天，报表延迟预留 3 天。各项变化仅供复核。
      </p>
      {error && <p role="alert">{error}</p>}
      {!list && !error && <p role="status">正在读取复查计划…</p>}
      {list?.length === 0 && (
        <p>暂无复查计划。请将关联本店网址的任务标为已完成。</p>
      )}
      {list?.map((t) => (
        <article key={t.id}>
          <h3>{t.title}</h3>
          <small>
            {t.day} 完成 · {t.url}
          </small>
          <div className="ops-bar">
            {t.checks.map((c) => (
              <Button
                variant="outline"
                className="control"
                disabled={busy}
                aria-pressed={
                  selected === t.id && detail?.check.size === c.size
                }
                key={c.size}
                onClick={() => inspect(t.id, c.size)}
              >
                第 {c.size} 天 · {c.day} ·{" "}
                {c.done
                  ? "已复查"
                  : c.complete
                    ? "待复查"
                    : c.due
                      ? "等待报表"
                      : "观察中"}
              </Button>
            ))}
          </div>
          {selected === t.id && detail && (
            <>
              <p>
                基准 {detail.before.start} 至 {detail.before.end} · 观察{" "}
                {shift(t.day, 1)} 至 {detail.check.day}
              </p>
              <p>
                本页记录天数 · GSC {detail.before.google} →{" "}
                {detail.after?.google ?? "—"}，GA4 {detail.before.ga} →{" "}
                {detail.after?.ga ?? "—"}。有效采样 {detail.before.valid} →{" "}
                {detail.after?.valid ?? "—"} 次。
              </p>
              {!detail.after ? (
                <p>
                  预计 {detail.check.ready} 可复查。以下为完成当天保存的基准。
                </p>
              ) : (
                <p>
                  Google
                  按完整天数比较。引用比较要求两期采样组合与次数一致。排名变化不足
                  0.5 位、其余变化不足 5% 记为无明显变化。
                </p>
              )}
              <div className="ops-metrics">
                {(
                  Object.keys(measureNames) as (keyof typeof measureNames)[]
                ).map((k) => {
                  const a = detail.before.values[k],
                    b = detail.after?.values[k],
                    row = detail.rows?.find((v) => v.key === k);
                  return (
                    <div key={k}>
                      <span>{measureNames[k]}</span>
                      <b>
                        {a == null
                          ? "—"
                          : (k === "revenue"
                              ? detail.before.currency + " "
                              : "") + numberText(a)}{" "}
                        →{" "}
                        {b == null
                          ? "—"
                          : (k === "revenue"
                              ? detail.after?.currency + " "
                              : "") + numberText(b)}
                      </b>
                      <small>
                        {row?.label ?? "观察中"}{" "}
                        {row?.change != null
                          ? (row.change > 0 ? "+" : "") +
                            numberText(row.change) +
                            (k === "rank" ? " 位" : "%")
                          : ""}
                      </small>
                    </div>
                  );
                })}
              </div>
              {detail.check.complete && !detail.check.done && (
                <Button
                  className="primary"
                  disabled={busy}
                  onClick={() => inspect(t.id, detail.check.size, true)}
                >
                  标为已复查
                </Button>
              )}
            </>
          )}
        </article>
      ))}
    </section>
  );
}
