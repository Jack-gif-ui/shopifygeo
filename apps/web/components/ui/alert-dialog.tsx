"use client";

import { useRef } from "react";
import { AlertDialog as Primitive } from "radix-ui";
import { buttonVariants } from "./button";
import { cn } from "@/lib/utils";

export function AlertDialog({
  message,
  onResult,
}: {
  message: string;
  onResult: (accepted: boolean) => void;
}) {
  const previous = useRef<HTMLElement | null>(null);
  return (
    <Primitive.Root
      open
      onOpenChange={(open) => {
        if (!open) onResult(false);
      }}
    >
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-50 bg-black/20" />
        <Primitive.Content
          data-ui="confirmation"
          onOpenAutoFocus={() => {
            previous.current = document.activeElement as HTMLElement;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            previous.current?.focus({ preventScroll: true });
          }}
          className="fixed top-1/2 left-1/2 z-50 w-[min(26rem,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-popover p-5 text-popover-foreground shadow-lg"
        >
          <Primitive.Title className="text-base font-semibold">
            确认操作
          </Primitive.Title>
          <Primitive.Description className="mt-2 max-h-[50vh] overflow-auto text-sm leading-6 wrap-anywhere text-muted-foreground">
            {message}
          </Primitive.Description>
          <div className="mt-5 flex justify-end gap-2">
            <Primitive.Cancel
              className={cn(
                buttonVariants({ variant: "outline" }),
                "rounded-md",
              )}
            >
              取消
            </Primitive.Cancel>
            <Primitive.Action
              className={cn(buttonVariants(), "rounded-md")}
              onClick={() => onResult(true)}
            >
              确认
            </Primitive.Action>
          </div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
