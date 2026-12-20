import { engines } from "./analysis";
export const markets = {
  us: "United States",
  gb: "United Kingdom",
  ca: "Canada",
  au: "Australia",
  nz: "New Zealand",
  sg: "Singapore",
};
export type Market = keyof typeof markets;
export const channels = [engines[3], engines[2], engines[0], engines[1]];
export const provider = (channel: string) =>
  channel === "ChatGPT" ? "DataForSEO" : "SerpApi";
export type Evidence = { answer: string; links: string[]; result: string };
export type Sample = Evidence & {
  id: string;
  channel: string;
  capturedAt: string;
  source: string;
};
export type Target = { target: string; byDomain: boolean };
export type Monitor = Target & {
  id: string;
  question: string;
  market: Market;
  channels: string[];
  samples: Sample[];
  nextRun: string | null;
  running: boolean;
};
export type Board = {
  watches: Monitor[];
  host: string;
  available: string[];
  enabled: boolean;
  remaining: number;
  limit: number;
  pages: { url: string; title: string }[];
};
export const labels: Record<string, string> = {
  hit: "已引用",
  miss: "未引用",
  absent: "未出现 AI 概览",
  unknown: "来源不完整",
  pending: "采样中",
  failed: "采样失败",
  timeout: "请求超时",
  credentials: "凭证无效",
  quota: "额度或频率受限",
};
export const validSample = (s: Evidence) =>
  s.result === "hit" || s.result === "miss";
export function safeLink(value: unknown) {
  if (typeof value !== "string" || value.length > 4096) return "";
  try {
    const url = new URL(value.trim());
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return "";
    return url.href;
  } catch {
    return "";
  }
}
export function canonical(value: string) {
  const u = new URL(value);
  u.hash = "";
  // Retain business parameters such as variant and locale.
  for (const k of Array.from(u.searchParams.keys()))
    if (/^(utm_.+|gclid|fbclid|msclkid)$/i.test(k)) u.searchParams.delete(k);
  return u.href;
}
export function matches(w: Target, url: string) {
  return w.byDomain
    ? new URL(url).host === new URL(w.target).host
    : canonical(w.target) === canonical(url);
}
export function evidence(
  w: Target,
  text: string,
  values: unknown[],
  complete = true,
): Evidence {
  const links = new Set<string>();
  for (const v of values) {
    const url = safeLink(v);
    if (!url) {
      complete = false;
      continue;
    }
    links.add(url);
  }
  const list = Array.from(links);
  const result = list.some((u) => matches(w, u))
    ? "hit"
    : complete
      ? "miss"
      : "unknown";
  return {
    result,
    links: list,
    answer: text.replaceAll("\0", "").trim().slice(0, 30000),
  };
}
export function compare(w: Monitor, current: Sample) {
  if (!validSample(current)) return "";
  const last = w.samples.find(
    (s) =>
      s.channel === current.channel &&
      s.source === current.source &&
      s.capturedAt < current.capturedAt &&
      validSample(s),
  );
  if (!last) return "首次有效采样";
  if (last.result === current.result)
    return current.result === "hit" ? "持续引用" : "仍未引用";
  return current.result === "hit" ? "新增引用" : "失去引用";
}
export function overview(watches: Monitor[], source: string) {
  return channels.map((channel) => {
    const samples = watches
      .flatMap((w) => w.samples)
      .filter((s) => s.channel === channel && s.source === source);
    const valid = samples.filter(validSample);
    return {
      channel,
      total: samples.length,
      valid: valid.length,
      hits: valid.filter((s) => s.result === "hit").length,
    };
  });
}
