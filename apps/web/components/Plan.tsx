import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { FieldSelect } from "./FieldSelect";
import { useState } from "react";
import { Plus, ArrowRight, SquarePen } from "lucide-react";
import type { Row } from "@/lib/metrics";
export type Task = {
  suggestionUrl?: string | null;
  id: string;
  title: string;
  url: string;
  body: string;
  state: string;
};
export const taskKey = "shopifygeo.demo.tasks.v1";
export function createDraft(row?: Row): Task {
  return {
    id: crypto.randomUUID(),
    title: row ? "优化 " + row.title : "",
    url: row?.url ?? "",
    body: row ? "目标问题\n" + row.question + "\n\n优化计划\n" : "",
    state: "待处理",
  };
}
export function Plan({
  remote = false,
  tasks,
  edit,
}: {
  remote?: boolean;
  tasks: Task[];
  edit: (t: Task) => void;
}) {
  return (
    <section className="card inner">
      <header>
        <h2>
          {remote ? "店铺内容任务" : "本地内容任务"}{" "}
          <small>{tasks.length}</small>
        </h2>
        <Button className="primary" onClick={() => edit(createDraft())}>
          <Plus size={16} />
          新建任务
        </Button>
      </header>
      <p>
        {remote
          ? "草稿保存在当前店铺的数据库中。"
          : "本地草稿保存在当前浏览器，可随时编辑。"}
        不会发布到 Shopify。
      </p>
      {!tasks.length ? (
        <div className="empty">
          <SquarePen size={34} />
          <h3>建立第一条内容任务</h3>
          <p>从页面详情创建优化任务，也可以直接撰写新文章。</p>
        </div>
      ) : (
        tasks.map((t) => (
          <button className="task" key={t.id} onClick={() => edit(t)}>
            <span className="tag">{t.state}</span>
            <b>{t.title}</b>
            <ArrowRight size={17} />
          </button>
        ))
      )}
    </section>
  );
}
export function Editor({
  remote = false,
  initial,
  exists,
  save,
  remove,
}: {
  remote?: boolean;
  initial: Task;
  exists: boolean;
  save: (task: Task) => void;
  remove: () => void;
}) {
  const [t, set] = useState(initial),
    [confirm, ask] = useState(false);
  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault();
        if (t.title.trim()) save({ ...t, title: t.title.trim() });
      }}
    >
      <label>
        任务标题
        <Input
          className="field"
          autoFocus
          required
          maxLength={200}
          value={t.title}
          onChange={(e) => set({ ...t, title: e.target.value })}
        />
      </label>
      <label>
        {t.suggestionUrl
          ? "关联页面（来自优化建议，固定网址）"
          : "关联页面（可选）"}
        <Input
          className="field"
          type="url"
          readOnly={!!t.suggestionUrl}
          value={t.url}
          onChange={(e) => set({ ...t, url: e.target.value })}
        />
      </label>
      <label>
        状态
        <FieldSelect
          className="w-full"
          value={t.state}
          onValueChange={(next) => set({ ...t, state: next })}
          label="状态"
          options={["待处理", "撰写中", "待审核", "已完成"].map((v) => [v, v])}
        />
      </label>
      {remote && t.state === "已完成" && (
        <p>
          关联已连接店铺的主域名网址后，保存时将建立第 7、14、28
          天的复查计划。重新打开任务或更换网址会重置计划。
        </p>
      )}
      <label>
        内容草稿
        <Textarea
          className="field"
          rows={8}
          value={t.body}
          onChange={(e) => set({ ...t, body: e.target.value })}
        />
      </label>
      <div className="actions">
        {exists && (
          <button
            type="button"
            className="error"
            onClick={() => (confirm ? remove() : ask(true))}
          >
            {confirm ? "确认删除" : "删除任务"}
          </button>
        )}
        <Button disabled={!t.title.trim()} className="primary">
          {remote ? "保存到店铺" : "保存到本机"}
        </Button>
      </div>
    </form>
  );
}
