"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";

export type Option = [value: string | number, text: string, disabled?: boolean];
type Props = {
  label?: string;
  id?: string;
  options: readonly Option[];
  disabled?: boolean;
  required?: boolean;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
} & (
  | {
      value: string | number | undefined;
      onValueChange: (value: string) => void;
    }
  | { name: string; defaultValue?: string | number }
);

// Encode every option, including the empty "全部" value. Only the original
// value is submitted. A disabled empty option is a required placeholder.
export function FieldSelect(props: Props) {
  const initial = String(
    ("defaultValue" in props ? props.defaultValue : undefined) ??
      props.options[0]?.[0] ??
      "",
  );
  const [field, setField] = useState(initial);
  const control = useRef<HTMLInputElement>(null);
  const value = "value" in props ? String(props.value ?? "") : field;
  const change = "onValueChange" in props ? props.onValueChange : setField;
  const placeholder =
    props.required &&
    props.options.find(([key, , disabled]) => key === "" && disabled);
  const current = props.options.find(([key]) => String(key) === value);

  useEffect(() => {
    const form = control.current?.form;
    if (!form) return;
    const reset = () => setField(initial);
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [initial]);

  return (
    <>
      <Select
        value={placeholder && !value ? "" : "v:" + value}
        required={props.required}
        disabled={props.disabled}
        onValueChange={(next) => {
          if (next.startsWith("v:")) change(next.slice(2));
        }}
      >
        <SelectTrigger
          id={props.id}
          ref={props.ref}
          aria-label={props.label}
          title={current?.[1]}
          className={cn(
            "min-w-0 max-w-full rounded-md bg-background text-[13px] text-foreground hover:bg-muted data-[state=open]:border-ring [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:truncate",
            props.className,
          )}
        >
          <SelectValue placeholder={placeholder ? placeholder[1] : undefined} />
        </SelectTrigger>
        <SelectContent
          position="popper"
          align="start"
          sideOffset={2}
          className="max-h-[min(22rem,var(--radix-select-content-available-height))] max-w-[min(36rem,var(--radix-select-content-available-width))] p-1 text-foreground"
        >
          {props.options.map(([id, text, disabled]) => (
            <SelectItem
              key={id}
              value={"v:" + id}
              disabled={disabled}
              className="wrap-anywhere data-highlighted:bg-accent data-highlighted:text-accent-foreground"
            >
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {"name" in props && (
        <input
          ref={control}
          type="hidden"
          name={props.name}
          value={field}
          disabled={props.disabled || !current || current[2]}
        />
      )}
    </>
  );
}
