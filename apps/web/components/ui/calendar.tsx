"use client";

import { DayPicker, type DayPickerProps } from "react-day-picker";
import { zhCN } from "react-day-picker/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "./button";

export function Calendar({ className, classNames, ...props }: DayPickerProps) {
  const nav = cn(
    buttonVariants({ variant: "ghost", size: "icon-sm" }),
    "rounded-md aria-disabled:opacity-30",
  );
  return (
    <DayPicker
      locale={zhCN}
      weekStartsOn={1}
      showOutsideDays
      className={cn("w-fit select-none text-sm tabular-nums", className)}
      classNames={{
        months: "relative",
        nav: "absolute inset-x-0 top-0 flex justify-between",
        button_previous: nav,
        button_next: nav,
        month_caption:
          "mx-8 mb-2 flex h-7 items-center justify-center font-semibold",
        month_grid: "border-collapse",
        weekday: "size-9 text-center text-xs font-normal text-muted-foreground",
        day: "size-9 p-0 text-center",
        day_button: cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "mx-auto rounded-md font-normal focus-visible:ring-2 focus-visible:ring-ring",
        ),
        selected:
          "[&_button]:bg-primary [&_button]:font-medium [&_button]:text-primary-foreground",
        today:
          "[&:not([aria-selected=true])_button]:bg-muted [&_button]:font-semibold",
        outside: "text-muted-foreground",
        disabled: "opacity-35",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? (
            <ChevronLeft aria-hidden className="size-4" />
          ) : (
            <ChevronRight aria-hidden className="size-4" />
          ),
      }}
      {...props}
    />
  );
}
