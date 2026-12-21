"use client";

import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { X } from "lucide-react";

export function WorkspaceDialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string | null;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const previous = useRef<HTMLElement | null>(null);
  return (
    <Dialog
      open={!!title}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        key={title}
        showCloseButton={false}
        aria-describedby={undefined}
        className={cn(
          "workspace-modal max-h-[88dvh] overflow-y-auto overscroll-contain rounded-lg p-0 text-foreground tabular-nums sm:max-w-[540px]",
          wide && "library wrap-anywhere sm:max-w-[675px]",
        )}
        onPointerDownOutside={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {
          previous.current = document.activeElement as HTMLElement;
          const field = (
            event.currentTarget as HTMLElement
          ).querySelector<HTMLInputElement>(
            'input:not([type="hidden"]):not(:disabled):not(details:not([open]) *)',
          );
          if (field) {
            event.preventDefault();
            field.focus();
          }
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          previous.current?.focus({ preventScroll: true });
        }}
      >
        <div className="modal min-w-0">
          <header>
            <DialogTitle className="text-base font-semibold">
              {title}
            </DialogTitle>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label="关闭"
              onClick={close}
            >
              <X aria-hidden />
            </Button>
          </header>
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}
