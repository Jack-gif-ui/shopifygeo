import Papa from "papaparse";
export type SearchRow = { url: string; clicks: number; impressions: number };
export function parseGsc(input: string): SearchRow[] {
  const { data, errors } = Papa.parse<string[]>(input.replace(/^\uFEFF/, ""), {
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", "\t", ";"],
  });
  if (errors.length || data.length < 2)
    throw Error("无法读取表格，请选择 UTF-8 编码的 GSC 网页 CSV。");
  const headers = data[0].map((s) => s.trim().toLowerCase());
  const find = (names: string[]) => headers.findIndex((h) => names.includes(h));
  const page = find([
    "top pages",
    "page",
    "pages",
    "url",
    "热门网页",
    "排名靠前的网页",
    "网页",
    "页面",
    "最热门的网页",
    "熱門網頁",
  ]);
  const clicks = find(["clicks", "点击次数", "点击量", "點擊次數"]);
  const impressions = find([
    "impressions",
    "展示次数",
    "曝光次数",
    "曝光量",
    "曝光次數",
  ]);
  if (Math.min(page, clicks, impressions) < 0)
    throw Error("需要网页、点击次数、展示次数三列，请选择 Pages.csv。");
  const urls = new Set<string>();
  const count = (str: string, line: number) => {
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(str?.trim() ?? ""))
      throw Error("第 " + line + " 行的次数格式不正确");
    const n = Number(str.replaceAll(",", ""));
    if (!Number.isSafeInteger(n)) throw Error("数值超出范围");
    return n;
  };
  return data.slice(1).map((r, i) => {
    let u: URL;
    try {
      u = new URL(r[page]);
    } catch {
      throw Error("第 " + (i + 2) + " 行的 URL 无效");
    }
    if (!["https:", "http:"].includes(u.protocol) || u.username || u.password)
      throw Error("仅支持公开 HTTP(S) 页面地址");
    u.hash = "";
    if (urls.has(u.href)) throw Error("网页重复，请使用按页面汇总的报表。");
    urls.add(u.href);
    return {
      url: u.href,
      clicks: count(r[clicks], i + 2),
      impressions: count(r[impressions], i + 2),
    };
  });
}
export function download(name: string, rows: (number | string)[][]) {
  const csv = Papa.unparse(rows, { escapeFormulae: true });
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
