import { heyice } from "./heyice";
import { compareArticle, events, type Article, type Input } from "./impact";
import { shift } from "./traffic";
import { engines } from "./analysis";
export function example(gid = "0", eventId?: string, size = 14) {
  const articles: Article[] = heyice().ideas.map((idea, i) => ({
    gid: String(i),
    title: idea.title,
    url:
      "https://www.heyice.com/blogs/style/" +
      ["cuban-link-vs-tennis-chain", "chain-length", "custom-initial-pendant"][
        i
      ],
    published: ["2026-09-12", "2026-11-15", "2026-12-09"][i],
    fromStudio: true,
    changes:
      i === 0
        ? [
            {
              id: "edit",
              day: "2026-11-18",
              note: "新增链宽对照表、叠戴问答和两款商品内链",
            },
          ]
        : [],
  }));
  const article = articles.find((a) => a.gid === gid)!,
    opts = events(article),
    event = opts.find((e) => e.id === eventId) ?? opts[0],
    url = article.url;
  const input: Input = { days: [], samples: [], csv: [] };
  for (let i = 0; i < 98; i++) {
    const day = shift(article.published, i);
    if (day > "2026-12-17") break;
    const improved = gid === "0" && day > "2026-11-18",
      dip = gid === "1" && i > 14;
    const clicks =
      8 +
      ((i * 13) % 7) +
      Math.floor(i / 10) +
      (improved ? 12 : 0) -
      (dip ? 5 : 0);
    const impressions = 280 + i * 5 + ((i * 7) % 13) * 15,
      ai = improved ? 3 + (i % 4) : i % 3;
    const visits = [
      {
        source: "google",
        medium: "organic",
        sessions: clicks + 3,
        engaged: clicks,
        events: 2,
        purchases: i % 4 === 0 ? 1 : 0,
        revenue: i % 4 === 0 ? 79 : 0,
      },
      {
        source: "chatgpt.com",
        medium: "referral",
        sessions: ai,
        engaged: ai,
        events: ai > 3 ? 1 : 0,
        purchases: improved && i % 5 === 0 ? 1 : 0,
        revenue: improved && i % 5 === 0 ? 129 : 0,
      },
    ].map((v) => ({ ...v, url }));
    input.days.push(
      {
        day,
        kind: "overall",
        updatedAt: day,
        payload: { pages: [{ url, clicks, impressions }] },
      },
      {
        day,
        kind: "generativeAi",
        updatedAt: day,
        payload: {
          pages: [{ url, clicks: Math.floor(ai / 2), impressions: ai * 17 }],
        },
      },
      {
        day,
        kind: "ga4",
        updatedAt: day,
        payload: { currency: "USD", zone: "America/New_York", visits },
      },
    );
    if (i % 2 === 0) {
      const hit = i % 10 === 0 || (improved && i % 6 !== 0);
      input.samples.push({
        day,
        source: i % 8 === 0 ? "manual" : "api",
        question: [
          "Which chain looks better layered with a pendant?",
          "How do I pick my chain length?",
          "How do I choose a letter pendant?",
        ][Number(gid)],
        answer: [
          "A slimmer tennis chain leaves room for a pendant, while a wide Cuban link draws attention to the chain itself.",
          "Measure a string against your usual neckline before choosing a length.",
          "Check the letter, bail opening and chain width together.",
        ][Number(gid)],
        channel: engines[(i / 2) % 4],
        result: hit ? "hit" : "miss",
        links: hit ? [url] : [],
      });
    }
  }
  return {
    articles,
    today: "2026-12-20",
    errors: [],
    gid,
    eventId: event.id,
    report: compareArticle(url, event, size, input, "2026-12-17"),
  };
}
