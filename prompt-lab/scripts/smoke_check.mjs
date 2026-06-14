import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const repoRoot = path.resolve(root, "..");

const jsonFiles = [
  "prompt-lab/prompt_pool.example.json",
  "prompt-lab/prompt_polish_rules.example.json",
  "prompt-lab/studio_presets.example.json",
  "prompt-lab/inspirations/inbox.template.json",
  "prompt-lab/templates/feedback.template.json",
  "prompt-lab/templates/gallery_feedback.template.json",
  "prompt-lab/templates/history.template.json",
  "prompt-lab/templates/inspiration_item.template.json",
  "prompt-lab/templates/idea_to_image_manifest.example.json"
];

for (const relativePath of jsonFiles) {
  const filePath = path.join(repoRoot, relativePath);
  JSON.parse(fs.readFileSync(filePath, "utf8"));
}

const galleryResult = spawnSync(process.execPath, ["prompt-lab/scripts/build_gallery.mjs"], {
  cwd: repoRoot,
  encoding: "utf8"
});

if (galleryResult.status !== 0) {
  process.stderr.write(galleryResult.stderr || galleryResult.stdout);
  process.exit(galleryResult.status || 1);
}

console.log("Smoke check passed: templates parse and gallery builds.");
