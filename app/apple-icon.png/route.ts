import { readFileSync } from "node:fs";

export const dynamic = "force-static";

/** The icon for a phone's home screen: the tab icon as a full square at 180 px (the phone rounds its corners),
 * rendered by `node tools/icons/favicon.mjs --render` (assets/mark-180.png beside this file). Tom 12-02: not the cloud. */
export function GET() {
  return new Response(readFileSync("app/apple-icon.png/assets/mark-180.png"), {
    headers: { "Content-Type": "image/png" },
  });
}
