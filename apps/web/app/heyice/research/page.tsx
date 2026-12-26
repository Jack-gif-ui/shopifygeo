import { Wordmark } from "@/components/Wordmark";
import Research from "@/components/Research";
export default function Page() {
  return (
    <main className="ice-shell">
      <div className="ice-top">
        <a href="/" className="ice-logo">
          <Wordmark />
        </a>
        <span>搜索研究</span>
        <a className="rs-link" href="/heyice/gsc">
          GSC 深度分析
        </a>
        <a className="rs-link" href="/heyice/audit">
          技术审计
        </a>
        <a className="rs-link" href="/heyice/impact">
          文章复盘
        </a>
        <a href="/heyice">HeyIce 内容中心 ↗</a>
      </div>
      <Research />
    </main>
  );
}
