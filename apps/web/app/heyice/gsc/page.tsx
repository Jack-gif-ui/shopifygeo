import { Wordmark } from "@/components/Wordmark";
import Gsc from "@/components/Gsc";
export default function Page() {
  return (
    <main className="ice-shell">
      <div className="ice-top">
        <a href="/" className="ice-logo">
          <Wordmark />
        </a>
        <span>搜索研究</span>
        <a className="rs-link" href="/heyice/research">
          关键词与竞品
        </a>
        <a className="rs-link" href="/heyice/commerce">
          电商转化
        </a>
        <a href="/heyice">HeyIce 内容中心 ↗</a>
      </div>
      <Gsc />
    </main>
  );
}
