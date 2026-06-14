# Prompt Lab

Prompt Lab is a local prompt experimentation workspace for AI image projects.

It keeps prompt batches, generated image manifests, Gallery review state, and external inspiration notes in a repeatable file-based workflow.

## Public Release Scope

This public version includes:

- local Node.js scripts;
- public-safe documentation;
- template JSON files;
- example prompt pool and polish rules;
- an empty `outputs/` directory placeholder.

This public version intentionally excludes:

- generated image history;
- private reference images and videos;
- personal feedback and rating data;
- internal handoff notes;
- private prompt recipes.

## Setup

From the repository root:

```bash
cp prompt-lab/prompt_pool.example.json prompt-lab/prompt_pool.json
cp prompt-lab/prompt_polish_rules.example.json prompt-lab/prompt_polish_rules.json
cp prompt-lab/studio_presets.example.json prompt-lab/studio_presets.json
cp prompt-lab/inspirations/inbox.template.json prompt-lab/inspirations/inbox.json
cp prompt-lab/templates/feedback.template.json prompt-lab/feedback.json
cp prompt-lab/templates/gallery_feedback.template.json prompt-lab/gallery_feedback.json
cp prompt-lab/templates/history.template.json prompt-lab/history.json
```

The scripts also fall back to the public example prompt pool and polish rules when the local editable files are missing.

## Generate A Prompt Batch

```bash
node prompt-lab/scripts/compose_prompts.mjs 3 explore
```

This creates:

```text
prompt-lab/outputs/YYYY-MM-DD-NNN.json
```

Use the `prompt` fields in that manifest with your image generation tool.

## Archive Generated Images

After generating images, archive them back into the run manifest:

```bash
node prompt-lab/scripts/archive_latest_images.mjs <run-id> <count>
```

You can also pass a specific image directory:

```bash
node prompt-lab/scripts/archive_latest_images.mjs <run-id> <count> /path/to/generated-images-dir
```

## Build And Review The Gallery

```bash
node prompt-lab/scripts/build_gallery.mjs
node prompt-lab/scripts/gallery_server.mjs
```

Open:

```text
http://127.0.0.1:4173/
```

Use `PORT` to choose another port:

```bash
PORT=4174 node prompt-lab/scripts/gallery_server.mjs
```

Directly opening `gallery.html` is fine for browsing, but project feedback writes require the local Gallery server.

## Prompt Polish

Polish a single prompt:

```bash
node prompt-lab/scripts/prompt_polish.mjs \
  --text "<prompt>" \
  --scene "<scene>" \
  --categories "a,b"
```

Polish a manifest:

```bash
node prompt-lab/scripts/prompt_polish.mjs \
  --manifest prompt-lab/outputs/YYYY-MM-DD-NNN.json \
  --out prompt-lab/outputs/YYYY-MM-DD-NNN.polished.json
```

Without `--out`, the manifest is updated in place.

## External Inspiration

Add text-only inspiration items to:

```text
prompt-lab/inspirations/inbox.json
```

For reference images, use:

```bash
node prompt-lab/scripts/archive_inspiration_assets.mjs <inbox-item-id> <image-path> [image-path...]
```

For ordered pasted-image batches:

```bash
node prompt-lab/scripts/archive_incoming_batch.mjs <batch-dir> <inbox-item-id> [inbox-item-id...]
```

## More Documentation

- [Open-source guide](OPEN_SOURCE_GUIDE.md)
- [Idea-to-image request flow](IDEA_TO_IMAGE.md)
- [Scene taxonomy](SCENES.md)
- [Diversity rules](DIVERSITY.md)
- [Prompt polish layer](PROMPT_POLISH.md)
- [Inspiration inbox](inspirations/README.md)

## Data Hygiene

Do not commit generated outputs, personal feedback files, private reference assets, or local handoff notes. The root `.gitignore` excludes them by default.
