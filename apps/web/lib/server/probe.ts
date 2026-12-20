import {
  evidence,
  markets,
  type Market,
  type Evidence,
  type Target,
} from "../monitor";
type Prompt = Target & { question: string; market: string };
type Obj = Record<string, unknown>;
const object = (v: unknown): Obj =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {};
const failed = (result = "failed"): Evidence => ({
  answer: "",
  links: [],
  result,
});
export function parseChat(w: Target, value: unknown): Evidence {
  const data = object(value);
  const task = object(Array.isArray(data.tasks) && data.tasks[0]);
  const item = object(Array.isArray(task.result) && task.result[0]);
  if (
    data.status_code !== 20000 ||
    task.status_code !== 20000 ||
    typeof item.markdown !== "string" ||
    !item.markdown.trim()
  )
    return failed();
  const sources = Array.isArray(item.sources) ? item.sources : null;
  return evidence(
    w,
    item.markdown,
    (sources ?? []).map((s) => object(s).url),
    !!sources,
  );
}
export function parseGoogle(
  w: Target,
  channel: string,
  value: unknown,
): Evidence {
  const data = object(value);
  if (data.error || object(data.search_metadata).status !== "Success")
    return failed();
  const isOverview = channel === "Google AI Overviews";
  if (isOverview && !data.ai_overview) return failed("absent");
  const item = isOverview ? object(data.ai_overview) : data;
  const indexes = new Set<number>(),
    lines: string[] = [];
  let complete = true;
  function visit(v: unknown, depth = 0) {
    if (depth > 15) {
      complete = false;
      return;
    }
    if (Array.isArray(v)) {
      v.forEach((child) => visit(child, depth + 1));
      return;
    }
    if (!v || typeof v !== "object") return;
    for (const [k, child] of Object.entries(object(v))) {
      if (k === "reference_indexes") {
        if (!Array.isArray(child)) {
          complete = false;
          continue;
        }
        for (const n of child)
          if (Number.isInteger(n)) indexes.add(n);
          else complete = false;
      } else if (k === "snippet" && typeof child === "string")
        lines.push(child);
      else if (k !== "references" && k !== "inline_images")
        visit(child, depth + 1);
    }
  }
  visit(item.text_blocks);
  const text =
    lines.join("\n") ||
    (typeof item.reconstructed_markdown === "string"
      ? item.reconstructed_markdown
      : "");
  if (!text.trim()) return failed();
  const refs = Array.isArray(item.references) ? item.references : null;
  if (!refs || (!indexes.size && refs.length)) complete = false;
  const map = new Map(
    (refs ?? []).map((r, i) => [object(r).index ?? i, object(r).link]),
  );
  return evidence(
    w,
    text,
    [...indexes].map((id) => map.get(id)),
    complete,
  );
}

async function json(url: string, init: RequestInit) {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(135000),
  });
  if (!response.ok)
    throw Error(
      [401, 403].includes(response.status)
        ? "credentials"
        : [402, 429].includes(response.status)
          ? "quota"
          : "failed",
    );
  return object(await response.json());
}
export function configured(channel: string) {
  return channel === "ChatGPT"
    ? !!(
        process.env.DATAFORSEO_LOGIN?.trim() &&
        process.env.DATAFORSEO_PASSWORD?.trim()
      )
    : !!process.env.SERPAPI_KEY?.trim();
}
export async function sample(w: Prompt, channel: string): Promise<Evidence> {
  if (!configured(channel)) return failed("credentials");
  try {
    if (channel === "ChatGPT") {
      const bearer = Buffer.from(
        process.env.DATAFORSEO_LOGIN + ":" + process.env.DATAFORSEO_PASSWORD,
      ).toString("base64");
      const data = await json(
        "https://api.dataforseo.com/v3/ai_optimization/chat_gpt/llm_scraper/live/advanced",
        {
          method: "POST",
          headers: {
            Authorization: "Basic " + bearer,
            "Content-Type": "application/json",
          },
          body: JSON.stringify([
            {
              keyword: w.question.replaceAll("%", "%25").replaceAll("+", "%2B"),
              location_name: markets[w.market as Market],
              language_code: "en",
              force_web_search: true,
            },
          ]),
        },
      );
      return parseChat(w, data);
    }
    const serp = (params: Record<string, string>) =>
      json(
        "https://serpapi.com/search.json?" +
          new URLSearchParams({
            ...params,
            api_key: process.env.SERPAPI_KEY!,
            no_cache: "true",
          }),
        {},
      );
    const first = await serp(
      channel === "Gemini"
        ? { engine: "google_gemini", q: w.question }
        : {
            engine: channel === "Google AI Mode" ? "google_ai_mode" : "google",
            gl: w.market,
            hl: "en",
            q: w.question,
          },
    );
    const token = object(first.ai_overview).page_token;
    if (
      channel === "Google AI Overviews" &&
      typeof token === "string" &&
      token
    ) {
      const next = await serp({
        engine: "google_ai_overview",
        page_token: token,
      });
      return next.ai_overview ? parseGoogle(w, channel, next) : failed();
    }
    return parseGoogle(w, channel, first);
  } catch (e) {
    const key = e instanceof Error ? e.message : "";
    return failed(
      e instanceof Error && e.name === "TimeoutError"
        ? "timeout"
        : ["credentials", "quota"].includes(key)
          ? key
          : "failed",
    );
  }
}
