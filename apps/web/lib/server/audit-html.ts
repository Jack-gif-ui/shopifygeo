import { parse, type DefaultTreeAdapterTypes } from "parse5";
import { canonical, safeLink } from "../monitor";
import type { HTMLFacts } from "../audit";
type Node = DefaultTreeAdapterTypes.Node;
function absolute(base: string, raw: string) {
  if (!raw.trim()) return "";
  try {
    const url = safeLink(new URL(raw, base).href);
    return url ? canonical(url) : "";
  } catch {
    return "";
  }
}
function directives(raw: string) {
  const out: string[] = [];
  let include = true;
  for (let part of raw.toLowerCase().split(",")) {
    const scoped = part.match(/^\s*([\w-]+)\s*:/);
    if (scoped) {
      include = ["googlebot", "*"].includes(scoped[1]);
      part = part.slice(scoped[0].length);
    }
    if (include) out.push(...part.trim().split(/\s+/));
  }
  return out;
}
export function extract(url: string, html: string, header = ""): HTMLFacts {
  const stack: Node[] = [parse(html)],
    links: string[] = [],
    canon: string[] = [],
    types = new Set<string>(),
    rules = directives(header);
  let base = "",
    title = "",
    description = "",
    h1 = 0,
    invalidJson = 0;
  while (stack.length) {
    const n = stack.pop()!;
    if ("childNodes" in n)
      for (let i = n.childNodes.length - 1; i >= 0; i--)
        stack.push(n.childNodes[i]);
    if (!("tagName" in n)) continue;
    const attr = (k: string) =>
      n.attrs.find((a) => a.name === k)?.value.trim() ?? "";
    const text = () =>
      n.childNodes
        .map((c) => ("value" in c ? c.value : ""))
        .join("")
        .trim();
    if (n.tagName === "base" && !base) base = absolute(url, attr("href"));
    if (n.tagName === "title" && !title) title = text().slice(0, 300);
    if (n.tagName === "h1") h1++;
    if (n.tagName === "meta") {
      const name = attr("name").toLowerCase();
      if (name === "description") description = attr("content").slice(0, 400);
      if (name === "robots" || name === "googlebot")
        rules.push(...directives(attr("content")));
    }
    if (
      n.tagName === "link" &&
      attr("rel").toLowerCase().split(/\s+/).includes("canonical")
    )
      canon.push(attr("href"));
    if (n.tagName === "a" && attr("href")) links.push(attr("href"));
    if (
      n.tagName === "script" &&
      attr("type").toLowerCase().split(";")[0].trim() === "application/ld+json"
    ) {
      try {
        const values: unknown[] = [JSON.parse(text())];
        while (values.length) {
          const v = values.pop();
          if (Array.isArray(v)) {
            for (const item of v) values.push(item);
          } else if (v && typeof v === "object") {
            const item = v as Record<string, unknown>,
              t = item["@type"];
            for (const value of Array.isArray(t) ? t : [t])
              if (typeof value === "string" && types.size < 40)
                types.add(
                  value.replace(/^https?:\/\/schema\.org\//, "").slice(0, 80),
                );
            if ("@graph" in item) values.push(item["@graph"]);
          }
        }
      } catch {
        invalidJson++;
      }
    }
  }
  const out = new Set<string>(),
    origin = new URL(url).origin;
  for (const link of links) {
    const u = absolute(base || url, link);
    if (u && new URL(u).origin === origin && u !== url) out.add(u);
  }
  return {
    title,
    description,
    h1,
    canonicals: canon
      .slice(0, 3)
      .map((c) => absolute(base || url, c) || "无效地址"),
    noindex: rules.includes("noindex") || rules.includes("none"),
    nofollow: rules.includes("nofollow") || rules.includes("none"),
    types: [...types],
    invalidJson,
    out: [...out],
  };
}
