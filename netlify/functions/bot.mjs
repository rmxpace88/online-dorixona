import { json, tg } from "../lib/shared.mjs";

let username = "";
export default async () => {
  if (!username) username = (await tg("getMe"))?.result?.username || "";
  return json({ username });
};

export const config = { path: "/api/bot" };
