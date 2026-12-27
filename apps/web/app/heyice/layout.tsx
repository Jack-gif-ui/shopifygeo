import { notFound } from "next/navigation";
import { demosEnabled } from "@/lib/demos";

export default function HeyIceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!demosEnabled) notFound();
  return children;
}
