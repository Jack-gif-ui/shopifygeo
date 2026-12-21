import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useState } from "react";
import { Upload, RefreshCw, Store, Download, Files } from "lucide-react";
import { download, parseGsc, type SearchRow } from "@/lib/csv";
import { type Catalog } from "@/lib/shopify";
import { fmt, ratio } from "@/lib/metrics";
export function Sources({
  shopId,
  connected,
  onConnect,
  catalog,
  store,
  rows,
  setRows,
}: {
  shopId?: string;
  connected?: boolean;
  onConnect?: () => void;
  catalog: Catalog | null;
  store: (data: Catalog | null) => void;
  rows: SearchRow[];
  setRows: (rows: SearchRow[]) => void;
}) {
  const [error, fail] = useState(""),
    [gError, gFail] = useState(""),
    [loading, busy] = useState(false);
  const [term, setTerm] = useState("");
  async function connect() {
    if (!shopId) {
      location.assign("/");
      return;
    }
    if (shopId && !connected) {
      onConnect?.();
      return;
    }
    busy(true);
    fail("");
    try {
      const res = await fetch("/api/shopify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: shopId }),
      });
      const data = await res.json();
      if (!res.ok) fail(data.error);
      else store(data);
    } catch {
      fail("网络请求失败。");
    } finally {
      busy(false);
    }
  }
  async function read(file?: File) {
    if (!file) return;
    gFail("");
    try {
      if (file.size > 5 * 1024 * 1024) throw Error("请选择小于 5 MB 的文件。");
      setRows(parseGsc(await file.text()));
      setTerm("");
    } catch (e) {
      gFail(e instanceof Error ? e.message : "文件导入失败。");
    }
  }
  const pages = catalog ? [...catalog.articles, ...catalog.products] : [];
  const matches = new Map(
    pages.filter((p) => p.url).map((p) => [p.url, p.title]),
  );
  const list = rows.length
    ? rows.map((r) => ({ ...r, title: matches.get(r.url) ?? "—" }))
    : pages.map((p) => ({ ...p, clicks: null, impressions: null }));
  const filtered = list.filter((r) =>
    (r.title + r.url).toLowerCase().includes(term.toLowerCase()),
  );
  const clicks = rows.reduce((n, r) => n + r.clicks, 0),
    impressions = rows.reduce((n, r) => n + r.impressions, 0);
  return (
    <>
      <div className="two">
        <section className="card inner">
          <h2>
            <Store size={20} aria-hidden="true" />
            Shopify · 只读预览
          </h2>
          <p>
            {catalog
              ? catalog.name + " · " + catalog.domain
              : !shopId
                ? "登录并选择已授权的店铺，可预览 Shopify 商品和博客。"
                : connected
                  ? "读取最新商品与博客文章，查看标题和页面网址。"
                  : "当前店铺尚未授权，请先授权 Shopify。"}
          </p>
          {catalog && (
            <p>
              已返回 {catalog.products.length} 件商品、{catalog.articles.length}{" "}
              篇文章。{catalog.hasMore ? "仅显示各自的前 50 条记录。" : ""}
            </p>
          )}
          <div className="actions">
            <button
              className={shopId ? "primary" : "control"}
              disabled={loading}
              onClick={connect}
            >
              <RefreshCw size={15} aria-hidden="true" />
              {loading
                ? "读取中…"
                : catalog
                  ? "重新读取"
                  : !shopId
                    ? "登录工作台"
                    : connected
                      ? "读取店铺"
                      : "授权 Shopify"}
            </button>
            {catalog && (
              <button className="link" onClick={() => store(null)}>
                清空预览
              </button>
            )}
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </section>
        <section className="card inner">
          <h2>
            <img src="/google-color.svg" alt="" width="18" height="18" />
            Search Console · CSV
          </h2>
          <p>
            {rows.length
              ? "已导入 " + fmt(rows.length) + " 条网页记录，仅在浏览器内解析。"
              : "导入 GSC 网页报表 Pages.csv（最多 5 MB），查看点击与曝光。"}
          </p>
          <div className="actions">
            <label className="control upload">
              <Upload size={16} aria-hidden="true" />
              导入网页报表
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  void read(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {rows.length > 0 && (
              <button className="link" onClick={() => setRows([])}>
                清空报表
              </button>
            )}
          </div>
          {gError && (
            <p role="alert" className="error">
              {gError}
            </p>
          )}
        </section>
      </div>
      {rows.length > 0 && (
        <div className="metrics">
          {[
            ["报表点击量", fmt(clicks)],
            ["报表曝光量", fmt(impressions)],
            ["点击率", ratio(clicks, impressions)],
            [
              "匹配店铺页面",
              catalog
                ? fmt(rows.filter((r) => matches.has(r.url)).length)
                : "—",
            ],
          ].map(([title, value]) => (
            <div className="card channel" key={title}>
              {title}
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      )}
      <section className="card inner preview-results">
        <header>
          <h2>
            {rows.length ? "GSC 原始报表" : "店铺目录"}
            <small>{filtered.length}</small>
          </h2>
          {rows.length > 0 && (
            <Button
              variant="outline"
              className="control"
              onClick={() =>
                download("shopifygeo-gsc", [
                  ["URL", "Shopify title", "Clicks", "Impressions"],
                  ...filtered.map((r) => [
                    r.url,
                    r.title,
                    r.clicks ?? "",
                    r.impressions ?? "",
                  ]),
                ])
              }
            >
              <Download size={16} aria-hidden="true" />
              导出匹配结果
            </Button>
          )}
        </header>
        {list.length ? (
          <>
            <p>
              当前数据仅在此页预览，与演示指标分开。未匹配或没有公开链接的项目显示为「—」。
            </p>
            <Input
              className="field"
              type="search"
              aria-label="筛选预览"
              value={term}
              name="preview-search"
              autoComplete="off"
              spellCheck={false}
              placeholder="按网址或标题筛选，例如 /products/…"
              onChange={(e) => setTerm(e.target.value)}
            />
            {!filtered.length && (
              <p role="status">没有匹配的页面，请更换关键词或清空筛选。</p>
            )}
            <div className="scroll">
              <table className="import-table">
                <caption className="sr-only">店铺与报表匹配结果</caption>
                <thead>
                  <tr>
                    {["URL", "Shopify 标题", "点击", "曝光", "CTR"].map((c) => (
                      <th scope="col" key={c}>
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 200).map((r, i) => (
                    <tr key={i}>
                      <th scope="row">{r.url || "—"}</th>
                      <td>{r.title}</td>
                      <td>{r.clicks === null ? "—" : fmt(r.clicks)}</td>
                      <td>
                        {r.impressions === null ? "—" : fmt(r.impressions)}
                      </td>
                      <td>
                        {r.clicks === null
                          ? "—"
                          : ratio(r.clicks, r.impressions)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filtered.length > 200 && (
              <p>仅预览前 200 行，导出包含全部筛选结果。</p>
            )}
          </>
        ) : (
          <p className="empty">
            {shopId && <Files size={30} aria-hidden="true" />}
            {catalog
              ? "当前店铺暂无可预览的商品或文章。"
              : "读取 Shopify 店铺或导入一份 GSC 网页报表后，数据会显示在这里。"}
          </p>
        )}
      </section>
    </>
  );
}
