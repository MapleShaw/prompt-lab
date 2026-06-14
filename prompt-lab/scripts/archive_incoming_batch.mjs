import fs from "node:fs";
import path from "node:path";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const inboxPath = path.join(root, "inspirations", "inbox.json");
const assetsDir = path.join(root, "inspirations", "assets");

const [batchDirArg, ...itemIds] = process.argv.slice(2);

if (!batchDirArg || itemIds.length === 0) {
  console.error("Usage: node prompt-lab/scripts/archive_incoming_batch.mjs <batch-dir> <inbox-item-id> [inbox-item-id...]");
  process.exit(1);
}

const batchDir = path.resolve(batchDirArg);
if (!fs.existsSync(batchDir) || !fs.statSync(batchDir).isDirectory()) {
  console.error(`Missing batch dir: ${batchDir}`);
  process.exit(1);
}

if (!fs.existsSync(inboxPath)) {
  console.error(`Missing inbox: ${inboxPath}`);
  process.exit(1);
}

const imageFiles = fs
  .readdirSync(batchDir)
  .filter((name) => /^\d+\.(png|jpe?g|webp)$/i.test(name))
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

if (imageFiles.length !== itemIds.length) {
  console.error(`Expected ${itemIds.length} numbered images, found ${imageFiles.length} in ${batchDir}`);
  process.exit(1);
}

const inbox = JSON.parse(fs.readFileSync(inboxPath, "utf8"));
const items = Array.isArray(inbox.items) ? inbox.items : [];
const itemsById = new Map(items.map((item) => [item.id, item]));

for (const itemId of itemIds) {
  if (!itemsById.has(itemId)) {
    console.error(`Missing inbox item: ${itemId}`);
    process.exit(1);
  }
}

fs.mkdirSync(assetsDir, { recursive: true });

function safeStem(value) {
  return String(value).replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 120);
}

const attached = [];

for (const [index, itemId] of itemIds.entries()) {
  const item = itemsById.get(itemId);
  const sourceName = imageFiles[index];
  const sourceAbs = path.join(batchDir, sourceName);
  const ext = path.extname(sourceName).toLowerCase() || ".png";
  const targetName = `${safeStem(itemId)}-01${ext}`;
  const targetRel = path.join("inspirations", "assets", targetName);
  const targetAbs = path.join(root, targetRel);

  fs.copyFileSync(sourceAbs, targetAbs);

  const existing = new Set(Array.isArray(item.asset_paths) ? item.asset_paths : []);
  existing.add(targetRel);
  item.asset_paths = [...existing].sort();
  item.updated_at = new Date().toISOString();

  attached.push({
    item_id: itemId,
    source: path.relative(root, sourceAbs),
    asset_path: targetRel,
  });
}

inbox.updated_at = new Date().toISOString();
fs.writeFileSync(inboxPath, `${JSON.stringify(inbox, null, 2)}\n`);

console.log(JSON.stringify({ batch_dir: path.relative(root, batchDir), attached }, null, 2));
