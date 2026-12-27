import { demosEnabled } from "@/lib/demos";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { useConfirm } from "./Confirmation";
import { FieldSelect, type Option } from "./FieldSelect";
import { useMemo, useState } from "react";
import { download } from "@/lib/csv";
import {
  tiers,
  tier,
  advice,
  header,
  roi,
  type Budget,
  type ValueBoard,
} from "@/lib/value";
import type { Actions } from "./Insights";

const fmt = (v: number | null) =>
  v === null ? "—" : v.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
type Row = ValueBoard["rows"][number];
function Costs({
  r,
  currency,
  actions,
}: {
  r: Row;
  currency: string;
  actions: Actions;
}) {
  const [b, change] = useState<Budget>(
    r.budget ?? {
      ai: 0,
      editor: 0,
      images: 0,
      other: 0,
      margin: 50,
      currency: currency || "USD",
    },
  );
  const v = roi(b, r.revenue, currency);
  return (
    <details className="card ins-box">
      <summary>制作成本与预计回报 · {r.budget ? "已录入" : "待录入"}</summary>
      <p>
        本期 GA4 落地页收入 × 毛利率，扣除完整制作成本后计算
        ROI。导入的订单归因单列。成本按文章保存，切换周期不会分摊。
      </p>
      <form
        aria-label="文章成本"
        onSubmit={(e) => {
          e.preventDefault();
          void actions.save({ action: "cost", gid: r.gid, budget: b });
        }}
      >
        <fieldset disabled={actions.busy}>
          <legend>成本明细</legend>
          <div className="ins-flex">
            {(["ai", "editor", "images", "other", "margin"] as const).map(
              (k, i) => (
                <label key={k}>
                  {
                    [
                      "AI 生成",
                      "人工编辑",
                      "图片制作",
                      "其他费用",
                      "毛利率 (%)",
                    ][i]
                  }
                  <Input
                    className="w-auto max-w-full"
                    type="number"
                    name={k}
                    min="0"
                    max={k === "margin" ? 100 : 10000000}
                    required
                    step="0.01"
                    defaultValue={b[k]}
                    onChange={(e) =>
                      change({ ...b, [k]: e.target.valueAsNumber })
                    }
                  />
                </label>
              ),
            )}
            <label>
              成本币种
              <Input
                className="w-auto max-w-full"
                required
                name="currency"
                pattern="[A-Z]{3}"
                maxLength={3}
                value={b.currency}
                onChange={(e) =>
                  change({ ...b, currency: e.target.value.toUpperCase() })
                }
              />
            </label>
            {!actions.demo && <Button className="primary">保存成本</Button>}
          </div>
        </fieldset>
        <output>
          {Number.isFinite(v.cost) && Number.isFinite(b.margin)
            ? "总成本 " +
              b.currency +
              " " +
              fmt(v.cost) +
              " · 预计毛利 " +
              fmt(v.profit) +
              " · ROI " +
              (v.roi === null ? "—" : fmt(v.roi) + "%")
            : "请填写完整成本"}
          {currency && currency !== b.currency && " · 币种不同，暂停比较"}
        </output>
      </form>
    </details>
  );
}
export default function Business({
  data: d,
  actions: a,
}: {
  data: ValueBoard & { version: string };
  actions: Actions;
}) {
  const ask = useConfirm();
  const [selected, pick] = useState(""),
    [target, reverse] = useState(""),
    [segment, group] = useState(-1),
    [traffic, change] = useState(100),
    [rate, setRate] = useState(1),
    [search, find] = useState("");
  const [file, selectFile] = useState<File>(),
    [error, fail] = useState("");
  const products = useMemo(
    () =>
      new Map(
        d.rows.flatMap((r) =>
          r.targets
            .filter((p) => p.kind === "商品")
            .map((p) => [p.url, p.title] as const),
        ),
      ),
    [d],
  );
  const bucket = (r: Row) => tier(r, traffic, rate);
  const rows = d.rows.filter(
    (r) =>
      (!target || r.targets.some((p) => p.url === target)) &&
      (r.title + " " + r.url).toLowerCase().includes(search.toLowerCase()),
  );
  const filtered = rows.filter((r) => segment === -1 || segment === bucket(r));
  const [page, move] = useState(0);
  const shown = filtered.slice(page * 20, page * 20 + 20);
  const r = shown.find((x) => x.gid === selected) ?? shown[0];
  function exportRows() {
    download("文章价值-" + a.end, [
      [
        "开始",
        "结束",
        "文章",
        "网址",
        "分组",
        "曝光",
        "点击",
        "会话",
        "AI 会话",
        "购买会话率 %",
        "GA4 币种",
        "落地收入",
        "路径币种",
        "直接收入",
        "辅助收入",
        "成本币种",
        "制作成本",
        "预计毛利",
        "ROI %",
      ],
      ...filtered.map((x) => {
        const v = x.budget && roi(x.budget, x.revenue, d.currency);
        return [
          a.start,
          a.end,
          x.title,
          x.url,
          tiers[bucket(x)],
          x.impressions ?? "",
          x.clicks ?? "",
          x.sessions ?? "",
          x.ai ?? "",
          x.rate ?? "",
          d.currency,
          x.revenue ?? "",
          d.unit,
          x.trail?.direct ?? "",
          x.trail?.assisted ?? "",
          x.budget?.currency ?? "",
          v?.cost ?? "",
          v?.profit ?? "",
          v?.roi ?? "",
        ];
      }),
    ]);
  }
  if (!d.rows.length)
    return (
      <div className="card ins-box">
        <h3>尚无已发布文章</h3>
        <p>
          请在页面诊断同步 Shopify
          目录。已发布文章会自动解析商品、系列和其他站内链接。
        </p>
        <a className="link" href="#catalog">
          前往页面诊断
        </a>
        {demosEnabled && (
          <>
            {" "}
            ·{" "}
            <a className="link" href="/heyice/value">
              查看 HeyIce 模拟案例
            </a>
          </>
        )}
      </div>
    );
  return (
    <>
      <div className="card ins-box">
        <div className="ins-flex">
          <strong>
            GSC {d.gsc}/{d.days} 天 · GA4 {d.ga}/{d.days} 天 {d.zone}{" "}
            {d.currency}
          </strong>
          <button
            className="link"
            disabled={!filtered.length}
            onClick={exportRows}
          >
            导出文章 CSV
          </button>
        </div>
        <p>
          Google 数据按落地页统计，缺失记录显示 —。
          {!d.complete &&
            "GA4 日报不完整、时区不一致或受限，暂不计算分组和回报。"}{" "}
          少于 10 次会话暂不分组。
        </p>
        <div className="ins-flex">
          <label>
            筛选文章
            <Input
              className="w-auto max-w-full"
              type="search"
              value={search}
              placeholder="标题或网址"
              onChange={(e) => {
                find(e.target.value);
                move(0);
              }}
            />
          </label>
          <label>
            按商品反查
            <FieldSelect
              value={target}
              onValueChange={(next) => {
                reverse(next);
                move(0);
                group(-1);
              }}
              label="按商品反查"
              options={[
                ["", "全部关联商品"],
                ...[...products].map(([url, title]): Option => [url, title]),
              ]}
            />
          </label>
          <label>
            高流量会话数
            <Input
              className="w-auto max-w-full"
              type="number"
              min="10"
              defaultValue={traffic}
              required
              onBlur={(e) => {
                if (!e.target.validity.valid) e.target.value = String(traffic);
              }}
              onChange={(e) => {
                if (e.target.validity.valid) change(Number(e.target.value));
                move(0);
              }}
            />
          </label>
          <label>
            高转化率 (%)
            <Input
              className="w-auto max-w-full"
              type="number"
              min="0"
              max="100"
              step="0.1"
              defaultValue={rate}
              required
              onBlur={(e) => {
                if (!e.target.validity.valid) e.target.value = String(rate);
              }}
              onChange={(e) => {
                if (e.target.validity.valid) setRate(Number(e.target.value));
                move(0);
              }}
            />
          </label>
        </div>
        <div className="ins-cards">
          {tiers.map((t, i) => (
            <button
              key={t}
              aria-pressed={i === segment}
              onClick={() => {
                group(i === segment ? -1 : i);
                move(0);
              }}
            >
              <span>{t}</span>
              <strong>{rows.filter((x) => bucket(x) === i).length}</strong>
            </button>
          ))}
        </div>
      </div>
      {!a.demo && (
        <details className="card ins-box">
          <summary>
            导入商品路径 · {d.imports ? d.imports + " 条记录" : "待接入"}
          </summary>
          <p>
            先用匿名会话和订单代号整理本期数据。每行一个会话的文章与商品组合，cart
            用 0 或 1，每笔订单仅归给一条路径。direct 代表直接，assist
            代表辅助。无订单时留空订单、金额和归因。请勿填写个人信息。
          </p>
          <div className="ins-flex">
            <button
              className="link"
              onClick={() =>
                download("路径模板-" + a.start + "-" + a.end, [header])
              }
            >
              下载 CSV 模板
            </button>
            <label>
              选择 CSV
              <input
                type="file"
                accept=".csv"
                onChange={(e) => {
                  selectFile(e.target.files?.[0]);
                  fail("");
                }}
              />
            </label>
            <Button
              variant="outline"
              className="control"
              disabled={a.busy || !file}
              onClick={async () => {
                if (!file || file.size > 1500000)
                  return fail("文件不能超过 1.5 MB。");
                if (
                  !(await ask(
                    "导入 " +
                      a.start +
                      " 至 " +
                      a.end +
                      " 的路径记录，替换本店同周期导入结果？",
                  ))
                )
                  return;
                try {
                  await a.save({
                    action: "import",
                    confirm: true,
                    version: d.version,
                    csv: await file.text(),
                  });
                } catch {
                  fail("无法读取文件。");
                }
              }}
            >
              导入当前周期
            </Button>
            {d.imports > 0 && (
              <button
                className="link"
                disabled={a.busy}
                onClick={async () => {
                  if (await ask("确认清除本店当前周期的路径汇总？"))
                    void a.save({
                      action: "clear",
                      version: d.version,
                      confirm: true,
                    });
                }}
              >
                清除本期导入
              </button>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
        </details>
      )}
      <div className="ins-split">
        <section className="card ins-box">
          <h3>文章列表 · {filtered.length}</h3>
          {shown.map((x) => (
            <button
              className="ins-article"
              key={x.gid}
              aria-pressed={x === r}
              onClick={() => pick(x.gid)}
            >
              {x.title}
              <small>
                {tiers[bucket(x)]} · {fmt(x.sessions)} 次会话
              </small>
            </button>
          ))}
          {!r && <p>无匹配文章，请调整筛选条件。</p>}
          {filtered.length > 20 && (
            <div className="ins-flex">
              <button
                className="link"
                disabled={!page}
                onClick={() => {
                  move(page - 1);
                  pick(filtered[(page - 1) * 20].gid);
                }}
              >
                上一页
              </button>
              <button
                className="link"
                disabled={page * 20 + 20 >= filtered.length}
                onClick={() => {
                  move(page + 1);
                  pick(filtered[(page + 1) * 20].gid);
                }}
              >
                下一页
              </button>
            </div>
          )}
        </section>
        {r && (
          <div className="ins">
            <section className="card ins-box">
              <h3>{r.title}</h3>
              <small>{r.url}</small>
              <div className="ins-cards">
                {[
                  ["搜索曝光", r.impressions],
                  ["搜索点击", r.clicks],
                  ["落地会话", r.sessions],
                  ["AI 来源会话", r.ai],
                  ["购买会话率", r.rate === null ? null : fmt(r.rate) + "%"],
                  ["落地收入 " + d.currency, r.revenue],
                ].map(([name, v]) => (
                  <div key={name}>
                    <span>{name}</span>
                    <strong>{typeof v === "string" ? v : fmt(v)}</strong>
                  </div>
                ))}
              </div>
              <p>{advice[bucket(r)]}</p>
              <button
                className="link"
                onClick={() =>
                  a.task(
                    "优化 " + r.title,
                    r.url,
                    [
                      a.start + " 至 " + a.end,
                      tiers[bucket(r)],
                      "落地会话 " + fmt(r.sessions),
                      "购买会话率 " +
                        (r.rate == null ? "—" : fmt(r.rate) + "%"),
                      advice[bucket(r)],
                    ].join("\n"),
                  )
                }
              >
                {a.demo ? "预览优化任务" : "创建优化任务"}
              </button>
            </section>
            <section className="card ins-box">
              <h3>文章到商品 · {r.targets.length} 个关联页面</h3>
              {!r.parsed && <p>尚未解析正文，请重新同步 Shopify 目录。</p>}
              {r.trail ? (
                <>
                  {(["sessions", "carts", "buyers"] as const).map((key, i) => {
                    const count = r.trail![key];
                    const percent = (100 * count) / r.trail!.sessions;
                    return (
                      <div className="ins-stage" key={key}>
                        <span>{["点击商品", "加购", "购买"][i]}</span>
                        <span className="ins-bar" aria-hidden="true">
                          <i style={{ width: percent + "%" }} />
                        </span>
                        <span>
                          {fmt(count)} 个会话 · {fmt(percent)}%
                        </span>
                      </div>
                    );
                  })}
                  <small>
                    按点击商品的会话去重。加购和购买占比均以点击会话为基数。
                  </small>
                  <p>
                    直接收入 {d.unit} {fmt(r.trail.direct)} · 辅助收入 {d.unit}{" "}
                    {fmt(r.trail.assisted)} · 与 GA4 落地收入分开核算
                  </p>
                </>
              ) : (
                <p>
                  本期没有该文章的商品路径记录。链接本身不能证明点击或购买。
                </p>
              )}
              {r.targets.map((p) => (
                <div className="ins-line" key={p.url}>
                  <span>
                    {p.kind} · {p.title}
                    {!p.linked && "（仅路径记录）"}
                  </span>
                  {p.stats && (
                    <small>
                      {p.stats.clicks} 次点击 · {p.stats.carts} 个加购会话 ·{" "}
                      {p.stats.orders} 笔订单 · {d.unit}{" "}
                      {fmt(p.stats.direct + p.stats.assisted)}
                    </small>
                  )}
                  {p.kind === "商品" && (
                    <button
                      className="link"
                      onClick={() => {
                        reverse(p.url);
                        group(-1);
                        find("");
                        move(0);
                      }}
                    >
                      反查文章
                    </button>
                  )}
                </div>
              ))}
            </section>
            <Costs key={r.gid} r={r} currency={d.currency} actions={a} />
          </div>
        )}
      </div>
    </>
  );
}
