import type { StudioData, Copy, Idea } from "./studio";
const products = [
  {
    gid: "cuban",
    title: "12MM Iced Out Cuban Link Chain",
    url: "https://www.heyice.com/products/12mm-iced-out-cuban-link-chain",
    excerpt: "12mm · Cuban link · 页面列出 18 / 20 / 22 / 24 inches",
  },
  {
    gid: "tennis",
    title: "3MM Iced Out Tennis Chain",
    url: "https://www.heyice.com/products/3mm-iced-out-tennis-chain",
    excerpt: "3mm · Tennis chain · 页面列出 18 / 20 / 22 / 24 inches",
  },
  {
    gid: "initial",
    title: "Custom Initial Letter Name Pendant",
    url: "https://www.heyice.com/products/custom-initial-letter-name-pendant",
    excerpt: "Initial letter pendant · 核对字母、吊环内径和搭配链条",
  },
];
const comparison: Copy = {
  title: "Cuban Link vs Tennis Chain: Which One Fits Your Style?",
  keyword: "Cuban link vs tennis chain",
  seo: "Cuban Link vs Tennis Chain | A HeyIce Styling Guide",
  description:
    "Compare a 12mm Cuban link with a 3mm tennis chain. See how width, neckline and layering change the look before you pick a chain.",
  outline:
    "A quick style choice\nWidth and silhouette\nTwo outfits, two chains\nLayering and pendant fit",
  products: ["cuban", "tennis"],
  body: "Choose a **Cuban link** if you want the chain to be the first thing people notice. Choose a **tennis chain** if you want a finer line of light that leaves room for a print, a pendant or a second necklace.\n\n## How much difference does width make?\nThe HeyIce 12mm Cuban link and 3mm tennis chain make a useful side-by-side comparison. The Cuban is four times as wide in these examples. That is a comparison of width alone. It tells you nothing about weight, material or how the clasp feels.\n\n## Try the same outfit twice\n- With a plain black tee, try the Cuban on its own. Look at the space between the links and the collar in a mirror.\n- With an open overshirt, try the tennis chain underneath. Check whether the line stays visible when you move.\n\n## Can I wear both together?\nYes. Start with two different lengths. Lay string around your neck to find two positions that leave a visible gap, then check where the chains fall when you sit down.\n\n### Will my pendant fit either chain?\nCheck the opening of the pendant bail against the widest part of the chain and clasp. If those measurements are missing, ask before ordering. A chain width alone cannot confirm the fit.",
};
const fit: Copy = {
  title: "18 vs 20 vs 22 vs 24 Inches: How to Pick a Chain Length",
  keyword: "chain length",
  seo: "How to Pick a Chain Length for Your Neckline | HeyIce",
  description:
    "Use a piece of string and your favorite tee to compare four necklace lengths. Check the drop and leave enough room for a second chain.",
  products: ["tennis", "cuban"],
  outline: "Choose a neckline\nMeasure the drop\nTest a two-chain stack",
  body: "Start with the shirt you wear most. A chain length that clears one collar can disappear inside another, and the same necklace can sit differently on two people.\n\n## Make a quick fitting kit\n- Cut four pieces of non-stretch string to the lengths in the title.\n- Drape each one around your neck and bring the ends together without pulling tight.\n- Take a photo from the same angle each time. Compare the lowest point with the edge of your collar.\n\n## How do I choose between two lengths?\nTry both while sitting and moving. If you plan to layer a 3mm tennis chain with a 12mm Cuban link, check the gap between the two outlines. String approximates the drop but does not reproduce a wide link’s shape.\n\n## What if I wear a pendant?\nMeasure the pendant separately and mark where its bottom edge would sit. Confirm the clasp can pass through its opening before choosing the chain.",
};
const pendant: Copy = {
  title: "What to Check Before Ordering a Custom Initial Pendant",
  keyword: "custom initial pendant",
  seo: "Custom Initial Pendant Checklist | HeyIce",
  description:
    "Check lettering, pendant size and bail clearance before ordering an initial pendant. Use this checklist to plan a personal jewelry gift.",
  products: ["initial"],
  outline: "Check the initial\nConfirm scale\nTest chain fit\nGift checklist",
  body: "Before you order a **custom initial pendant**, confirm the exact character, the size of the finished piece and whether your existing necklace can pass through the bail.\n\n## Read the letter at actual size\nSketch the design on paper and hold it against the neckline you plan to wear. A narrow letter can look very different from a wide one in the same typeface. Ask to see the shape of your chosen initial if the product page shows a different letter.\n\n## Can I use the chain I already own?\nMeasure the widest part of the clasp as well as the links. Compare both with the inside of the bail. If the listing does not give those measurements, contact the seller before ordering.\n\n## Buying a gift?\n- Double-check the initial and capitalization with the recipient.\n- Ask whether the chain is included.\n- Confirm the personalization policy and delivery estimate before choosing a gift date.",
};
export function heyice(): StudioData {
  const ideas: Idea[] = [comparison, fit, pendant].map((example, i) => ({
    title: example.title,
    keyword: example.keyword,
    example,
    intent: ["款式对比", "尺寸指南", "定制决策"][i],
    reason: [
      "买家想比较古巴链和网球链的视觉效果，结合两款商品的宽度给出穿搭建议。",
      "用同一件 T 恤实测四种长度，帮助买家判断叠戴间距和领口位置。",
      "下单前核对字母、吊环和链扣尺寸。避免把定制效果和交付时间写成承诺。",
    ][i],
  }));
  return {
    domain: "www.heyice.com",
    profile: {
      name: "HeyIce",
      audience: "US · English · 首次购买嘻哈首饰、叠戴爱好者与送礼人群",
      voice:
        "Confident, style-led and practical. Give the answer first, then show a concrete outfit or sizing check.",
      rules:
        "Use product titles and measurements only. Never assume stone type, solid gold, stock, discounts, delivery dates or a perfect fit.",
    },
    ideas,
    products,
    stories: [],
    models: [],
    usage: [],
    write: false,
    unlinked: 0,
  };
}
