import { Textarea } from "./ui/textarea";
import { useRef, useState, type KeyboardEvent } from "react";
const tools = [
  ["二级标题", "## ", ""],
  ["三级标题", "### ", ""],
  ["加粗", "**", "**"],
  ["项目列表", "- ", ""],
];
export function Composer({
  value,
  change,
}: {
  value: string;
  change: (s: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const native =
    typeof HTMLElement !== "undefined" && "focusGroup" in HTMLElement.prototype;
  const [pos, move] = useState(0);
  function apply([, prefix, suffix]: string[]) {
    const el = ref.current!;
    const a = el.selectionStart,
      b = el.selectionEnd;
    const start = suffix ? a : value.lastIndexOf("\n", a - 1) + 1;
    const text = value.slice(start, b);
    const next = prefix + text + suffix;
    if (value.length - b + start + next.length > 45000) return;
    change(value.slice(0, start) + next + value.slice(b));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, b + prefix.length);
    });
  }
  function keys(e: KeyboardEvent<HTMLDivElement>) {
    if (native) return;
    const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const n = tools.length;
    const dest = delta
      ? (pos + delta + n) % n
      : e.key === "Home"
        ? 0
        : e.key === "End"
          ? n - 1
          : -1;
    if (dest >= 0) {
      e.preventDefault();
      e.currentTarget.querySelectorAll("button")[dest].focus();
    }
  }
  return (
    <div className="ice-composer">
      <label htmlFor="ice-body">英文正文</label>
      <div
        role="toolbar"
        aria-label="插入正文格式"
        {...{ focusgroup: "toolbar wrap" }}
        onKeyDown={keys}
      >
        {tools.map((t, i) => (
          <button
            key={t[0]}
            type="button"
            tabIndex={native ? undefined : pos === i ? 0 : -1}
            onFocus={() => move(i)}
            onClick={() => apply(t)}
          >
            {t[0]}
          </button>
        ))}
      </div>
      <Textarea
        className="field-sizing-fixed"
        id="ice-body"
        ref={ref}
        value={value}
        onChange={(e) => change(e.target.value)}
        rows={15}
        maxLength={45000}
        placeholder="在这里撰写英文正文，或根据大纲生成初稿…"
      />
    </div>
  );
}
