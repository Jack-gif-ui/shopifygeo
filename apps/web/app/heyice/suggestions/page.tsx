import Suggestions from "@/components/Suggestions";
export default function Page() {
  return (
    <main className="ice-shell">
      <div className="ice-top">
        <a href="/" className="ice-logo">
          Shopify<span>GEO</span>
        </a>
        <a className="rs-link" href="/heyice/overview">
          经营总览
        </a>
        <a className="rs-link" href="/heyice/gsc">
          GSC 深度分析
        </a>
        <a className="rs-link" href="/heyice/commerce">
          电商转化
        </a>
        <a href="/heyice">HeyIce 内容中心 ↗</a>
      </div>
      <Suggestions />
    </main>
  );
}
