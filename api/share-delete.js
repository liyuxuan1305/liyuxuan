import { deleteByShareToken } from "../lib/files.js";
import { htmlResponse, redirect } from "../lib/page.js";
import { storageReady } from "../lib/ready.js";

export async function POST(request) {
  if (!(await storageReady())) return htmlResponse("存储尚未配置。", 503);
  const form = await request.formData();
  const share = String(form.get("share") || "");
  const deleteToken = String(form.get("deleteToken") || "");
  const result = await deleteByShareToken(share, deleteToken);
  if (result.error) return htmlResponse(result.error, 400);
  return redirect("/?ok=" + encodeURIComponent("文件已删除。"));
}
