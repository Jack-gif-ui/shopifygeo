import { Wordmark } from "@/components/Wordmark";
import Impact from "@/components/Impact";
export default function Page() {
  return (
    <main className="ice-shell">
      <div className="ice-top">
        <a href="/" className="ice-logo">
          <Wordmark />
        </a>
        <span>效果复盘</span>
        <a className="rs-link" href="/heyice/audit">
          技术审计
        </a>
        <a href="/heyice/research">搜索研究</a>
        <a href="/heyice">HeyIce 内容中心 ↗</a>
      </div>
      <Impact />
    </main>
  );
}
