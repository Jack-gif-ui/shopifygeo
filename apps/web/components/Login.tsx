"use client";
import { demosEnabled } from "@/lib/demos";
import { Button } from "./ui/button";
import { Wordmark } from "./Wordmark";
import { useState } from "react";
import {
  LockKeyhole,
  Store,
  ChartNoAxesCombined,
  LoaderCircle,
  ChevronRight,
} from "lucide-react";

function message(error?: string) {
  if (!error) return "";
  if (error === "access_denied")
    return "已取消 Google 登录，可以重新选择账号。";
  if (error === "account_not_linked")
    return "该邮箱已有工作台账号，请先联系服务方核对原账号归属。";
  if (error === "email_not_verified") return "请选择已验证邮箱的 Google 账号。";
  return "Google 登录未完成，请重新选择账号。";
}

export default function Login({
  expired,
  configured,
  error,
}: {
  expired: boolean;
  configured: boolean;
  error?: string;
}) {
  const [busy, wait] = useState(false);
  const [notice, fail] = useState(
    expired ? "授权期间会话失效，请登录后重新发起授权。" : message(error),
  );
  async function login() {
    wait(true);
    fail("");
    try {
      const res = await fetch("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "google", hash: location.hash }),
      });
      if (res.status === 429) {
        fail("尝试次数过多，请稍后再试。");
        wait(false);
        return;
      }
      if (!res.ok) throw Error();
      const target = new URL((await res.json()).url);
      if (target.origin !== "https://accounts.google.com") throw Error();
      location.assign(target.href);
    } catch {
      fail("暂时无法连接 Google，请稍后重试。");
      wait(false);
    }
  }
  return (
    <main className="gate">
      <div className="auth-frame">
        <section className="welcome">
          <div className="brand">
            <Wordmark />
          </div>
          <div>
            <span className="eyebrow">SHOPIFY · SEO & GEO</span>
            <h2>
              从搜索到引用，
              <br />
              看清每家店的表现。
            </h2>
            <p>集中管理 Shopify 店铺，追踪页面表现，安排下一篇内容。</p>
          </div>
          <div className="sample-art" aria-hidden="true">
            <span>
              <ChartNoAxesCombined size={18} />
              搜索趋势
            </span>
            <svg viewBox="0 -14 340 130" fill="none">
              <path
                d="M0 24H340 M0 58H340 M0 92H340"
                stroke="#ffffff39"
                strokeDasharray="3 4"
              />
              <path
                d="M0 90 Q26 61 49 70 T92 47 T139 45 T186 36 T233 40 T293 27 T337 6"
                stroke="white"
                strokeWidth="3"
              />
              <path
                d="M0 105 Q22 100 45 92 T94 87 T143 80 T207 65 T273 56 T337 45"
                stroke="var(--color-neutral-400)"
                strokeWidth="3"
              />
            </svg>
          </div>
          {demosEnabled && (
            <a href="/demo" className="try">
              浏览演示店铺 <ChevronRight size={16} />
            </a>
          )}
        </section>
        <section className="login">
          <div className="bag">
            <Store size={21} />
          </div>
          <h1 id="auth-title">登录工作台</h1>
          <p>一个 Google 账号，管理多家 Shopify 店铺。</p>
          <Button
            className="mt-[18px] mb-1.5 min-h-11 w-full cursor-pointer gap-2.5 rounded-md text-sm"
            variant="outline"
            type="button"
            disabled={!configured || busy}
            aria-busy={busy}
            onClick={login}
          >
            {busy ? (
              <LoaderCircle
                className="size-4 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <img src="/google-color.svg" alt="" width="18" height="18" />
            )}
            {busy ? "正在前往 Google…" : "使用 Google 账号继续"}
          </Button>
          {!configured ? (
            <p role="status">本站暂未配置 Google 登录，请联系服务方。</p>
          ) : notice ? (
            <p role="alert" className="error">
              {notice}
            </p>
          ) : (
            <p className="login-caption">首次登录将自动创建工作台账号</p>
          )}
          <p className="muted">
            <LockKeyhole size={14} aria-hidden="true" />
            登录后连接 Shopify，再按需授权 GSC 和 GA4
          </p>
          {demosEnabled && (
            <a className="mobile-demo" href="/demo">
              浏览演示店铺
            </a>
          )}
        </section>
      </div>
    </main>
  );
}
