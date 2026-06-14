# Idea To Image Request Flow

This file defines the formal user-facing request layer for Image Prompt Lab.

The user should not need to provide a complete prompt. The project should support natural-language ideas, optional reference images, and short intent notes, then convert them into scene-aware image prompts using the accumulated taste model.

## Goal

Turn requests like this:

```text
帮我生成一张生活照，参考这个人物。感觉像晚上刚从便利店出来，被朋友随手拍到。
```

into a complete project run:

1. Understand intent.
2. Select scene and category.
3. Decide how to use any reference image.
4. Generate one or more internal prompts.
5. Create images.
6. Archive outputs and manifest.
7. Rebuild Gallery.
8. Use user ratings/comments to improve the next request.

The user can still provide a full prompt when they want, but it is no longer required.

## Input Types

### 1. Natural Language Idea

Examples:

- “生成一张生活照，像朋友晚上随手拍的。”
- “做一个角色设定图，偏温柔但有一点神秘。”
- “做一张品牌概念店，适合发小红书/推特。”
- “我想要一个游戏 UI 截图，像真的能玩。”

Codex should infer scene, format, camera/UI logic, and visual priorities.

### 2. Optional Reference Image

A reference image can be used in different ways. Codex must classify the role before prompting.

Reference roles:

- `identity-reference`: use the person/character as the main identity reference.
- `style-reference`: borrow mood, color, lighting, material, texture, or rendering style.
- `layout-reference`: borrow composition, grid, poster structure, UI density, or module layout.
- `pose-reference`: borrow pose, gesture, body angle, or camera distance.
- `scene-reference`: borrow environment, background logic, props, or place texture.
- `product-reference`: borrow product geometry, packaging, object shape, or retail design language.
- `inspiration-only`: analyze the image as an idea source, but do not use it as a direct generation reference.

If the user says “参考这个人物”, default to `identity-reference` plus optional `style-reference`, unless the request suggests otherwise.

If the user says “参考这种构图/感觉/风格”, do not copy identity. Treat it as style/layout/scene reference.

### 3. Prompt + Image

If the user provides both prompt and image, choose between:

- direct request: use them to generate now.
- perturbation: extract mechanics into `inspirations/inbox.json`.
- both: run a request now and also save the mechanics for future use.

Ask only if the intent is truly ambiguous. Otherwise make a reasonable call and record it in the manifest.

## Scene Selection

First classify the request using `SCENES.md`.

Common mappings:

- “生活照 / 自拍 / 旅行 / 随手拍” -> `lifestyle-social-content`
- “游戏截图 / UI / 角色选择 / 技能树” -> `game-interactive`
- “角色设定图 / 三视图 / 表情 / 世界观” -> `anime-ip-character`
- “广告 / 海报 / 品牌 / 概念店” -> `advertising-marketing`
- “产品图 / 商品图 / 平铺 / 包装” -> `ecommerce-product`
- “时尚大片 / 写真 / 街拍 / 美妆” -> `fashion-beauty`
- “图解 / 说明图 / 十件套 / 知识卡片” -> `education-knowledge-visual`
- “文旅 / 城市 / 海报 / 店铺推广” -> `cultural-tourism`

If multiple scenes apply, choose a primary scene and record secondary scenes.

## Request Plan

Before generating, internally build a request plan:

```json
{
  "request_mode": "idea-to-image",
  "user_idea": "...",
  "scene_id": "...",
  "categories": ["..."],
  "reference_strategy": {
    "has_reference": true,
    "role": "identity-reference",
    "must_preserve": ["face impression", "hair", "overall vibe"],
    "may_change": ["outfit", "setting", "pose"],
    "do_not_copy": ["unsafe cues", "logos", "exact background if not requested"]
  },
  "taste_memory": ["..."],
  "direction_factors": ["optional local factors such as subject type, crop distance, source quality, candidness"],
  "prompt_count": 1,
  "image_count": 1
}
```

The plan does not need to be shown to the user unless useful. It should be written into the run manifest.

## Direction Factors

Direction factors are local request modifiers. They should change the current request without becoming global project defaults.

Examples:

- subject type: `adult creator`, `product object`, `fictional character`
- crop distance: `close-up`, `medium shot`, `full-body when appropriate`
- source quality: `clean`, `low-light`, `compressed`, `phone snapshot`
- camera awareness: `posed`, `candid`, `looking at camera`, `unaware`

These are local direction factors, not new project defaults. They adjust the current request while preserving the main scene mechanic.

