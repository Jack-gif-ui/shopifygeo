"use client";

import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";

type Props = {
  label: string;
  options: readonly [value: string, label: string, disabled?: boolean][];
  disabled?: boolean;
} & (
  | { value: string; onValueChange: (value: string) => void }
  | { name: string; defaultValue: string }
);

// Radix reserves the empty string for clearing the selection. Keep "全部"
// empty in the existing filters and in the submitted GSC FormData.
const all = "__all__";

export function ResearchSelect(props: Props) {
  const [field, setField] = useState(
    "defaultValue" in props ? props.defaultValue : "",
  );
  const value = "value" in props ? props.value : field;
  const change = "onValueChange" in props ? props.onValueChange : setField;
  return (
    <>
      {"name" in props && (
        <input
          type="hidden"
          name={props.name}
          value={field}
          disabled={
            props.disabled ||
            props.options.some(([key, , disabled]) => key === field && disabled)
          }
        />
      )}
      <Select
        value={value || all}
        disabled={props.disabled}
        onValueChange={(next) => change(next === all ? "" : next)}
      >
        <SelectTrigger
          aria-label={props.label}
          className="min-w-0 max-w-full bg-background text-foreground hover:bg-muted data-[size=default]:h-10 data-[state=open]:border-ring [&_[data-slot=select-value]]:truncate"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent
          position="popper"
          align="start"
          sideOffset={2}
          className="max-w-(--radix-select-content-available-width) p-1 text-foreground"
        >
          {props.options.map(([id, text, disabled]) => (
            <SelectItem
              key={id}
              value={id || all}
              disabled={disabled}
              className="wrap-anywhere data-highlighted:bg-accent data-highlighted:text-accent-foreground"
            >
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}
