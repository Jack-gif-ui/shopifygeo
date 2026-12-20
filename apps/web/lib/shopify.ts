export type StoreItem = { id: string; title: string; url: string };
export type Catalog = {
  name: string;
  domain: string;
  products: StoreItem[];
  articles: StoreItem[];
  hasMore: boolean;
};
export function shopEndpoint(shop: string) {
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop))
    throw Error("店铺地址应为 xxx.myshopify.com。");
  return "https://" + shop + "/admin/api/2026-10/graphql.json";
}
export async function readCatalog(
  shop: string,
  token: string,
): Promise<Catalog> {
  const res = await fetch(shopEndpoint(shop), {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": token,
    },
    body: JSON.stringify({
      query: `query PreviewShop {
   shop { name primaryDomain { url } }
   products(first:50){ nodes { id title onlineStoreUrl } pageInfo { hasNextPage } }
   articles(first:50){ nodes { id title handle blog { handle } isPublished } pageInfo { hasNextPage } }
 }`,
    }),
  });
  if (!res.ok)
    throw Error(
      "Shopify 访问失败，状态码 " + res.status + "。请核对店铺和令牌。",
    );
  const { data, errors } = await res.json();
  if (errors?.length || !data)
    throw Error(
      "Shopify 查询失败，请检查 read_products 和 read_content 授权。",
    );
  const { shop: info, products, articles } = data;
  const domain = new URL(info.primaryDomain.url).origin;
  return {
    name: info.name,
    domain,
    hasMore: products.pageInfo.hasNextPage || articles.pageInfo.hasNextPage,
    products: products.nodes.map(
      (p: { id: string; title: string; onlineStoreUrl: string | null }) => ({
        id: p.id,
        title: p.title,
        url: p.onlineStoreUrl ?? "",
      }),
    ),
    articles: articles.nodes.map(
      (a: {
        id: string;
        title: string;
        blog: { handle: string };
        handle: string;
        isPublished: boolean;
      }) => ({
        id: a.id,
        title: a.title,
        url: a.isPublished
          ? domain + "/blogs/" + a.blog.handle + "/" + a.handle
          : "",
      }),
    ),
  };
}
