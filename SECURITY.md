# Security And Data Hygiene

Prompt Lab is a local workflow tool. Its main risk is not API keys; it is accidentally publishing private images, prompts, reference material, and feedback.

## Do Not Commit

- `prompt-lab/outputs/`
- `prompt-lab/gallery.html`
- `prompt-lab/feedback.json`
- `prompt-lab/gallery_feedback.json`
- `prompt-lab/history.json`
- `prompt-lab/inspirations/assets/`
- `prompt-lab/inspirations/incoming/`
- private handoff or automation notes

The repository `.gitignore` excludes these by default.

## Reference Material

Only commit reference material when it is public-safe, authorized, and intentionally included as a small example. Prefer text-only examples.

## Reporting Issues

If you find a data leak in a public release, open a private security report if the hosting platform supports it, or contact the maintainer directly.
