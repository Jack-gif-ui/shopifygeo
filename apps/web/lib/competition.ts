import { safeLink, canonical } from "./monitor";
import { hostOf, matches } from "./research";

export type Answer = {
  day: string;
  question: string;
  market: string;
  channel: string;
  source: string;
  target: string;
  result: string;
  links: string[];
};
export type Competition = {
  origin: string;
  domains: string[];
  samples: Answer[];
};
export function compare(
  data: Competition,
  channel = "",
  market = "",
  source = "",
  domain = "",
) {
  const own = hostOf(data.origin);
  const samples = data.samples.filter(
    (a) =>
      (!channel || a.channel === channel) &&
      (!market || a.market === market) &&
      (!source || a.source === source),
  );
  const counts = new Map<string, number>(data.domains.map((d) => [d, 0]));
  const pages = new Map<
    string,
    { host: string; url: string; count: number; questions: Set<string> }
  >();
  let valid = 0,
    hits = 0,
    both = 0;
  const evidence = [];
  const gaps = new Map<
    string,
    {
      question: string;
      target: string;
      market: string;
      channel: string;
      count: number;
      domains: Set<string>;
      links: Set<string>;
    }
  >();
  // Repeated citations need only one URL parse per report.
  const parsed = new Map<string, { url: string; h: string }>();
  for (const a of samples) {
    if (a.result !== "hit" && a.result !== "miss") continue;
    ++valid;
    const cited = new Set<string>(),
      urls = new Set<string>();
    let ours = false;
    for (const raw of a.links) {
      let link = parsed.get(raw);
      if (!link) {
        const safe = safeLink(raw);
        if (!safe) continue;
        const url = canonical(safe);
        link = { url, h: hostOf(url) };
        parsed.set(raw, link);
      }
      const { url, h } = link;
      if (!h || urls.has(url)) continue;
      urls.add(url);
      if (matches(h, own)) {
        ours = true;
        continue;
      }
      const host = data.domains.find((d) => matches(h, d)) ?? h;
      cited.add(host);
      const p = pages.get(url) ?? {
        host,
        url,
        count: 0,
        questions: new Set<string>(),
      };
      p.count++;
      p.questions.add(a.question);
      pages.set(url, p);
    }
    if (ours) hits++;
    for (const d of cited) counts.set(d, (counts.get(d) ?? 0) + 1);
    const rivals = Array.from(cited).filter((d) =>
      domain ? d === domain : data.domains.includes(d),
    );
    if (!rivals.length) continue;
    const links = Array.from(urls).filter((url) =>
      rivals.includes(pages.get(url)?.host ?? ""),
    );
    evidence.push({ ...a, links, ours });
    if (ours) {
      both++;
      continue;
    }
    const key = JSON.stringify([a.question, a.market, a.channel, a.target]);
    const g = gaps.get(key) ?? {
      question: a.question,
      market: a.market,
      channel: a.channel,
      target: a.target,
      count: 0,
      domains: new Set<string>(),
      links: new Set<string>(),
    };
    g.count++;
    rivals.forEach((d) => g.domains.add(d));
    links.forEach((u) => g.links.add(u));
    gaps.set(key, g);
  }
  return {
    valid,
    excluded: samples.length - valid,
    hits,
    both,
    missed: evidence.length - both,
    evidence,
    domains: Array.from(counts, ([host, count]) => ({
      host,
      count,
      tracked: data.domains.includes(host),
    })).sort(
      (a, b) =>
        Number(b.tracked) - Number(a.tracked) ||
        b.count - a.count ||
        a.host.localeCompare(b.host),
    ),
    pages: Array.from(pages.values())
      .filter((p) => !domain || domain === p.host)
      .sort((a, b) => b.count - a.count),
    gaps: Array.from(gaps.values()).sort((a, b) => b.count - a.count),
  };
}
