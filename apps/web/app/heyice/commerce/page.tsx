import { Wordmark } from "@/components/Wordmark";
import Commerce from "@/components/Commerce";
export default function Page() {
  return (
    <main className="ice-shell">
      <div className="ice-top">
        <a href="/" className="ice-logo">
          <Wordmark />
        </a>
        <span>流量归因</span>
        <a className="rs-link" href="/heyice/suggestions">
          优化建议
        </a>
        <a className="rs-link" href="/heyice/gsc">
          GSC 深度分析
        </a>
        <a className="rs-link" href="/heyice/impact">
          文章复盘
        </a>
        <a href="/heyice">HeyIce 内容中心 ↗</a>
      </div>
      <Commerce />
    </main>
  );
}
