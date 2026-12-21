import { useEffect } from "react";
import type { LucideIcon } from "lucide-react";

export type NavItem<Key extends string = string> = readonly [
  key: Key,
  label: string,
  icon: LucideIcon,
  group: string,
];

export function useCommandShortcut(open: () => void) {
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !e.isComposing
      ) {
        e.preventDefault();
        if (
          !document.querySelector(
            'dialog[open], [role="dialog"][data-state="open"], [role="menu"][data-state="open"]',
          )
        )
          open();
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [open]);
}
