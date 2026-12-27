// One-time, interactive migration of a verified legacy owner. Never creates users.
import { createInterface } from "node:readline/promises";
import { db } from "../lib/server/db";

async function main() {
  if (!process.stdin.isTTY) throw Error("请在服务器交互终端运行。");
  const input = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const email = (
      await input.question(
        "已核实归属的原账号邮箱（Gmail 或 Google Workspace） ",
      )
    )
      .trim()
      .toLowerCase();
    const where = {
      email,
      emailVerified: false,
      accounts: {
        some: { providerId: "credential" },
        every: { providerId: "credential" },
      },
    };
    const user = await db.user.findFirst({
      where,
      select: { id: true, _count: { select: { shops: true } } },
    });
    if (!user) throw Error("找不到符合条件的未验证旧账号，无变更。");
    console.log(
      email,
      "名下店铺",
      user._count.shops,
      "家。将允许同邮箱 Google 身份接入并注销旧会话。",
    );
    const answer = await input.question(
      "仅在已独立核实原账号和邮箱属于同一人后，输入 CONFIRM 加空格及完整邮箱继续：",
    );
    if (answer !== "CONFIRM " + email) throw Error("已取消，无变更。");
    await db.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { ...where, id: user.id },
        data: { emailVerified: true },
      });
      if (result.count !== 1) throw Error("账号状态已变化，请重新检查。");
      await tx.session.deleteMany({ where: { userId: user.id } });
    });
    console.log("请使用原邮箱在首页通过 Google 登录。");
  } finally {
    input.close();
  }
}
main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
