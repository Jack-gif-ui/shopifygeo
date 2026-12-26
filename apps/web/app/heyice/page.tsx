import { Wordmark } from "@/components/Wordmark";
import Studio from "@/components/Studio";
export default function HeyIcePage() {
  return (
    <main className="ice-shell">
      <div className="ice-top">
        <a href="/" className="ice-logo">
          <Wordmark />
        </a>
        <a className="rs-link" href="/heyice/overview">
          经营总览
        </a>
        <a className="rs-link" href="/heyice/suggestions">
          优化建议
        </a>
        <a className="rs-link" href="/heyice/research">
          搜索研究
        </a>
        <a className="rs-link" href="/heyice/audit">
          技术审计
        </a>
        <a className="rs-link" href="/heyice/impact">
          文章复盘
        </a>
        <a className="rs-link" href="/heyice/commerce">
          电商转化
        </a>
        <a href="/#studio">返回工作台 ↗</a>
      </div>
      <Studio />
    </main>
  );
}