Example:

```text
雨夜城市生活照，中景，手机抓拍感，低光但主体清楚
```

Interpretation:

- Keep the lifestyle/social-content scene logic.
- Use a medium crop rather than an extreme close-up.
- Preserve handheld phone-photo texture.
- Add believable low-light noise while keeping the subject readable.
- Do not promote this one-off lighting/crop choice into the global default unless the user explicitly asks.

## Scene-Specific Defaults

### Lifestyle / Social Content

Use current taste memory:

- natural phone-photo realism
- attractive but believable adult subject
- candid motion and relaxed expression
- imperfect crop, flash, glass/plastic/window foreground, travel/life fragments
- believable scene logic
- diversity randomization from `DIVERSITY.md`

Avoid:

- over-polished AI beauty shot
- fake CCTV logic
- awkward pose
- public sleepwear implausibility
- default Korea/Japan-coded settings unless requested

### Anime / IP Character

Use current character-sheet rules:

- clear original character identity
- strong silhouette and memorable motif
- expression sheet
- outfit/equipment breakdown
- color palette
- optional front/side/back turnaround
- minimal readable text

Avoid:

- exact IP copying
- unsafe age ambiguity
- school-uniform sexualization
- underwear/fetish panels
- long generated paragraphs

### Game / Interactive

Game is currently parked after `2026-05-02-020`. If requested explicitly, use `2026-05-02-013` as the visual intensity benchmark and only borrow `020` logic corrections.

Defaults:

- strong first-glance visual impact first
- believable playable UI second
- no giant title inside normal gameplay screenshots
- short UI labels, icons, layout hierarchy
- original fictional IP

### Advertising / Ecommerce / Product

Defaults:

- clear commercial hook
- product/brand hierarchy
- strong first-frame recognizability
- avoid real logos unless authorized or explicitly requested for internal concepting
- keep signage short and mostly symbolic

## Reference Safety And Rights

When a reference image includes a person:

- Use it only if the user provided it in this workflow.
- Avoid claiming perfect identity replication.
- Preserve broad visual identity only when the user explicitly asks for the person as reference.
- Do not infer private or sensitive attributes.
- Keep subjects clearly adult or age-neutral where relevant.
- Avoid sexualized framing unless the user request is clearly safe, consensual, and policy-allowed; default to tasteful non-explicit framing.

When a reference image includes a real brand, celebrity, or IP:

- Use fictionalized or authorized-safe variants by default.
- Avoid logos, endorsements, exact likeness, exact title systems, and copyrighted character copying unless the user explicitly has rights and the use is appropriate.

## Run Manifest Requirements

Every idea-to-image run should include:

- `mode`: `idea-to-image`
- `user_idea`
- `scene_id`
- `categories`
- `direction_factors` if any local factors are used
- `reference_strategy`
- `taste_memory_used`
- `prompt_generation_notes`
- `image_outputs`
- `review_questions`

If the user only asks for one image, generate one image unless there is a reason to generate variants. If exploring a new scene, 2-4 images is acceptable.

## Examples

### Lifestyle With Person Reference

User:

```text
参考这张图里的人，生成一张生活照，像晚上刚从便利店出来被朋友随手拍到。
```

Interpretation:

- Scene: `lifestyle-social-content`
- Reference: `identity-reference`
- Preserve: face impression, hair, broad styling vibe
- Change: setting, pose, clothing if needed
- Prompt style: candid phone photo, night convenience-store exit, direct flash, plastic bag/umbrella/glass foreground, believable casual moment

### Character Sheet From Idea Only

User:

```text
做一个温柔但有点神秘的角色设定图，适合游戏 NPC。
```

Interpretation:

- Scene: `anime-ip-character`
- Reference: none
- Format: official setting-material sheet
- Include: portrait, expressions, turnaround, clothing/props, color palette, small worldview note

### Brand Concept From Idea Only

User:

```text
帮我做一个奶茶品牌的 Q 版概念店，适合发社媒。
```

Interpretation:

- Scene: `advertising-marketing`
- Secondary: `ecommerce-product`
- Format: miniature concept store / blind-box C4D render
- Use fictional brand unless user provides a real brand with rights.

## Default Behavior

When the user asks for an image in this project:

1. Do not ask them to write a prompt.
2. Infer the scene.
3. Use project taste memory and scene rules.
4. Use any reference image according to a declared reference role.
5. Generate, archive, manifest, and rebuild Gallery.
6. Ask for instinctive feedback through Gallery ratings or short text.
