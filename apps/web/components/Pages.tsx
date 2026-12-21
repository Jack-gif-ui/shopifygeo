import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  ArrowDown,
  ArrowUp,
  Search,
  ShoppingBag,
  FileText,
  Layers3,
  ChevronRight,
} from "lucide-react";
import { type Row, kind, fmt, money, platforms, ratio } from "@/lib/metrics";
import { Provider } from "./Overview";
export function PageIcon({ path }: { path: string }) {
  const type = kind(path);
  return (
    <span
      className={
        "pageicon " +
        (type === "商品" ? "item" : type === "商品系列" ? "collection" : "")
      }
    >
      {type === "商品" ? (
        <ShoppingBag size={17} />
      ) : type === "商品系列" ? (
        <Layers3 size={17} />
      ) : (
        <FileText size={17} />
      )}
    </span>
  );
}
type SortKey = "clicks" | "aiImpressions" | "cites" | "revenue" | "impressions";
export function Pages({
  rows,
  detail,
  more,
  geo = false,
  provider = -1,
  selectProvider,
}: {
  rows: Row[];
  detail: (r: Row) => void;
  more?: () => void;
  geo?: boolean;
  provider?: number;
  selectProvider?: (id: number) => void;
}) {
  const [term, search] = useState(""),
    [sort, setSort] = useState<SortKey>(geo ? "cites" : "clicks"),
    [desc, descending] = useState(true),
    [filter, setFilter] = useState("全部");
  function get(r: Row, k: SortKey) {
    return k === "cites" && provider >= 0 ? r.sources[provider] : r[k];
  }
  const data = rows
    .filter(
      (r) =>
        (filter === "全部" || kind(r.path) === filter) &&
        [r.title, r.url, r.question]
          .join(" ")
          .toLowerCase()
          .includes(term.toLowerCase()),
    )
    .sort((a, b) => (get(b, sort) - get(a, sort)) * (desc ? 1 : -1));
  const columns: [SortKey, string][] = geo
    ? [
        ["cites", "引用次数"],
        ["aiImpressions", "AI 搜索曝光"],
      ]
    : [
        ...(more ? [] : [["impressions", "搜索曝光"] as [SortKey, string]]),
        ["clicks", "搜索点击"],
        ["aiImpressions", "AI 搜索曝光"],
        ["cites", "AI 引用"],
        ["revenue", "关联销售额"],
      ];
  return (
    <section className="card pages">
      <header>
        <h2>
          {more ? "热门页面" : geo ? "采样问题与引用页面" : "店铺页面"}
          {!more && <small>{data.length}</small>}
        </h2>
        {more ? (
          <button className="link" onClick={more}>
            查看全部 <ArrowRight size={14} />
          </button>
        ) : (
          <label className="searchbox">
            <Search size={16} />
            <Input
              className="h-auto w-44 border-0 p-0 focus-visible:ring-0"
              type="search"
              aria-label="筛选页面"
              placeholder="搜索标题、URL 或问题"
              value={term}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        )}
      </header>
      {!more && (
        <div className="pills">
          {geo
            ? ["全部", ...platforms].map((t, i) => (
                <button
                  key={t}
                  aria-pressed={provider === i - 1}
                  onClick={() => selectProvider?.(i - 1)}
                >
                  {i === 0 ? t : <Provider index={i - 1} />}
                </button>
              ))
            : ["全部", "博客文章", "商品系列", "商品"].map((t) => (
                <button
                  key={t}
                  aria-pressed={filter === t}
                  onClick={() => setFilter(t)}
                >
                  {t}
                </button>
              ))}
        </div>
      )}
      <div className="scroll">
        <table>
          <caption className="sr-only">按页面查看搜索、引用与收入表现</caption>
          <thead>
            <tr>
              <th scope="col">
                {geo ? "采样问题 / 来源 URL" : "页面标题 / URL"}
              </th>
              {columns.map(([k, title]) => (
                <th
                  scope="col"
                  key={k}
                  aria-sort={
                    sort === k ? (desc ? "descending" : "ascending") : "none"
                  }
                >
                  <button
                    onClick={() => {
                      descending(k === sort ? !desc : true);
                      setSort(k);
                    }}
                  >
                    {title}
                    {sort !== k ? (
                      <ArrowUpDown size={12} />
                    ) : desc ? (
                      <ArrowDown size={13} />
                    ) : (
                      <ArrowUp size={13} />
                    )}
                  </button>
                </th>
              ))}
              <th scope="col">
                <span className="sr-only">详情</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.slice(0, more ? 5 : undefined).map((r) => (
              <tr key={r.url}>
                <th scope="row">
                  <button className="page-link" onClick={() => detail(r)}>
                    <PageIcon path={r.path} />
                    <span className="page-title">
                      <b>{geo ? r.question : r.title}</b>
                      <span>{r.path}</span>
                    </span>
                  </button>
                </th>
                {columns.map(([k]) => (
                  <td key={k}>
                    {k === "revenue" ? money(r[k]) : fmt(get(r, k))}
                  </td>
                ))}
                <td>
                  <button
                    className="chev"
                    aria-label={"查看 " + r.title}
                    onClick={() => detail(r)}
                  >
                    <ChevronRight size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!data.length && (
        <p className="empty">没有找到匹配页面，请调整搜索或筛选条件。</p>
      )}
    </section>
  );
}
export function Detail({ row, plan }: { row: Row; plan: () => void }) {
  return (
    <>
      <h3>{row.title}</h3>
      <p className="url">{row.url}</p>
      <div className="stats">
        {[
          ["搜索点击", fmt(row.clicks)],
          ["搜索 CTR", ratio(row.clicks, row.impressions)],
          ["AI 搜索曝光", fmt(row.aiImpressions)],
          ["AI 搜索点击", fmt(row.aiClicks)],
          ["AI 引用次数", fmt(row.cites)],
          ["关联销售额", money(row.revenue)],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <h3>模拟采样问题</h3>
      <p>{row.question}</p>
      {row.sources.map((n, i) => (
        <div className="summary-line" key={i}>
          <Provider index={i} />
          <b>{n} 次引用</b>
        </div>
      ))}
      <p>
        AI 搜索曝光与点击来自模拟的 GSC
        汇总。各渠道的采样引用单独统计，收入按落地页会话关联。
      </p>
      <Button className="primary full" onClick={plan}>
        为此页面创建优化任务
      </Button>
    </>
  );
}
