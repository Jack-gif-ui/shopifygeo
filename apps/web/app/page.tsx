import { headers } from "next/headers";
import Login from "@/components/Login";
import Workspace from "@/components/Workspace";
import { googleLoginReady, sessionFor } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { shopList } from "@/lib/server/directory";
import { callback, configured } from "@/lib/server/oauth";
export const dynamic = "force-dynamic";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = (await sessionFor(await headers()))?.user;
  const params = await searchParams;
  if (!user)
    return (
      <Login
        expired={Boolean(params.oauth)}
        configured={googleLoginReady}
        error={params.login === "failed" ? params.error || "failed" : undefined}
      />
    );
  const shops = await shopList(user.id);
  const active = shops.find((s) => s.id === params.store) ?? shops[0];
  const tasks = active
    ? await db.contentTask.findMany({
        where: { shopId: active.id, shop: { userId: user.id } },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          title: true,
          state: true,
          url: true,
          body: true,
          suggestionUrl: true,
        },
      })
    : [];
  return (
    <Workspace
      key={active?.id ?? "start"}
      name={user.name}
      email={user.email}
      shops={shops}
      storeId={active?.id}
      tasks={tasks}
      configured={configured()}
      callback={callback}
      result={
        params.oauth === "ok" &&
        (!active?.connectedAt || params.store !== active.id)
          ? undefined
          : params.oauth
      }
    />
  );
}
