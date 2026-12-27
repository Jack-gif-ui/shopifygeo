import { notFound } from "next/navigation";
import { demosEnabled } from "@/lib/demos";
import Dashboard from "@/components/Dashboard";
export default function Demo() {
  if (!demosEnabled) notFound();
  return <Dashboard />;
}
