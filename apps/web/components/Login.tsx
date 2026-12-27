"use client";
import { demosEnabled } from "@/lib/demos";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { Wordmark } from "./Wordmark";
import { useState, type FormEvent } from "react";
import {
  Eye,
  EyeOff,
  ArrowRight,
  LockKeyhole,
  Store,
  ChartNoAxesCombined,
  ChevronRight,
} from "lucide-react";
export default function Login({
  expired,
  registrationOpen,
}: {
  expired: boolean;
  registrationOpen: boolean;
}) {
  const [signup, mode] = useState(false),
    [error, fail] = useState(
      expired ? "授权期间会话失效，请登录后重新发起授权。" : "",
    ),
    [busy, wait] = useState(false),
    [shown, reveal] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    fail("");
    const body = Object.fromEntries(new FormData(e.currentTarget));
    if (signup && !String(body.name).trim()) return fail("请输入显示名称。");
    wait(true);
    try {
      const res = await fetch(
        "/api/auth/" + (signup ? "sign-up" : "sign-in") + "/email",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (!res.ok) {
        fail(
          res.status === 429
            ? "请求过于频繁，请稍后再试。"
            : signup
              ? "无法注册，请检查输入。如果已有账号，请登录。"
              : "邮箱或密码不正确，请重新输入。",
        );
        return;
      }
      location.replace(
        "/" +
          ([
            "#overview",
            "#stores",
            "#gsc",
            "#research",
            "#audit",
            "#impact",
            "#value",
            "#competition",
            "#reviews",
            "#studio",
            "#commerce",
            "#traffic",
            "#monitor",
            "#catalog",
            "#sources",
            "#data-check",
            "#alerts",
            "#services",
            "#preview",
            "#suggestions",
            "#plan",
          ].includes(location.hash)
            ? location.hash
            : ""),
      );
    } catch {
      fail("服务暂时不可用，请稍后重试。");
    } finally {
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
                stroke="#6be7c9"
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
          <h1 id="auth-title">{signup ? "创建账号" : "登录工作台"}</h1>
          <p>
            {signup
              ? "注册后即可添加你的第一家店铺。"
              : "使用 ShopifyGEO 账号管理你的店铺。"}
          </p>
          <form
            key={String(signup)}
            onSubmit={submit}
            aria-labelledby="auth-title"
          >
            {signup && (
              <>
                <label htmlFor="name">显示名称</label>
                <Input
                  className="field"
                  id="name"
                  name="name"
                  required
                  maxLength={60}
                  autoComplete="name"
                  placeholder="你希望使用的名称"
                />
              </>
            )}
            <label htmlFor="email">邮箱地址</label>
            <Input
              className="field"
              type="email"
              id="email"
              name="email"
              required
              autoComplete="username"
              placeholder="you@example.com"
              maxLength={254}
            />
            <label htmlFor="password">密码</label>
            <div className="pass">
              <Input
                className="field"
                id="password"
                type={shown ? "text" : "password"}
                name="password"
                required
                minLength={signup ? 10 : 1}
                maxLength={128}
                autoComplete={signup ? "new-password" : "current-password"}
                placeholder={signup ? "至少 10 个字符" : "输入密码"}
              />
              <button
                type="button"
                className="icon"
                aria-label={shown ? "隐藏密码" : "显示密码"}
                onClick={() => reveal(!shown)}
              >
                {shown ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <Button className="primary full" disabled={busy}>
              {busy ? "请稍候…" : signup ? "注册并登录" : "登录"}
              <ArrowRight size={17} />
            </Button>
          </form>
          {registrationOpen && (
            <div className="switch">
              {signup ? "已有账号？" : "第一次使用？"}
              <button
                className="link"
                disabled={busy}
                onClick={() => {
                  mode(!signup);
                  fail("");
                  reveal(false);
                }}
              >
                {signup ? "返回登录" : "创建账号"}
              </button>
            </div>
          )}
          <p className="muted">
            <LockKeyhole size={13} />
            Shopify 授权在登录后单独完成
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
