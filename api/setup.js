import { setup } from "./login.js";

export async function POST(request) {
  return setup(request);
}
