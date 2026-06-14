# Prompt Lab

Prompt Lab is a local, file-based workflow for running repeatable AI image prompt experiments.

It helps you keep prompts, generated images, feedback, reference material, and iteration notes in one auditable loop instead of scattering them across chat history and download folders.

This repository is the public framework version. It intentionally excludes private generated images, personal feedback, internal handoff notes, and paid prompt recipes.

## What It Does

- Compose prompt batches from a reusable prompt pool.
- Preserve per-run prompt manifests under `prompt-lab/outputs/`.
- Rewrite prompts through a small auditable polish layer before generation.
- Archive generated PNGs back into run manifests.
- Build a local Gallery for review.
- Save ratings, comments, and soft-delete state through a local Gallery server.
- Track external inspiration as structured perturbation items.

Prompt Lab does not train a model and does not directly call an image generation API. You generate images with your preferred tool, then archive and review them here.

## Quick Start

Use Node.js 18 or newer.

```bash
git clone <your-repo-url>
cd <your-repo>
```

The public repo ships with safe example config files. Copy them before the first run if you want editable local configs:

```bash
cp prompt-lab/prompt_pool.example.json prompt-lab/prompt_pool.json
cp prompt-lab/prompt_polish_rules.example.json prompt-lab/prompt_polish_rules.json
cp prompt-lab/studio_presets.example.json prompt-lab/studio_presets.json
cp prompt-lab/inspirations/inbox.template.json prompt-lab/inspirations/inbox.json
```

Generate a prompt manifest:

```bash
node prompt-lab/scripts/compose_prompts.mjs 3 explore
```

Use the `prompt` fields in the generated `prompt-lab/outputs/YYYY-MM-DD-NNN.json` file with your image generation tool.

Archive the generated images:

```bash
node prompt-lab/scripts/archive_latest_images.mjs YYYY-MM-DD-NNN 3
```

Build the Gallery:

```bash
node prompt-lab/scripts/build_gallery.mjs
```

Run the writable local Gallery server:

```bash
node prompt-lab/scripts/gallery_server.mjs
```

Open:

```text
http://127.0.0.1:4173/
```

## Documentation

Start here:

- [Prompt Lab open-source guide](prompt-lab/OPEN_SOURCE_GUIDE.md)
- [Prompt Lab app README](prompt-lab/README.md)
- [Idea-to-image request flow](prompt-lab/IDEA_TO_IMAGE.md)
- [Scene taxonomy](prompt-lab/SCENES.md)
- [Diversity rules](prompt-lab/DIVERSITY.md)
- [Prompt polish layer](prompt-lab/PROMPT_POLISH.md)
- [Inspiration inbox](prompt-lab/inspirations/README.md)

## Repository Hygiene

The `.gitignore` is intentionally strict. It excludes:

- generated images and manifests;
- private feedback files;
- private project handoff files;
- private prompt pools and polish rules;
- archived reference assets;
- generated Gallery HTML;
- internal automation and content drafts.

Publish `.example.json` and template files instead of personal working data.

## License

MIT.
