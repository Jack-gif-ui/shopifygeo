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
        <a className="rs-link" href="/heyice/competition">
          引用竞争
        </a>
        <a href="/#value">进入工作台 ↗</a>
      </div>
      <Insights mode="value" />
    </main>
  );
}
