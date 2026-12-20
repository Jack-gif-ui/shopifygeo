import { db } from "./db";
import { publicFields } from "./shops";
import { researchLimit } from "./research";
import { enabled } from "./monitor";
import { configured } from "./probe";
import { modelsFor, canWriteDraft } from "./writer";
import { googleReady } from "./google";

export async function shopList(userId: string) {
  const shops = await db.shop.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      ...publicFields,
      googleBox: true,
      googleSite: true,
      analyticsProperty: true,
    },
  });
  return shops.map(({ googleBox, googleSite, analyticsProperty, ...shop }) => ({
    ...shop,
    google: {
      authorized: !!googleBox,
      site: !!googleSite,
      property: !!analyticsProperty,
      configured: googleReady(),
    },
    services: {
      sampling: enabled(shop),
      chat: configured("ChatGPT"),
      gemini: configured("Gemini"),
      research: researchLimit(shop),
      models: shop.connectedAt && shop.shopifyId ? modelsFor(shop.domain) : [],
      drafts: canWriteDraft(shop),
    },
  }));
}
