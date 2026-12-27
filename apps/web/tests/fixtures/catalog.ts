import type { Copy } from "../../lib/studio";
const products = [
  {
    gid: "cuban",
    title: "12MM Iced Out Cuban Link Chain",
    url: "https://www.shop.example/products/12mm-iced-out-cuban-link-chain",
    excerpt: "12mm · Cuban link · 页面列出 18 / 20 / 22 / 24 inches",
  },
  {
    gid: "tennis",
    title: "3MM Iced Out Tennis Chain",
    url: "https://www.shop.example/products/3mm-iced-out-tennis-chain",
    excerpt: "3mm · Tennis chain · 页面列出 18 / 20 / 22 / 24 inches",
  },
  {
    gid: "initial",
    title: "Custom Initial Letter Name Pendant",
    url: "https://www.shop.example/products/custom-initial-letter-name-pendant",
    excerpt: "Initial letter pendant · 核对字母、吊环内径和搭配链条",
  },
];
export function catalogFixture() {
  const ideas = [
    "Cuban link vs tennis chain",
    "Chain length",
    "Custom initial pendant",
  ].map((keyword, i) => {
    const title = keyword + " buyer guide";
    const example: Copy = {
      title,
      keyword,
      seo: title,
      description: "Selection and sizing details",
      outline: "Selection\nDimensions",
      products: i === 0 ? ["cuban", "tennis"] : [products[i].gid],
      body:
        "## " +
        keyword +
        "\n" +
        products[i].excerpt.split(" · ")[0] +
        "\n" +
        "Check the product specifications before selecting a size. ".repeat(5),
    };
    return { title, keyword, example };
  });
  return {
    domain: "www.shop.example",
    profile: {
      name: "Catalog QA",
      audience: "Customers",
      voice: "Clear and concise",
      rules: "Use verified measurements only.",
    },
    ideas,
    products,
  };
}
