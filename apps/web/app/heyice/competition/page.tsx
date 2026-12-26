import { Wordmark } from "@/components/Wordmark";
import Insights from "@/components/Insights";
export default function Page() {
  return (
    <main className="ice-shell">
      <div className="ice-top">
        <a className="ice-logo" href="/">
          <Wordmark />
        </a>
        <a className="rs-link" href="/heyice/overview">
          HeyIce 经营总览
        </a>
        <a className="rs-link" href="/heyice/value">
          商业价值
        </a>
        <a href="/#competition">进入工作台 ↗</a>
      </div>
      <Insights mode="competition" />
    </main>
  );
}
