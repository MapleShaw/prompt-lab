# Inspiration Inbox

Drop external inspiration here when the project needs a creative disturbance.

Useful inputs:

- prompt text copied from another platform
- screenshots or reference images saved into this folder
- short video clips saved into this folder
- links to public prompt galleries or posts
- short notes such as "use this camera angle" or "copy the collage logic, not the subject"

Record each item in `inbox.json`. The automation will treat `status: "new"` items as perturbation signals for the next run.

Important: external inputs should be used to extract mechanics, not copied directly, unless the user explicitly asks for a reference-based variation.

## Asset Archiving

When a new perturbation includes reference images, archive the image files under `inspirations/assets/` immediately and store their relative paths in the inbox item's `asset_paths` field. Gallery uses those assets as the visual-first view of the perturbation pool.

When a new perturbation includes a video, archive the original video under `inspirations/assets/` and store its relative path in `video_paths`. Generate a contact-sheet or key-frame preview image and store that preview in `asset_paths`, because Gallery renders `asset_paths` as images. Also record `media_type: "video-reference"` and describe the useful frames/motion beats in `mechanics`. If the clip is meant for image generation, extract a small set of still-image seeds such as first frame, key pose, transition frame, and final frame rather than asking the image run to reproduce the whole motion.

Helper:

```bash
node prompt-lab/scripts/archive_inspiration_assets.mjs <inbox-item-id> <image-path> [image-path...]
```

For a pasted-image batch that is later saved to disk, use the numbered handoff folder under `inspirations/incoming/`. Keep the same order as the chat message (`01.*`, `02.*`, `03.*`, ...), then archive the whole batch in one step:

```bash
node prompt-lab/scripts/archive_incoming_batch.mjs \
  prompt-lab/inspirations/incoming/2026-05-18-batch-01 \
  user-2026-05-18-first-item \
  user-2026-05-18-second-item \
  user-2026-05-18-third-item
```

See `inspirations/incoming/README.md` for the full convention.

Older inbox records may have `local_path: null` because the original reference image was not preserved. Do not invent those assets or spend effort backfilling them unless the user explicitly re-supplies the original file. Going forward, user-provided image perturbations should never be recorded as text-only.
