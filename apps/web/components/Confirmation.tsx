"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertDialog } from "./ui/alert-dialog";

type Request = {
  message: string;
  resolve: (answer: boolean) => void;
  owner: symbol;
};
const Confirmation = createContext<
  ((request: Request | { owner: symbol }) => void) | null
>(null);

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const pending = useRef<Request | null>(null);
  const [message, setMessage] = useState("");
  const finish = useCallback((accepted: boolean) => {
    const current = pending.current;
    pending.current = null;
    setMessage("");
    current?.resolve(accepted);
  }, []);
  const request = useCallback(
    (next: Request | { owner: symbol }) => {
      if (!("message" in next)) {
        if (pending.current?.owner === next.owner) finish(false);
        return;
      }
      if (pending.current) return next.resolve(false);
      pending.current = next;
      setMessage(next.message);
    },
    [finish],
  );
  return (
    <Confirmation.Provider value={request}>
      {children}
      {message && <AlertDialog message={message} onResult={finish} />}
    </Confirmation.Provider>
  );
}

// Cancel a pending action when its page (or store-specific form) goes away.
export function useConfirm() {
  const request = useContext(Confirmation);
  const owner = useRef(Symbol()).current;
  useEffect(() => () => request?.({ owner }), [request, owner]);
  if (!request) throw new Error("Missing ConfirmationProvider");
  return (message: string) =>
    new Promise<boolean>((resolve) => request({ owner, message, resolve }));
}
