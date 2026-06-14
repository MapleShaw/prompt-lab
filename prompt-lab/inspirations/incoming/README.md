# Incoming Reference Images

Use this folder as the handoff point for new perturbation images that were first pasted into chat from a webpage or clipboard.

## Batch Convention

Create one dated batch folder per delivery:

```text
inspirations/incoming/2026-05-18-batch-01/
```

Save the source images or videos inside that folder in the same order as the chat message:

```text
01.png
02.png
03.jpg
04.webp
05.mp4
...
```

If the chat says:

```text
第一 / 图一
第二 / 图二
第三 / 图三
```

then the mapping is:

```text
first perturbation -> 01.*
second perturbation -> 02.*
third perturbation -> 03.*
```

Do not rely on visual matching when order is available. Sequence is the source of truth.

## After Files Are Dropped In

Once the matching inbox items exist, archive the whole batch with:

```bash
node prompt-lab/scripts/archive_incoming_batch.mjs \
  prompt-lab/inspirations/incoming/2026-05-18-batch-01 \
  user-2026-05-18-first-item \
  user-2026-05-18-second-item \
  user-2026-05-18-third-item
```

The script matches sorted numbered image files to item IDs by order, copies the images into `inspirations/assets/`, and updates each item's `asset_paths`. For videos, archive the clip manually into `inspirations/assets/`, keep the same numbered order, record the original clip in `video_paths`, and place a contact-sheet/key-frame preview image in `asset_paths` so Gallery has a visual card.

## Why This Exists

Chat attachments are useful for analysis, but durable Prompt Lab memory needs project-local files. This numbered handoff keeps pasted chat images and saved files aligned without asking the user to re-explain each image.
