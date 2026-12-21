import { ArrowUpRight } from "lucide-react";
import { Wordmark } from "@/components/Wordmark";
import Suggestions from "@/components/Suggestions";
export default function Page() {
  return (
    <main className="ice-shell">
      <div className="ice-top">
        <a href="/" className="ice-logo">
          <Wordmark />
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
        <a
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          href="/heyice"
        >
          HeyIce 内容中心 <ArrowUpRight className="size-3" />
        </a>
      </div>
      <Suggestions />
    </main>
  );
}
