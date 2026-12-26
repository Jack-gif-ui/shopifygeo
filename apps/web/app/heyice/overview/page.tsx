import { Wordmark } from "@/components/Wordmark";
import { Operations } from "@/components/Operations";
import Overview from "@/components/StoreOverview";
export default function Page() {
  return (
    <main className="ice-shell">
      <div className="ice-top">
        <a className="ice-logo" href="/">
          <Wordmark />
        </a>
        <a className="rs-link" href="/heyice">
          HeyIce 内容中心
        </a>
        <a className="rs-link" href="/heyice/value">
          商业价值
        </a>
        <a className="rs-link" href="/heyice/competition">
          引用竞争
        </a>
        <a href="/#overview">进入工作台 ↗</a>
      </div>
      <div className="heading ov-title">
        <h1>经营总览</h1>
        <span>HeyIce · 模拟数据</span>
      </div>
      <Operations />
      <Overview />
    </main>
  );
}
