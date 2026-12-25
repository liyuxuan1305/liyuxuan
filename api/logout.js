import { clearCookie, destroySession } from "../lib/auth.js";
import { drivePath } from "../lib/drive.js";
import { redirect } from "../lib/page.js";
import { storageReady } from "../lib/ready.js";

async function logout(request) {
  const url = new URL(request.url);
  const skin = url.searchParams.get("skin") === "classic" ? "classic" : "modern";
  if (await storageReady()) await destroySession(request);
  return redirect(drivePath(skin, {}), { "Set-Cookie": clearCookie(request) });
}

export async function GET(request) {
  return logout(request);
}

export async function POST(request) {
  return logout(request);
}
