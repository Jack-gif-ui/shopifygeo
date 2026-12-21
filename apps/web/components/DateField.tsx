"use client";

import { useEffect, useRef, useState } from "react";
import { format, isValid, parseISO } from "date-fns";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { FieldSelect } from "./FieldSelect";
import { Calendar } from "./ui/calendar";
import { Input } from "./ui/input";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "./ui/popover";

type Props = {
  label: string;
  name?: string;
  min?: string;
  max: string;
  disabled?: boolean;
  withTime?: boolean;
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
};

export function DateField({
  label,
  name,
  min,
  max,
  disabled,
  withTime,
  defaultValue = "",
  value,
  onValueChange,
}: Props) {
  const [draft, setDraft] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const moveToDay = useRef(false);
  const raw = value ?? draft;
  const change = onValueChange ?? setDraft;
  const day = raw.slice(0, 10);
  const parsed = parseISO(day);
  const selected =
    /^\d{4}-\d{2}-\d{2}$/.test(day) && isValid(parsed) ? parsed : undefined;
  const last = max.slice(0, 10);
  const first = min?.slice(0, 10);
  const pattern = withTime ? "yyyy-MM-dd'T'HH:mm" : "yyyy-MM-dd";
  const datetime = parseISO(raw);
  const valid = isValid(datetime) && format(datetime, pattern) === raw;
  const today = format(new Date(), "yyyy-MM-dd");
  const time = raw.match(/T([01]\d|2[0-3]):[0-5]\d$/)?.[0] ?? "T00:00";
  const base = selected ? day : last;
  const hour = time.slice(1, 3);
  const minute = time.slice(4);
  const clockOptions = (count: number, limit: number) =>
    Array.from({ length: count }, (_, index): [string, string, boolean] => {
      const text = String(index).padStart(2, "0");
      return [text, text, index > limit];
    });
  function focusDate() {
    popup.current
      ?.querySelector<HTMLButtonElement>(
        'button[tabindex="0"]:not(:disabled), [role="gridcell"][aria-selected=true] button:not(:disabled)',
      )
      ?.focus();
  }
  const error = !raw
    ? ""
    : !valid
      ? withTime
        ? "请输入有效日期与时间，例如 2025-01-31 14:30"
        : "请输入有效日期，例如 2025-01-31"
      : min && raw < min
        ? "不能早于 " + min
        : raw > max
          ? "不能晚于 " + max.replace("T", " ")
          : "";
  useEffect(() => {
    input.current?.setCustomValidity(error);
  }, [error]);
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const reset = () => {
      setDraft(defaultValue);
      setOpen(false);
    };
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [defaultValue]);

  // Keep calendar days local. Only the existing sampling form converts its
  // local timestamp to an instant; report dates must never shift time zones.
  function pick(date: Date) {
    const next = format(date, "yyyy-MM-dd");
    change(withTime ? (next + time > max ? max : next + time) : next);
    if (!withTime) setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <span
          className={cn(
            "relative inline-flex max-w-full items-center",
            withTime ? "w-48" : "w-35",
          )}
        >
          <Input
            ref={input}
            type="text"
            autoComplete="off"
            spellCheck={false}
            required
            aria-label={label}
            disabled={disabled}
            placeholder={withTime ? "YYYY-MM-DD HH:mm" : "YYYY-MM-DD"}
            className="h-9 min-h-0 rounded-md bg-background pr-9 text-[13px]! text-foreground tabular-nums focus-visible:ring-1 focus-visible:ring-ring"
            value={raw.replace("T", " ")}
            onChange={(e) => change(e.target.value.replace(" ", "T"))}
            onClick={() => {
              moveToDay.current = false;
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                moveToDay.current = true;
                if (open) focusDate();
                else setOpen(true);
              }
            }}
          />
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={disabled}
              aria-label="打开日历"
              title={label}
              onClick={() => {
                moveToDay.current = true;
              }}
              className="absolute right-1 rounded-md text-muted-foreground hover:text-foreground"
            >
              <CalendarDays aria-hidden className="size-4" />
            </Button>
          </PopoverTrigger>
        </span>
      </PopoverAnchor>
      {name && (
        <input name={name} type="hidden" disabled={disabled} value={raw} />
      )}
      <PopoverContent
        ref={popup}
        align="start"
        sideOffset={6}
        collisionPadding={12}
        aria-label={label + "日历"}
        className="w-fit gap-2 rounded-lg border border-border p-3 shadow-md ring-0"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          if (moveToDay.current) focusDate();
        }}
      >
        <Calendar
          mode="single"
          required
          selected={selected}
          defaultMonth={
            selected && day <= last && (!first || day >= first)
              ? selected
              : parseISO(last)
          }
          startMonth={first ? parseISO(first) : undefined}
          endMonth={parseISO(last)}
          disabled={[
            { after: parseISO(last) },
            ...(first ? [{ before: parseISO(first) }] : []),
          ]}
          onSelect={pick}
        />
        {withTime && (
          <div className="flex items-center gap-1 border-t pt-2">
            <span className="mr-auto text-xs text-muted-foreground">
              本地时间
            </span>
            <FieldSelect
              label="小时"
              value={hour}
              options={clockOptions(
                24,
                base === last ? Number(max.slice(11, 13)) : 23,
              )}
              onValueChange={(h) => {
                const next = base + "T" + h + ":" + minute;
                change(next > max ? max : next);
              }}
            />
            <span aria-hidden>:</span>
            <FieldSelect
              label="分钟"
              value={minute}
              options={clockOptions(
                60,
                base === last && hour === max.slice(11, 13)
                  ? Number(max.slice(14))
                  : 59,
              )}
              onValueChange={(m) => change(base + "T" + hour + ":" + m)}
            />
          </div>
        )}
        <div className="flex justify-between border-t pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            disabled={!raw}
            onClick={() => {
              change("");
              setOpen(false);
            }}
          >
            清除
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={today > last || (!!first && today < first)}
            onClick={() => pick(new Date())}
          >
            今天
          </Button>
          {withTime && (
            <Button type="button" size="sm" onClick={() => setOpen(false)}>
              完成
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
