# Prompt Polish Layer

`prompt_polish` is a pre-generation rewrite layer. It keeps the requested image mechanism, but rewrites brittle or high-risk wording into more stable aesthetic language before a prompt is sent to image generation.

The layer is intentionally auditable:

- `raw_prompt`: the original prompt before rewriting.
- `prompt`: the polished prompt used for generation.
- `prompt_polish`: metadata with matched profiles, risk terms, replacements, and guardrails.

## Use

Polish one prompt:

```bash
node prompt-lab/scripts/prompt_polish.mjs --text "real logo on a product poster, celebrity spokesperson, dense unreadable text" --scene advertising-marketing --categories campaign-key-visual
```

Polish an existing manifest in place:

```bash
node prompt-lab/scripts/prompt_polish.mjs --manifest prompt-lab/outputs/YYYY-MM-DD-NNN.json
```

Write a polished copy:

```bash
node prompt-lab/scripts/prompt_polish.mjs --manifest prompt-lab/outputs/YYYY-MM-DD-NNN.json --out /tmp/polished.json
```

## Design

The rules live in `prompt_polish_rules.json`.

The public example profiles cover:

- `general_visual_safety`
- `photoreal_phone`
- `product_visual`
- `ui_mockup`

The point is not to make every prompt conservative or generic. For Prompt Lab, many useful outputs need source texture, imperfect framing, foreground obstruction, clear UI hierarchy, or product detail. The polish layer preserves those mechanics while replacing brittle or risky wording with stable, auditable language.
