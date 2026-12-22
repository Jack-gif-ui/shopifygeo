// Run only in the short-lived, unpublished account provisioning container.
import { readFileSync } from "node:fs";
import { auth } from "../lib/server/auth";
import { db } from "../lib/server/db";

async function main() {
  const [email, password] = readFileSync(0, "utf8").split("\n");
  if (!email || !password || password.length < 12 || password.length > 128)
    throw new Error("Invalid input");
  await auth.api.signUpEmail({
    body: { email, password, name: email.split("@")[0] },
  });
  console.log("工作台账号已创建。");
}

main()
  .catch(() => {
    console.error(
      "创建失败，请检查邮箱、密码长度、账号是否已存在和数据库状态。",
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
