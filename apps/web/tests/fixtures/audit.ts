import { catalogFixture } from "./catalog";
import { graph, type Board, type Page, type Run } from "../../lib/audit";
import { extract } from "../../lib/server/audit-html";
export function auditFixture(): Board {
  const { products, domain, ideas } = catalogFixture();
  const origin = "https://" + domain;
  const catalog = [
    {
      title: "Catalog QA · Hip Hop Jewelry & Custom Pendants",
      url: origin + "/",
      kind: "首页",
    },
    {
      title: "Iced Out Chains",
      url: origin + "/collections/chains",
      kind: "系列",
    },
    ...products.map((p) => ({ title: p.title, url: p.url, kind: "商品" })),
    ...ideas.map((v, i) => ({
      title: v.title,
      url:
        origin +
        "/blogs/style/" +
        [
          "cuban-link-vs-tennis-chain",
          "chain-length",
          "custom-initial-pendant",
        ][i],
      kind: "博客文章",
    })),
  ];
  function snapshot(old: boolean): Run {
    const at = old ? "2026-12-09T02:12:00Z" : "2026-12-16T02:12:00Z";
    const links = [
      [1, 5],
      [2, 3, 6],
      [3, 5],
      [1, 6],
      [7],
      [2, 3, 6],
      [2, 3],
      [4],
    ];
    if (old) links[1].push(4);
    const pages = catalog.map((v, i): Page => {
      const type =
        i === 3
          ? "WebPage"
          : v.kind === "商品"
            ? "Product"
            : i >= 5
              ? "BlogPosting"
              : i === 0
                ? "WebSite"
                : "CollectionPage";
      const html =
        "<title>" +
        v.title +
        "</title>" +
        (i === 4 || (old && i === 1)
          ? '<meta name="robots" content="noindex">'
          : "") +
        (i === 6 || (old && i === 5)
          ? ""
          : '<meta name="description" content="Catalog QA style notes">') +
        '<link rel="canonical" href="' +
        catalog[i === 6 ? 5 : i].url +
        '"><h1>' +
        v.title +
        "</h1>" +
        '<script type="application/ld+json">' +
        (i === 7 ? "{missing" : JSON.stringify({ "@type": type })) +
        "</script>" +
        links[i]
          .map((j) => '<a href="' + catalog[j].url + '">View</a>')
          .join("");
      return {
        ...v,
        facts: extract(v.url, html),
        status: 200,
        robotBlocked: false,
        failure: "",
        redirect: "",
        depth: null,
        incoming: [],
        ...(i === 4 || i === 2
          ? {
              inspection: {
                at,
                site: origin + "/",
                googleCanonical: v.url,
                lastCrawl: at,
                verdict: i === 4 ? "NEUTRAL" : "PASS",
                coverage: i === 4 ? "已被 noindex 排除" : "已编入索引",
              },
            }
          : {}),
      };
    });
    graph(pages);
    return {
      pages,
      robots: "模拟 robots.txt",
      batch: 1,
      total: pages.length,
      id: old ? "previous" : "latest",
      at,
    };
  }
  return {
    origin,
    count: catalog.length - 1,
    connected: true,
    google: false,
    runs: [snapshot(false), snapshot(true)],
  };
}
