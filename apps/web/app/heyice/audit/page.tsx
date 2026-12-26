import { Wordmark } from "@/components/Wordmark";
import Audit from "@/components/Audit";
import { auditDemo } from "@/lib/server/audit-demo";
export default function Page() {
  return (
    <main className="ice-shell">
      <div className="ice-top">
        <a href="/" className="ice-logo">
          <Wordmark />
        </a>
        <span>技术审计</span>
        <a href="/heyice/impact">文章复盘</a>
        <a href="/heyice">HeyIce 内容中心 ↗</a>
      </div>
      <Audit initial={auditDemo()} />
    </main>
  );
}
