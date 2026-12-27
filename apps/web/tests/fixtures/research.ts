import { catalogFixture } from "./catalog";
import {
  hostOf,
  type ResearchData,
  type Snap,
  type Term,
} from "../../lib/research";
export function researchFixture(): ResearchData {
  const { products, ideas, domain } = catalogFixture();
  const host = hostOf(domain),
    domains = ["vaultlinks.example", "iceclub.example"];
  const sites = [
    domains[0],
    domains[1],
    "magazine.example",
    "chainlab.example",
    "goldline.example",
    "urban.example",
    "links.example",
    "jewel.example",
    "care.example",
    "daily.example",
  ];
  const topics = [
    [
      "Cuban link vs tennis chain",
      "Which chain is better for everyday wear?",
      "Can you layer a Cuban link and a tennis chain?",
      "cuban link vs rope chain",
      "tennis chain thickness",
    ],
    [
      "Chain length",
      "How do you measure a chain at home?",
      "Should I wear an 18 or 20 inch chain?",
      "chain size chart",
      "22 inch chain",
    ],
    [
      "Custom initial pendant",
      "How do I choose an initial pendant?",
      "What size chain fits a pendant?",
      "custom letter necklace",
      "initial pendant sizes",
    ],
    [
      "Iced out Cuban link",
      "Which Cuban link width should I choose?",
      "How do I style a Cuban link?",
      "12mm cuban link",
      "iced out chain guide",
    ],
  ];
  const terms: Term[] = topics.map(([topic, q1, q2, a, b], i) => {
    const snap = (rank: number, day: number): Snap => {
      const list = [...sites];
      if (i % 2 === 1) list.reverse();
      if (rank) list.splice(rank - 1, 0, host);
      const labels = [
        "A side-by-side comparison",
        "What to look for",
        "An illustrated guide",
        "Buyer's checklist",
        "Style notes",
        "Fit and sizing",
        "Questions answered",
        "The essentials",
        "How to choose",
        "Top picks",
      ];
      return {
        at: "2026-12-" + day + "T09:30:00.000Z",
        source: "google",
        questions: [q1, q2],
        related: [a, b],
        rows: list.slice(0, 10).map((site, j) => ({
          rank: j + 1,
          title:
            site === host
              ? products[i === 2 ? 2 : 0].title
              : topic + " | " + labels[j],
          url:
            site === host
              ? products[i === 2 ? 2 : 0].url
              : "https://" +
                site +
                "/guides/" +
                topic.toLowerCase().replaceAll(" ", "-"),
          snippet:
            j === 0
              ? [
                  "Compare the shape, width and styling of both chains before choosing one or layering the two.",
                  "Use a string and a ruler to compare necklace drops.",
                  "Check lettering, bail dimensions and chain fit before ordering.",
                  "Compare widths and try different lengths with a pendant.",
                ][i]
              : "",
        })),
      };
    };
    return {
      id: "term-" + i,
      keyword: topic.toLowerCase(),
      market: "us",
      device: "desktop",
      history: [snap([6, 0, 3, 8][i], 17), snap([9, 8, 3, 6][i], 10)],
    };
  });
  return {
    host,
    domains,
    terms,
    products: products.map((p) => p.title),
    queries: [
      ...ideas.map((i, j) => ({
        term: i.keyword,
        clicks: [36, 8, 62][j],
        impressions: [1870, 1234, 2106][j],
        position: [8.3, 14.5, 4.6][j],
      })),
      {
        term: "how to layer chains",
        clicks: 12,
        impressions: 910,
        position: 12.7,
      },
    ],
    period: "2026-11-20 – 2026-12-17",
    remaining: 0,
    limit: 0,
  };
}
