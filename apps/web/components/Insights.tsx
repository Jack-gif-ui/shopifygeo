"use client";
import { Button } from "./ui/button";
import { DateField } from "./DateField";
import { useState, useEffect } from "react";
import { recent, shift } from "@/lib/traffic";
import { demoValue, demoCompetition, demoEnd } from "@/lib/insights-demo";
import type { ValueBoard } from "@/lib/value";
import type { Competition } from "@/lib/competition";
import type { Task } from "./Plan";
import Business from "./Business";
import Rivals from "./Rivals";

export type Actions = {
  demo: boolean;
  start: string;
  end: string;
  busy: boolean;
  task: (title: string, url: string, body: string) => void;
  save: (fields: Record<string, unknown>) => Promise<void>;
};
type Board = (ValueBoard & { version: string }) | Competition;
async function request(input: object, signal?: AbortSignal) {
  const res = await fetch("/api/insights", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });
  const obj = await res.json();
  if (!res.ok) throw Error(obj.error || "请求失败");
  return obj;
}
export default function Insights({
  id,
  mode,
  onTask,
}: {
  id?: string;
  mode: "competition" | "value";
  onTask?: (t: Task) => void;
}) {
  const Heading = id ? "h2" : "h1";
  const demo = !id,
    value = mode === "value";
  const max = demo
    ? demoEnd
    : value
      ? recent().end
      : new Date().toISOString().slice(0, 10);
  const [days, choose] = useState(28),
    [end, date] = useState(max),
    [data, set] = useState<Board>(),
    [busy, wait] = useState(true),
    [error, fail] = useState(""),
    [note, tell] = useState(""),
    [refresh, reload] = useState(0);
  const start = shift(end, 1 - days);
  useEffect(() => {
    const c = new AbortController();
    wait(true);
    fail("");
    set(undefined);
    tell("");
    const load = async () =>
      demo
        ? value
          ? demoValue(days)
          : demoCompetition(days)
        : await request({ id, action: mode, days, end }, c.signal);
    load()
      .then((d) => {
        if (!c.signal.aborted) set(d);
      })
      .catch((e) => {
        if (!c.signal.aborted) fail(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) wait(false);
      });
    return () => c.abort();
  }, [mode, id, days, end, refresh]);
  const actions: Actions = {
    demo,
    start,
    end,
    busy,
    task: (title, url, body) => {
      if (!onTask) {
        tell("模拟任务 · " + title + " ｜ " + body);
        return;
      }
      onTask({
        id: crypto.randomUUID(),
        title: title.slice(0, 200),
        url: url.length <= 2048 ? url : "",
        body: body.slice(0, 100000),
        state: "待处理",
      });
    },
    save: async (fields) => {
      if (busy || !id || !data) return;
      wait(true);
      fail("");
      tell("");
      try {
        await request({ id, days, end, origin: data.origin, ...fields });
        tell("已保存到当前店铺。");
        set(await request({ id, action: mode, days, end }));
      } catch (e) {
        fail(e instanceof Error ? e.message : "操作失败。");
      } finally {
        wait(false);
      }
    },
  };
  return (
    <section className="ins" aria-label={value ? "商业价值" : "引用竞争"}>
      <header className="ins-head">
        <div>
          <Heading>{value ? "内容商业价值" : "AI 引用竞争"}</Heading>
          <p>
            {demo ? "HeyIce · 模拟数据 · " : ""}
            {start} 至 {end} · {value ? "按报告日" : "按 UTC 采样日"}
          </p>
        </div>
        <div className="ins-flex">
          {[7, 14, 28].map((n) => (
            <Button
              variant="outline"
              className="control"
              type="button"
              key={n}
              disabled={busy}
              aria-pressed={days === n}
              onClick={() => choose(n)}
            >
              {n} 天
            </Button>
          ))}
          {!demo && (
            <form
              className="ins-flex"
              aria-label="设置截止日"
              onSubmit={(e) => {
                e.preventDefault();
                date(String(new FormData(e.currentTarget).get("end")));
                reload((n) => n + 1);
              }}
            >
              <label>
                截止日{" "}
                <DateField
                  label="截止日"
                  disabled={busy}
                  name="end"
                  defaultValue={end}
                  max={max}
                  min="2000-01-01"
                />
              </label>
              <Button variant="outline" className="control" disabled={busy}>
                查看
              </Button>
            </form>
          )}
        </div>
      </header>
      {busy && <p role="status">正在处理…</p>}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {note && (
        <p role="status" className="notice good">
          {note}
        </p>
      )}
      {data &&
        ("rows" in data ? (
          <Business key={start} data={data} actions={actions} />
        ) : (
          <Rivals data={data} actions={actions} />
        ))}
    </section>
  );
}
