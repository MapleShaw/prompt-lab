import fs from "node:fs";
import path from "node:path";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const inboxPath = path.join(root, "inspirations", "inbox.json");
const assetsDir = path.join(root, "inspirations", "assets");

const [itemId, ...inputPaths] = process.argv.slice(2);

if (!itemId || inputPaths.length === 0) {
  console.error("Usage: node prompt-lab/scripts/archive_inspiration_assets.mjs <inbox-item-id> <image-path> [image-path...]");
  process.exit(1);
}

if (!fs.existsSync(inboxPath)) {
  console.error(`Missing inbox: ${inboxPath}`);
  process.exit(1);
}

const inbox = JSON.parse(fs.readFileSync(inboxPath, "utf8"));
const items = Array.isArray(inbox.items) ? inbox.items : [];
const item = items.find((entry) => entry.id === itemId);

if (!item) {
  console.error(`Missing inbox item: ${itemId}`);
  process.exit(1);
}

fs.mkdirSync(assetsDir, { recursive: true });

function safeStem(value) {
  return String(value).replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 120);
}

const existing = new Set(Array.isArray(item.asset_paths) ? item.asset_paths : []);
const added = [];

for (const [index, input] of inputPaths.entries()) {
  const source = path.resolve(input);
  if (!fs.existsSync(source)) {
    console.error(`Missing image: ${source}`);
    process.exit(1);
  }

  const ext = path.extname(source).toLowerCase() || ".png";
  const targetName = `${safeStem(itemId)}-${String(index + 1).padStart(2, "0")}${ext}`;
  const targetRel = path.join("inspirations", "assets", targetName);
  const targetAbs = path.join(root, targetRel);

  fs.copyFileSync(source, targetAbs);
  existing.add(targetRel);
  added.push(targetRel);
}

item.asset_paths = [...existing].sort();
item.updated_at = new Date().toISOString();
inbox.updated_at = item.updated_at;

fs.writeFileSync(inboxPath, `${JSON.stringify(inbox, null, 2)}\n`);
console.log(JSON.stringify({ item_id: itemId, added }, null, 2));
