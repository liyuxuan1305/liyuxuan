import { clearCookie, destroySession } from "../lib/auth.js";
import { redirect } from "../lib/page.js";
import { storageReady } from "../lib/storage.js";

async function logout(request) {
  if (storageReady()) await destroySession(request);
  return redirect("/", { "Set-Cookie": clearCookie(request) });
}

export async function GET(request) {
  return logout(request);
}

export async function POST(request) {
  return logout(request);
}
