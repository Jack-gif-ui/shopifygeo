"use client";
import { demosEnabled } from "@/lib/demos";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { Input } from "./ui/input";
import { useConfirm } from "./Confirmation";
import { Checkbox } from "./ui/checkbox";
import { FieldSelect, type Option } from "./FieldSelect";
import { useEffect, useState, useRef } from "react";
import {
  ArrowRight,
  ArrowLeft,
  BookOpenText,
  Plus,
  CheckCircle2,
  Package,
  ArrowUpRight,
  Download,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import {
  brief,
  inspect,
  emptyCopy,
  manualDraft,
  recommend,
  stages,
  renderBody,
  readProfile,
  readCopy,
  type StudioData,
  type Story,
  type Copy,
  type Profile,
  type Idea,
} from "@/lib/studio";
import { heyice } from "@/lib/heyice";
import { seedKey } from "@/lib/research";
import Chain from "./Chain";
import { Composer } from "./Composer";
const localKey = "shopifygeo.heyice.v06";
const sections = ["内容机会", "文章管理", "品牌知识库", "模型与用量"];
type Blog = { id: string; title: string };
async function api(id: string, action: string, params: object = {}) {
  const res = await fetch("/api/studio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, action, ...params }),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "工作台连接失败");
  return result;
}
function sandbox(data: StudioData) {
  localStorage.setItem(
    localKey,
    JSON.stringify({ stories: data.stories, profile: data.profile }),
  );
  return data;
}
const sample = () => {
  const d = heyice(),
    stored = localStorage.getItem(localKey);
  if (stored) {
    const { profile, stories } = JSON.parse(stored);
    d.profile = readProfile(profile);
    d.stories = stories.map((s: Story) => ({
      ...s,
      content: readCopy(s.content),
    }));
  }
  return d;
};
function exportDraft(c: Copy, data: StudioData) {
  const url = URL.createObjectURL(
    new Blob([renderBody(c, data.products)], {
      type: "text/html;charset=utf-8",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = (c.title.replace(/[^a-z0-9]+/gi, "-") || "draft") + ".html";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
export default function Studio({ id }: { id?: string }) {
  const ask = useConfirm();
  const demo = !id;
  const [data, set] = useState<StudioData>(),
    [mode, tab] = useState(0),
    [active, select] = useState(""),
    [copy, edit] = useState<Copy>(emptyCopy),
    [busy, wait] = useState(false),
    [note, say] = useState(""),
    [preview, view] = useState(false);
  const [topic, setTopic] = useState("");
  const [model, choose] = useState(""),
    [proposal, propose] = useState<Copy>(),
    [blogs, list] = useState<Blog[]>(),
    [blog, target] = useState(""),
    [filter, search] = useState("");
  const [brand, update] = useState<Profile>();
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    async function start() {
      try {
        const d: StudioData = id ? (await api(id, "read")).data : sample();
        if (live) {
          set(d);
          update(d.profile);
          choose(d.models[0] ?? "");
          try {
            const raw = sessionStorage.getItem(seedKey(id));
            if (raw) {
              sessionStorage.removeItem(seedKey(id));
              const { title, keyword, outline } = JSON.parse(raw);
              const seed = brief(
                { title, keyword, intent: "", reason: "" },
                d.products,
              );
              edit(readCopy({ ...seed, outline }));
              tab(4);
              say("已带入搜索研究大纲，请核对商品与问题后保存。");
            }
          } catch {
            say("未能读取搜索大纲，请重新选择关键词。");
          }
        }
      } catch {
        if (live) {
          if (!id) {
            const d = heyice();
            set(d);
            update(d.profile);
            say("无法读取此浏览器中的示例草稿。");
          } else say("内容读取失败，请刷新工作台。");
        }
      }
    }
    start();
    return () => {
      live = false;
    };
  }, [id]);
  const item = data?.stories.find((s) => s.id === active);
  const dirty =
    mode === 4
      ? JSON.stringify(copy) !== JSON.stringify(item?.content ?? emptyCopy())
      : mode === 2 && JSON.stringify(brand) !== JSON.stringify(data?.profile);
  useEffect(() => {
    if (!dirty) return;
    const protect = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);
  if (!data || !brand)
    return <p role="status">{note || "正在读取选题与商品…"}</p>;
  const d = data;
  const status = item?.status ?? "draft",
    locked = !["draft", "review", "approved"].includes(status);
  const qa = inspect(
    copy,
    d.products,
    d.stories.filter((s) => s.id !== active).map((s) => s.content),
  );
  const available = recommend(copy.keyword + " " + copy.title, d.products)
    .filter(
      ({ p }) =>
        copy.products.includes(p.gid) ||
        p.title.toLowerCase().includes(filter.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(copy.products.includes(b.p.gid)) -
        Number(copy.products.includes(a.p.gid)),
    );
  async function go(n: number, c = emptyCopy(), story?: Story) {
    if (busy || (dirty && !(await ask("离开将丢失未保存的修改，继续吗？"))))
      return;
    tab(n);
    select(story?.id ?? "");
    edit(c);
    update(d.profile);
    view(!!story && story.status !== "draft");
    propose(undefined);
    search("");
    say("");
    list(undefined);
    target("");
    top.current?.scrollIntoView({ block: "start" });
  }
  function start(i: Idea) {
    const seed = i.example ?? brief(i, d.products);
    const existing = d.stories.find((s) => s.content.title === seed.title);
    go(4, existing?.content ?? seed, existing);
  }
  async function run(action: string, operation = "") {
    if (busy) return;
    wait(true);
    say("");
    try {
      if (action === "profile") {
        const profile = readProfile(brand);
        const next: StudioData = id
          ? (await api(id, action, { profile })).data
          : sandbox({ ...d, profile });
        set(next);
        update(next.profile);
        say("品牌资料已保存。");
        return;
      }
      if (action === "blogs" && id) {
        const result = await api(id, "blogs");
        list(result.blogs);
        target("");
        if (!result.blogs.length) say("这家店还没有博客。");
        return;
      }
      if (action === "topic" && id) {
        const picked = d.products.find((g) => g.gid === topic) ?? d.products[0];
        if (
          !picked ||
          !(await ask(
            "将品牌资料和此商品摘要发送给 " +
              model +
              " 生成一个选题与大纲，可能产生费用。继续吗？",
          ))
        )
          return;
        const result = await api(id, "generate", {
          model,
          operation: "topic",
          content: {
            ...emptyCopy(),
            title: picked.title.slice(0, 180),
            products: [picked.gid],
          },
        });
        set({ ...d, usage: result.usage });
        go(4, result.proposal);
        say("AI 选题已生成，可修改大纲或继续生成正文。");
        return;
      }
      if (action === "generate" && id) {
        if (
          !(await ask(
            "将品牌资料、当前文章和所选商品发送给 " +
              model +
              " 生成建议，可能产生费用。继续吗？",
          ))
        )
          return;
        const result = await api(id, action, {
          operation,
          content: copy,
          model,
        });
        set({ ...d, usage: result.usage });
        propose(result.proposal);
        say("已生成新版本。对照预览后决定是否采用。");
        return;
      }
      if (
        action === "save" &&
        item &&
        status !== "draft" &&
        !(await ask("保存修改会撤回审核，继续吗？"))
      )
        return;
      if (
        action === "approve" &&
        !(await ask("我已核对标题、商品资料、相关承诺及链接，确认通过审核？"))
      )
        return;
      if (
        action === "send" &&
        !(await ask(
          demo
            ? "模拟建立一篇未发布草稿？不会连接 Shopify。"
            : "在 " +
                d.domain +
                " 的「" +
                blogs?.find((b) => b.id === blog)?.title +
                "」创建未发布草稿？",
        ))
      )
        return;
      const content = readCopy(copy);
      let next: StudioData, record: Story;
      if (id) {
        const result = await api(id, action, {
          content,
          confirmed: true,
          storyId: item?.id,
          revision: item?.revision,
          blogId: blog,
        });
        next = result.data;
        record = next.stories.find((s) => s.id === result.current)!;
      } else {
        const state: Record<string, string> = {
          save: "draft",
          review: "review",
          approve: "approved",
          send: "simulated",
        };
        record = {
          id: item?.id ?? crypto.randomUUID(),
          revision: (item?.revision ?? 0) + 1,
          status: state[action],
          content,
          updatedAt: new Date().toISOString(),
        };
        next = sandbox({
          ...d,
          stories: [record, ...d.stories.filter((s) => s.id !== record.id)],
        });
      }
      set(next);
      select(record.id);
      edit(record.content);
      view(record.status !== "draft");
      propose(undefined);
      say(
        record.status === "simulated"
          ? "已完成模拟交付，没有写入 Shopify。"
          : record.status === "approved" && action === "send"
            ? "Shopify 拒绝了请求，请核对博客与字段。"
            : "已保存 · " + stages[record.status],
      );
    } catch (e) {
      say(e instanceof Error ? e.message : "操作未完成，请重试。");
    } finally {
      wait(false);
    }
  }
  const setField = (k: keyof Copy, v: string) => edit({ ...copy, [k]: v });
  const modelField = (
    <label>
      写作模型
      <FieldSelect
        value={model}
        onValueChange={(next) => choose(next)}
        disabled={!d.models.length}
        label="写作模型"
        className="w-full h-10"
        options={
          d.models.length
            ? d.models.map((m) => [m, m])
            : [["", demo ? "离线样稿" : "手动写作 · 模型未配置"]]
        }
      />
    </label>
  );
  const noProducts = (
    <>
      暂无可关联的在线商品。
      {d.unlinked > 0 &&
        "有 " + d.unlinked + " 件商品缺少当前主域名下的可用网址。"}
      请核对销售渠道并在<a href="#catalog">页面诊断</a>同步目录。
    </>
  );
  return (
    <div ref={top} className="ice" aria-busy={busy}>
      {mode !== 4 && (
        <>
          {demo ? (
            <section className="ice-banner">
              <Chain />
              <div>
                <span>HEYICE　/　HIP HOP JEWELRY</span>
                <h1>嘻哈首饰内容工作室</h1>
                <p>英文市场 · 3 个选题 · {d.products.length} 件商品</p>
                <button onClick={() => start(d.ideas[0])}>
                  打开对比指南 <ArrowRight size={16} />
                </button>
              </div>
            </section>
          ) : (
            <div className="ice-strip">
              <BookOpenText size={22} />
              <div>
                <b>{d.profile.name} · 内容工作室</b>
                <p>从店铺数据和商品出发，编写并审核英文文章。</p>
              </div>
              {demosEnabled && (
                <a href="/heyice" target="_blank" rel="noreferrer">
                  体验 HeyIce 嘻哈首饰案例 <ArrowUpRight size={16} />
                </a>
              )}
            </div>
          )}
        </>
      )}
      {demo && (
        <p className="ice-disclaimer">
          HeyIce 独立示例 ·
          商品链接来自公开站，选题与文案为编辑样稿。仅保存在当前浏览器，不调用模型或写入
          Shopify。
        </p>
      )}
      <div className="ice-bar">
        {mode === 4 ? (
          <>
            <Button
              variant="outline"
              className="control"
              disabled={busy}
              onClick={() => go(1)}
            >
              <ArrowLeft size={16} />
              文章管理
            </Button>
            <b>
              {stages[status]}
              {dirty ? " · 未保存" : ""}
            </b>
            <Button
              variant="outline"
              className="control"
              onClick={() => exportDraft(copy, d)}
            >
              <Download size={15} />
              导出 HTML
            </Button>
            {!locked && (
              <Button
                className="primary"
                disabled={busy || !copy.title.trim()}
                onClick={() => run("save")}
              >
                保存草稿
              </Button>
            )}
          </>
        ) : (
          <>
            <div className="ice-nav">
              {sections.map((name, i) => (
                <button
                  key={name}
                  aria-pressed={mode === i}
                  disabled={busy}
                  onClick={() => {
                    if (mode !== i) go(i);
                  }}
                >
                  {name}
                  {i === 1 ? " · " + d.stories.length : ""}
                </button>
              ))}
            </div>
            <Button className="primary" onClick={() => go(4)} disabled={busy}>
              <Plus size={16} />
              新建文章
            </Button>
          </>
        )}
      </div>
      {(busy || note) && (
        <div role="status" className="ice-info">
          {busy ? "处理中，请稍候…" : note}
        </div>
      )}
      {mode === 0 && (
        <>
          {!demo && d.models.length > 0 && d.products.length > 0 && (
            <section className="ice-box card">
              <h2>
                <Sparkles size={16} />
                AI 选题
              </h2>
              <label>
                目标商品
                <FieldSelect
                  value={topic || d.products[0]?.gid}
                  onValueChange={(next) => setTopic(next)}
                  label="目标商品"
                  className="w-full h-10"
                  options={d.products.map((p) => [p.gid, p.title])}
                />
              </label>
              {modelField}
              <Button
                variant="outline"
                className="control"
                disabled={busy}
                onClick={() => run("topic")}
              >
                生成选题与大纲
              </Button>
            </section>
          )}
          <div className="ice-sub">
            <h2>
              {demo ? "编辑选题" : "本店选题"} <small>{d.ideas.length}</small>
            </h2>
            <p>
              {demo
                ? "点击选题即可编辑完整英文样稿。"
                : "搜索与流量参考截至 3 天前的 28 天，商品选题不代表搜索需求。"}
            </p>
          </div>
          {d.ideas.map((i, n) => (
            <article className="card ice-idea" key={n}>
              <span className="ice-num">{String(n + 1).padStart(2, "0")}</span>
              <div>
                <span className="ice-chip">{i.intent}</span>
                <h3>{i.title}</h3>
                <p>{i.reason}</p>
                <small>{i.keyword}</small>
                {i.target && (
                  <a href={i.target} target="_blank" rel="noreferrer">
                    原页面 ↗
                  </a>
                )}
              </div>
              <Button
                variant="outline"
                className="control"
                onClick={() => start(i)}
              >
                {i.example ? "打开样稿" : "开始写作"}
                <ArrowRight size={15} />
              </Button>
            </article>
          ))}
          {!d.ideas.length && (
            <div className="card ice-box">
              <h2>先从一篇文章开始</h2>
              <p>{noProducts}</p>
              <p>也可以新建文章，或在流量归因中创建优化任务，再回到这里。</p>
            </div>
          )}
        </>
      )}
      {mode === 1 && (
        <div className="card ice-box">
          <h2>文章与交付记录</h2>
          {!d.stories.length && (
            <p>暂无文章。选择一个内容机会或新建文章，保存后会出现在这里。</p>
          )}
          {d.stories.map((s) => (
            <button
              className="ice-record"
              key={s.id}
              onClick={() => go(4, s.content, s)}
            >
              <span className="ice-chip">{stages[s.status]}</span>
              <span>
                {s.content.title}
                <small>
                  {new Date(s.updatedAt).toLocaleString("zh-CN")} · v
                  {s.revision} {s.remoteId}
                </small>
              </span>
              <ArrowRight size={16} />
            </button>
          ))}
        </div>
      )}
      {mode === 2 && (
        <form
          className="card ice-box"
          onSubmit={(e) => {
            e.preventDefault();
            run("profile");
          }}
        >
          <fieldset disabled={busy}>
            <legend>品牌知识库</legend>
            <p>用于生成英文文章和核对署名。请勿填写客户资料或密钥。</p>
            {(["name", "audience", "voice", "rules"] as const).map((k, i) => (
              <label key={k}>
                {
                  [
                    "品牌名称 / 署名",
                    "市场与目标读者",
                    "写作风格",
                    "商品事实与禁用承诺",
                  ][i]
                }
                <Textarea
                  className="field-sizing-fixed"
                  required={i === 0}
                  maxLength={i ? 2000 : 80}
                  rows={i ? 3 : 1}
                  value={brand[k]}
                  onChange={(e) => update({ ...brand, [k]: e.target.value })}
                />
              </label>
            ))}
            <Button className="primary">保存品牌资料</Button>
          </fieldset>
        </form>
      )}
      {mode === 3 && (
        <section className="card ice-box">
          <h2>模型与用量</h2>
          {modelField}
          <p>
            {demo
              ? "案例可离线使用，所有范文均为预先编写。"
              : "服务端可配置 OpenAI 或 Gemini，按店铺启用。仅在点击生成并确认后发起请求。模型选择对本次编辑生效。"}
          </p>
          <h3>本店累计用量</h3>
          {!d.usage.length && <p>暂无已记录的模型用量。</p>}
          {d.usage.map((u) => (
            <p key={u.model}>
              {u.model} · 输入 {u.input} / 输出 {u.output} tokens ·{" "}
              {u.cost == null ? "费用未知" : "估算 USD " + u.cost.toFixed(4)}
            </p>
          ))}
        </section>
      )}
      {mode === 4 && (
        <div className="ice-grid">
          <section className="card ice-box">
            <div className="ice-nav">
              <button aria-pressed={!preview} onClick={() => view(false)}>
                编辑
              </button>
              <button aria-pressed={preview} onClick={() => view(true)}>
                文章预览
              </button>
              <small>{copy.body.match(/\S+/g)?.length ?? 0} words</small>
            </div>
            {preview ? (
              <Article p={copy} d={d} />
            ) : (
              <fieldset disabled={busy || locked}>
                <legend className="sr-only">编辑英文文章</legend>
                <label>
                  文章标题
                  <Input
                    className="h-10"
                    value={copy.title}
                    maxLength={200}
                    onChange={(e) => setField("title", e.target.value)}
                  />
                </label>
                <label>
                  目标关键词
                  <Input
                    className="h-10"
                    value={copy.keyword}
                    maxLength={180}
                    onChange={(e) => setField("keyword", e.target.value)}
                  />
                </label>
                <label>
                  写作大纲
                  <Textarea
                    className="field-sizing-fixed"
                    rows={4}
                    maxLength={3000}
                    value={copy.outline}
                    onChange={(e) => setField("outline", e.target.value)}
                  />
                </label>
                <Composer
                  value={copy.body}
                  change={(v) => setField("body", v)}
                />
                <label>
                  SEO 标题 · {copy.seo.length} 字符
                  <Input
                    className="h-10"
                    maxLength={120}
                    value={copy.seo}
                    onChange={(e) => setField("seo", e.target.value)}
                  />
                </label>
                <label>
                  Meta 描述 · {copy.description.length} 字符
                  <Textarea
                    className="field-sizing-fixed"
                    maxLength={320}
                    rows={3}
                    value={copy.description}
                    onChange={(e) => setField("description", e.target.value)}
                  />
                </label>
              </fieldset>
            )}
            {proposal && (
              <div className="ice-proposal">
                <h2>AI 建议版本</h2>
                <Article p={proposal} d={d} />
                <Button
                  className="primary"
                  onClick={() => {
                    edit(proposal);
                    propose(undefined);
                    view(false);
                    say("已采用建议，请保存草稿。");
                  }}
                >
                  采用此版本
                </Button>{" "}
                <Button
                  variant="outline"
                  className="control"
                  onClick={() => {
                    propose(undefined);
                    say("");
                  }}
                >
                  保留原稿
                </Button>
              </div>
            )}
          </section>
          <div className="ice-rail">
            {!locked && !preview && (
              <section className="card ice-box">
                <h2>
                  <Sparkles size={17} />
                  写作助手
                </h2>
                {modelField}
                {d.models.length ? (
                  <div className="ice-buttons">
                    {["write", "rewrite", "expand", "polish"].map((op, i) => (
                      <Button
                        variant="outline"
                        key={op}
                        className="control"
                        disabled={
                          busy ||
                          !copy.title ||
                          !qa.selected.length ||
                          !!(i && !copy.body)
                        }
                        onClick={() => run("generate", op)}
                      >
                        {["生成全文", "改写", "扩写", "润色"][i]}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <p>
                    {demo
                      ? "可直接编辑样稿。"
                      : "配置模型前可先撰写大纲和正文。"}
                  </p>
                )}
                {!copy.body && (
                  <Button
                    variant="outline"
                    className="control"
                    disabled={!copy.outline}
                    onClick={() => edit(manualDraft(copy))}
                  >
                    按大纲插入章节
                  </Button>
                )}
              </section>
            )}
            <section className="card ice-box">
              <h2>
                <Package size={17} />
                商品关联 · {copy.products.length}/6
              </h2>
              <p>按标题与关键词推荐。所选商品会在文末生成链接。</p>
              {d.products.length > 6 && (
                <label>
                  筛选商品
                  <Input
                    className="h-10"
                    type="search"
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
              )}
              {!d.products.length && <p>{noProducts}</p>}
              {available.slice(0, 30).map(({ p, score }) => (
                <div className="ice-product" key={p.gid}>
                  <label>
                    <Checkbox
                      checked={copy.products.includes(p.gid)}
                      disabled={
                        busy ||
                        locked ||
                        (copy.products.length >= 6 &&
                          !copy.products.includes(p.gid))
                      }
                      onCheckedChange={(checked) =>
                        edit({
                          ...copy,
                          products:
                            checked === true
                              ? [...copy.products, p.gid]
                              : copy.products.filter((v) => v !== p.gid),
                        })
                      }
                    />
                    {p.title}
                  </label>
                  <p>{p.excerpt || "暂无商品摘要"}</p>
                  <a href={p.url} target="_blank" rel="noreferrer">
                    {score > 0 ? "相关推荐 · " : ""}核对商品 ↗
                  </a>
                </div>
              ))}
              {copy.products
                .filter((gid) => !d.products.some((p) => p.gid === gid))
                .map((gid) => (
                  <button
                    className="link"
                    disabled={locked}
                    key={gid}
                    onClick={() =>
                      edit({
                        ...copy,
                        products: copy.products.filter((v) => v !== gid),
                      })
                    }
                  >
                    移除失效商品 · {gid}
                  </button>
                ))}
            </section>
            <section className="card ice-box">
              <h2>
                <ShieldCheck size={17} />
                内容审核
              </h2>
              {!qa.errors.length && (
                <span className="ice-pass">
                  <CheckCircle2 size={15} />
                  基础检查通过
                </span>
              )}
              {qa.errors.map((e, i) => (
                <p key={i} className="ice-error">
                  {e}
                </p>
              ))}
              {qa.tips.map((t) => (
                <p key={t}>{t}</p>
              ))}
              <p>
                仅检查部分规格、风险词及本地重复稿。请人工核对商品事实、链接与品牌承诺。
              </p>
              {status === "draft" && (
                <Button
                  className="primary"
                  disabled={busy || dirty || !item || !!qa.errors.length}
                  onClick={() => run("review")}
                >
                  提交审核
                </Button>
              )}
              {dirty && <p>请先保存修改，再提交审核。</p>}
              {status === "review" && (
                <Button
                  className="primary"
                  disabled={busy || dirty || !!qa.errors.length}
                  onClick={() => run("approve")}
                >
                  确认审核通过
                </Button>
              )}
              {status === "approved" &&
                (demo ? (
                  <Button
                    className="primary"
                    disabled={dirty || busy}
                    onClick={() => run("send")}
                  >
                    模拟创建 Shopify 草稿
                  </Button>
                ) : !d.write ? (
                  <p>
                    草稿写入未开启，请在<a href="#services">服务配置</a>
                    核对写入权限。
                  </p>
                ) : !blogs ? (
                  <Button
                    variant="outline"
                    className="control"
                    disabled={busy || dirty}
                    onClick={() => run("blogs")}
                  >
                    读取 Shopify 博客
                  </Button>
                ) : (
                  <>
                    <label>
                      目标博客
                      <FieldSelect
                        value={blog}
                        onValueChange={(next) => target(next)}
                        label="目标博客"
                        className="w-full h-10"
                        options={[
                          ["", "请选择"],
                          ...blogs.map((b): Option => [b.id, b.title]),
                        ]}
                      />
                    </label>
                    <Button
                      className="primary"
                      disabled={!blog || dirty || busy}
                      onClick={() => run("send")}
                    >
                      创建 Shopify 草稿
                    </Button>
                  </>
                ))}
              {item?.remoteId && <p>Shopify 草稿 · {item.remoteId}</p>}
              {["uncertain", "sending"].includes(status) && (
                <p>请在 Shopify 后台核对草稿。已阻止重复发送。</p>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
function Article({ p, d }: { p: Copy; d: StudioData }) {
  return (
    <article className="ice-reader" lang="en">
      <h2>{p.title}</h2>
      <div dangerouslySetInnerHTML={{ __html: renderBody(p, d.products) }} />
    </article>
  );
}
