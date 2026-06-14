import fs from "node:fs";
import path from "node:path";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const runId = process.argv[2];
const count = Number.parseInt(process.argv[3] ?? "0", 10);
const baseGeneratedDir = path.join(process.env.HOME, ".codex/generated_images");

function findLatestGeneratedDir() {
  if (!fs.existsSync(baseGeneratedDir)) return null;
  const candidates = fs
    .readdirSync(baseGeneratedDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const fullPath = path.join(baseGeneratedDir, entry.name);
      try {
        return { fullPath, mtimeMs: fs.statSync(fullPath).mtimeMs };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  return candidates[0]?.fullPath ?? null;
}

function listAllGeneratedPngs() {
  if (!fs.existsSync(baseGeneratedDir)) return [];
  const dirs = fs
    .readdirSync(baseGeneratedDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(baseGeneratedDir, entry.name));

  const images = [];
  for (const dir of dirs) {
    let names = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      if (!name.endsWith(".png")) continue;
      const fullPath = path.join(dir, name);
      try {
        images.push({ fullPath, mtimeMs: fs.statSync(fullPath).mtimeMs });
      } catch {
        // ignore
      }
    }
  }
  return images;
}

const generatedDir = process.argv[4] ?? null;
const fallbackLatestDir = generatedDir ? null : findLatestGeneratedDir();

if (!runId || !Number.isInteger(count) || count <= 0) {
  console.error("Usage: node prompt-lab/scripts/archive_latest_images.mjs <run-id> <count> [generated-dir]");
  process.exit(1);
}

if (!generatedDir && !fallbackLatestDir && !fs.existsSync(baseGeneratedDir)) {
  console.error(`Missing generated images dir: ${baseGeneratedDir}`);
  process.exit(1);
}

const manifestPath = path.join(root, "outputs", `${runId}.json`);
if (!fs.existsSync(manifestPath)) {
  console.error(`Missing manifest: ${manifestPath}`);
  process.exit(1);
}

function listPngsInDir(dir) {
  if (!dir) return [];
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".png"))
    .map((name) => {
      const fullPath = path.join(dir, name);
      return { fullPath, mtimeMs: fs.statSync(fullPath).mtimeMs };
    });
}

let candidates = [];
if (generatedDir) {
  candidates = listPngsInDir(generatedDir);
} else {
  // Codex often writes one image per generated_images/<uuid>/ directory. Collect across dirs.
  candidates = listAllGeneratedPngs();

  // If nothing was found (unexpected), fall back to the latest dir behavior.
  if (!candidates.length && fallbackLatestDir) candidates = listPngsInDir(fallbackLatestDir);
}

const latest = candidates
  .sort((a, b) => b.mtimeMs - a.mtimeMs)
  .slice(0, count)
  .sort((a, b) => a.mtimeMs - b.mtimeMs);

if (latest.length !== count) {
  const scope = generatedDir ? generatedDir : baseGeneratedDir;
  console.error(`Expected ${count} images, found ${latest.length} (scope: ${scope})`);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const imageOutputs = latest.map((image, index) => {
  const id = `${runId}-${index + 1}`;
  const relativePath = `outputs/${id}.png`;
  const destination = path.join(root, relativePath);
  fs.copyFileSync(image.fullPath, destination);
  return {
    id,
    path: relativePath,
    source_path: image.fullPath
  };
});

manifest.image_outputs = imageOutputs;

// If the manifest has prompts in run order, also link per-prompt image outputs.
if (Array.isArray(manifest.prompts) && manifest.prompts.length) {
  const outputById = new Map(imageOutputs.map((output) => [output.id, output]));
  manifest.prompts = manifest.prompts.map((prompt, index) => {
    if (!prompt || typeof prompt !== "object") return prompt;
    const expectedId = `${runId}-${index + 1}`;
    const matched = outputById.get(prompt.id) ?? outputById.get(expectedId);
    if (!matched) return prompt;
    return {
      ...prompt,
      id: prompt.id ?? expectedId,
      image_outputs: [`outputs/${matched.id}.png`]
    };
  });
}

fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

console.log(JSON.stringify({ run_id: runId, image_outputs: imageOutputs }, null, 2));
