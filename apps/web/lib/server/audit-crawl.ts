import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { isIP } from "node:net";
import { setTimeout as pause } from "node:timers/promises";
import ipaddr from "ipaddr.js";
import robotsParser from "robots-parser";
import { graph, type Page, type Target } from "../audit";
import { safeLink, canonical } from "../monitor";
import { extract } from "./audit-html";
export class AuditError extends Error {}
const agent = "ShopifyGEO";
export function publicAddress(ip: string) {
  if (!ipaddr.isValid(ip)) return false;
  const addr = ipaddr.parse(ip);
  return (
    addr.kind() === "ipv4" &&
    addr.range() === "unicast" &&
    !ip.startsWith("192.0.0.") &&
    !ip.startsWith("192.88.99.")
  );
}
export function validOrigin(origin: string) {
  try {
    const u = new URL(origin);
    return (
      u.protocol === "https:" &&
      u.origin === origin &&
      !u.port &&
      u.hostname.includes(".") &&
      !isIP(u.hostname) &&
      /^[a-z0-9.-]+$/.test(u.hostname)
    );
  } catch {
    return false;
  }
}
export function targets(origin: string, pages: Target[]) {
  if (!validOrigin(origin)) return [];
  const seen = new Set<string>();
  const out: Target[] = [];
  for (const p of pages) {
    if (!safeLink(p.url)) continue;
    const u = new URL(p.url);
    if (
      u.origin !== origin ||
      u.search ||
      u.hash ||
      (u.pathname.includes("%") && /%(?:2f|5c|00)/i.test(u.pathname)) ||
      !/^\/(?:products|collections)\/[^/]+$|^\/blogs\/[^/]+\/[^/]+$/.test(
        u.pathname,
      )
    )
      continue;
    const url = canonical(u.href);
    if (!seen.has(url)) {
      seen.add(url);
      out.push({ ...p, url });
    }
  }
  return out;
}
type Reply = {
  status: number;
  body: string;
  contentType: string;
  rules?: string;
  location?: string;
};
type Reader = (url: string) => Promise<Reply>;
export async function reader(origin: string): Promise<Reader> {
  if (!validOrigin(origin)) throw new AuditError("仅支持已同步的 HTTPS 店面。");
  const host = new URL(origin).hostname;
  const addresses = await lookup(host, { family: 4, all: true });
  if (!addresses.length || addresses.some((a) => !publicAddress(a.address)))
    throw new AuditError("店面未解析到可用公网 IPv4。");
  const ip = addresses[0].address;
  return async (url: string) => {
    const u = new URL(url);
    if (u.origin !== origin || u.username || u.password)
      throw new AuditError("无效的店面网址。");
    return new Promise<Reply>((resolve, reject) => {
      const req = get(
        {
          hostname: ip,
          servername: host,
          path: u.pathname,
          agent: false,
          signal: AbortSignal.timeout(6000),
          headers: {
            Host: host,
            "User-Agent": agent + "/0.9",
            "Accept-Encoding": "identity",
            Accept: "text/html, text/plain",
          },
        },
        (res) => {
          const status = res.statusCode ?? 0,
            contentType = res.headers["content-type"] ?? "";
          const done = (body: string) =>
            resolve({
              body,
              status,
              contentType,
              rules: res.headers["x-robots-tag"]?.toString(),
              location: res.headers.location,
            });
          res.on("error", reject);
          if (status !== 200) {
            done("");
            res.destroy();
            return;
          }
          const chunks: Buffer[] = [];
          let bytes = 0;
          res.on("data", (chunk: Buffer) => {
            bytes += chunk.length;
            if (bytes > 2 * 1024 * 1024) {
              reject(Error("size"));
              res.destroy();
              return;
            }
            chunks.push(chunk);
          });
          res.on("end", () => done(Buffer.concat(chunks).toString("utf8")));
        },
      );
      req.on("error", reject);
    });
  };
}
export async function crawl(
  origin: string,
  list: Target[],
  read: Reader,
  delay = 350,
) {
  const robotsUrl = origin + "/robots.txt";
  const reply = await read(robotsUrl);
  if (
    ![200, 404, 410].includes(reply.status) ||
    (reply.status === 200 &&
      (!/^text\/plain/i.test(reply.contentType) || /^\s*</.test(reply.body)))
  )
    throw new AuditError("robots.txt 无法确认，本次暂停抓取。");
  const policy = robotsParser(robotsUrl, reply.body),
    interval = Math.max(delay, (policy.getCrawlDelay(agent) ?? 0) * 1000);
  const pages: Page[] = [],
    end = Date.now() + 45000,
    urls = new Set(list.map((p) => p.url));
  let stopped = "";
  for (const target of list) {
    const p: Page = {
      ...target,
      status: null,
      failure: "",
      redirect: "",
      facts: null,
      robotBlocked: policy.isAllowed(target.url, "Googlebot") === false,
      incoming: [],
      depth: null,
    };
    pages.push(p);
    if (stopped) {
      p.failure = stopped;
      continue;
    }
    if (policy.isAllowed(p.url, agent) !== true) {
      p.failure = "robots.txt 限制本工具访问";
      continue;
    }
    if (Date.now() + interval > end) {
      p.failure = "超过本批时间预算";
      continue;
    }
    try {
      if (interval) await pause(interval);
      const res = await read(p.url);
      p.status = res.status;
      if (res.status === 429 || res.status === 503)
        stopped = "店面限流或暂不可用，已停止后续请求";
      if (res.status >= 300 && res.status < 400) {
        if (res.location) {
          const dest = safeLink(new URL(res.location, p.url).href);
          if (dest) {
            const u = new URL(dest);
            p.redirect = u.origin + u.pathname;
          }
        }
      } else if (
        res.status === 200 &&
        /^text\/html\b/i.test(res.contentType) &&
        res.body.trim()
      ) {
        const facts = extract(p.url, res.body, res.rules);
        facts.out = facts.out.filter((u) => urls.has(u));
        p.facts = facts;
      } else if (res.status < 400) p.failure = "缺少可解析的 HTML";
    } catch {
      p.failure = "请求超时、响应异常或超过 2 MiB";
    }
  }
  graph(pages);
  return {
    pages,
    robots: reply.status === 200 ? "已读取 robots.txt" : "未设置 robots.txt",
  };
}
