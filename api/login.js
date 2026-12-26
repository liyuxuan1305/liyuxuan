import { createSession, createUser, sessionCookie, userCount, verifyUser } from "../lib/auth.js";
import { drivePath } from "../lib/drive.js";
import { htmlResponse, redirect } from "../lib/page.js";
import { renderDrive } from "../lib/render.js";
import { missingStorageMessage, storageReady } from "../lib/ready.js";

async function readLogin(request) {
  const form = await request.formData();
  return {
    username: String(form.get("username") || ""),
    password: String(form.get("password") || ""),
    skin: String(form.get("skin") || "") === "classic" ? "classic" : "modern",
  };
}

function loginPage(skin, error, needsSetup) {
  return htmlResponse(renderDrive({
    skin,
    user: "",
    ready: true,
    error,
    success: "",
    items: [],
    chain: [],
    folder: "",
    q: "",
    sort: "name",
    dir: "asc",
    fileCount: 0,
    dirSize: 0,
    usage: { ready: false, used: 0, remaining: 0 },
    needsSetup,
  }), 400);
}

export async function GET(request) {
  const url = new URL(request.url);
  const skin = url.searchParams.get("skin") === "classic" ? "classic" : "modern";
  return redirect(drivePath(skin, {}));
}

export async function POST(request) {
  const url = new URL(request.url);
  if (url.pathname === "/setup" || url.searchParams.get("setup") === "1") {
    return setup(request);
  }
  const fields = await readLogin(request);
  if (!(await storageReady())) {
    return loginPage(fields.skin, "存储尚未配置，无法登录，也不会创建假会话。", false);
  }
  const user = await verifyUser(fields.username, fields.password);
  if (!user) {
    const needsSetup = (await userCount()) === 0;
    return loginPage(fields.skin, needsSetup ? "还没有账户。请先创建首个账户。" : "用户名或密码不正确。", needsSetup);
  }
  const token = await createSession(user);
  return redirect(drivePath(fields.skin, {}), { "Set-Cookie": sessionCookie(token, request) });
}

export async function setup(request) {
  const fields = await readLogin(request);
  if (!(await storageReady())) {
    return loginPage(fields.skin, missingStorageMessage(), false);
  }
  if ((await userCount()) > 0) {
    return loginPage(fields.skin, "账户已存在，请直接登录。", false);
  }
  const created = await createUser(fields.username, fields.password);
  if (created.error) return loginPage(fields.skin, created.error, true);
  const token = await createSession(created);
  return redirect(drivePath(fields.skin, { ok: "账户已创建。" }), { "Set-Cookie": sessionCookie(token, request) });
}
