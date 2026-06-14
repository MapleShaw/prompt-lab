# Contributing

Thanks for helping improve Prompt Lab.

## What Belongs In This Repository

- Source scripts under `prompt-lab/scripts/`.
- Public-safe documentation.
- Template JSON files.
- Small, neutral examples that do not include private people, real brands, personal feedback, or paid prompt recipes.

## What Does Not Belong

- Generated image batches.
- Personal feedback files.
- Private reference images or videos.
- Real client, employer, account, or identity information.
- Internal handoff notes.
- Sensitive prompt recipes or vertical-scene playbooks.

## Before Opening A Pull Request

1. Run `npm run smoke`.
2. Confirm no generated files are staged.
3. Confirm no private paths are staged.
4. Confirm examples use fictional or generic names.
5. Keep changes focused and easy to review.

## Development Notes

Prompt Lab is intentionally simple: local files, JSON manifests, and Node.js scripts. Prefer small, auditable changes over new dependencies.
