import fs from "node:fs";
import path from "node:path";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const outputsDir = path.join(root, "outputs");
const galleryPath = path.join(root, "gallery.html");
const galleryFeedbackPath = path.join(root, "gallery_feedback.json");
const inspirationInboxPath = path.join(root, "inspirations", "inbox.json");
const studioPresetsPath = path.join(root, "studio_presets.json");

const manifests = fs
  .readdirSync(outputsDir)
  .filter((name) => /^\d{4}-\d{2}-\d{2}-(?:\d{3}|video-\d{3})\.json$/.test(name))
  .sort();

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("\n", "&#10;");
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

const galleryFeedback = readJson(galleryFeedbackPath, { items: {} });
const feedbackItems = galleryFeedback.items ?? {};
const inspirationInbox = readJson(inspirationInboxPath, { items: [] });
const inspirationItems = Array.isArray(inspirationInbox.items) ? inspirationInbox.items : [];
const studioPresets = readJson(studioPresetsPath, {
  title: "AI Photo Studio",
  summary: "",
  actor_refs: [],
  scene_presets: [],
  beauty_controls: [],
  wardrobe_presets: [],
  camera_profiles: [],
  photographic_archetypes: [],
  run_modes: [],
});

const runs = manifests.map((name) => {
  const manifest = JSON.parse(fs.readFileSync(path.join(outputsDir, name), "utf8"));
  const images = new Map();
  for (const item of manifest.image_outputs ?? []) {
    if (item.id) images.set(item.id, item.path);
    if (item.case) images.set(`${manifest.run_id}-${item.case}`, item.path);
  }
  return { manifest, images };
});

function toArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (value) return [value];
  return [];
}

function shortText(value, max = 180) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function statusLabel(status) {
  return status || "new";
}

function usageRunsForInspiration(item) {
  const used = new Set(toArray(item.used_in));
  for (const { manifest } of runs) {
    const serialized = JSON.stringify(manifest);
    if (serialized.includes(item.id)) used.add(manifest.run_id);
  }
  return [...used].sort();
}

function inspirationImagePaths(item) {
  return existingMediaPaths([
    ...toArray(item.asset_paths),
    ...toArray(item.local_paths),
    ...toArray(item.local_path),
    ...toArray(item.reference_images),
  ]);
}

function inspirationVideoPaths(item) {
  return existingMediaPaths(toArray(item.video_paths));
}

function existingMediaPaths(values) {
  return values
    .filter((value) => typeof value === "string" && value.trim())
    .map((value) => value.trim())
    .filter((value) => {
      if (/^https?:\/\//i.test(value)) return true;
      const filePath = path.isAbsolute(value) ? value : path.join(root, value);
      return fs.existsSync(filePath);
    });
}

function inspirationArchiveState(item, images = inspirationImagePaths(item)) {
  if (images.length) {
    return {
      key: "archived",
      label: "已归档参考图",
      emptyLabel: "已归档参考图",
    };
  }

  const expectsReferenceImage =
    /image-reference/i.test(String(item.type ?? "")) ||
    toArray(item.asset_paths).length > 0 ||
    toArray(item.local_paths).length > 0 ||
    toArray(item.local_path).length > 0 ||
    toArray(item.reference_images).length > 0;

  if (expectsReferenceImage) {
    return {
      key: "missing",
      label: "缺少参考图",
      emptyLabel: "缺少参考图",
    };
  }

  return {
    key: "text-only",
    label: "仅文字提炼",
    emptyLabel: "仅文字提炼",
  };
}

function imageSrcForGallery(value) {
  if (/^https?:\/\//i.test(value)) return value;
  if (path.isAbsolute(value)) return value;
  return value;
}

function videoPromptMedia(manifest) {
  const sources = [
    manifest.source_reference,
    ...toArray(manifest.source_references),
  ].filter(Boolean);
  const imagePaths = existingMediaPaths([
    ...sources.flatMap((source) => [
      source.preview_path,
      source.image_path,
      source.reference_image,
      source.reference_path,
      ...toArray(source.preview_paths),
      ...toArray(source.image_paths),
      ...toArray(source.reference_images),
    ]),
  ]);
  const videoPaths = existingMediaPaths([
    ...sources.flatMap((source) => [
      source.video_path,
      ...toArray(source.video_paths),
    ]),
  ]);
  return { imagePaths, videoPaths };
}

const visibleImages = [];
const deletedImages = [];
const sceneStats = new Map();

const sceneLabels = new Map([
  ["lifestyle-social-content", "生活 / 社交内容"],
  ["game-interactive", "游戏 / 互动界面"],
  ["advertising-marketing", "广告 / 营销"],
  ["ecommerce-product", "电商 / 产品"],
  ["anime-ip-character", "动漫 / IP"],
  ["character-card", "角色卡"],
  ["character-reference-sheet", "角色 / 设定图"],
  ["cultural-tourism", "文旅 / 城市"],
  ["editorial-publishing", "出版 / 编辑"],
  ["ui-product-mockup", "UI / 产品展示"],
  ["design-asset", "设计 / 资产"],
  ["fashion-beauty", "时尚 / 美妆"],
  ["education-knowledge-visual", "教育 / 知识视觉"],
  ["uncategorized", "未分类"],
]);

const sceneAliases = new Map([
  ["creator-lifestyle", "lifestyle-social-content"],
  ["fashion-lifestyle", "lifestyle-social-content"],
  ["gym-lifestyle", "lifestyle-social-content"],
  ["stylized-concept", "design-asset"],
]);

function normalizeScene(scene) {
  return sceneAliases.get(scene) ?? scene;
}

function sceneText(manifest, prompt) {
  return [
    prompt.scene_id,
    prompt.label,
    ...(prompt.categories ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

const sceneOverrides = new Map([
  ["2026-05-01-006-1", "lifestyle-social-content"],
  ["2026-05-01-006-2", "lifestyle-social-content"],
  ["2026-05-01-006-3", "lifestyle-social-content"],
  ["2026-05-01-006-4", "lifestyle-social-content"],
  ["2026-05-01-006-5", "lifestyle-social-content"],
  ["2026-05-01-006-6", "lifestyle-social-content"],
  ["2026-05-01-006-7", "lifestyle-social-content"],
  ["2026-05-01-006-8", "lifestyle-social-content"],
  ["2026-05-06-001-2", "education-knowledge-visual"],
  ["2026-05-06-001-3", "education-knowledge-visual"],
  ["2026-05-06-001-4", "education-knowledge-visual"],
  ["2026-05-06-002-2", "education-knowledge-visual"],
  ["2026-05-06-002-4", "education-knowledge-visual"],
  ["2026-05-15-001-1", "lifestyle-social-content"],
  ["2026-05-15-001-2", "lifestyle-social-content"],
  ["2026-05-15-001-3", "lifestyle-social-content"],
  ["2026-05-15-001-4", "lifestyle-social-content"],
  ["2026-05-15-001-5", "lifestyle-social-content"],
  ["2026-05-15-001-6", "lifestyle-social-content"],
  ["2026-05-15-001-7", "lifestyle-social-content"],
  ["2026-05-15-001-8", "lifestyle-social-content"],
  ["2026-05-15-001-9", "lifestyle-social-content"],
  ["2026-05-16-001-1", "lifestyle-social-content"],
  ["2026-05-16-001-2", "lifestyle-social-content"],
  ["2026-05-16-001-3", "lifestyle-social-content"],
  ["2026-05-16-001-4", "lifestyle-social-content"],
  ["2026-05-16-001-5", "lifestyle-social-content"],
  ["2026-05-16-001-6", "lifestyle-social-content"],
  ["2026-05-16-001-7", "lifestyle-social-content"],
  ["2026-05-18-003-2", "game-interactive"],
  ["2026-05-18-003-3", "design-asset"],
  ["2026-05-18-003-5", "fashion-beauty"],
  ["2026-05-18-003-6", "advertising-marketing"],
  ["2026-05-18-003-7", "design-asset"],
  ["2026-05-18-007-6", "fashion-beauty"],
  ["2026-05-19-008-2", "design-asset"],
  ["2026-05-19-005-7", "fashion-beauty"],
  ["2026-05-19-009-1", "design-asset"],
  ["2026-05-19-009-2", "design-asset"],
  ["2026-05-19-009-3", "design-asset"],
  ["2026-05-19-009-4", "design-asset"],
]);

const canonicalSceneRules = [
  {
    scene: "game-interactive",
    pattern:
      /(game-interactive|romance-rpg-ui|first-person-(pov|ui|dialogue)|playable-screenshot|gameplay|full-hud|mmo-hud|arpg|rpg|dialogue-choice|quest tracker|quest objective|inventory|skill tree|relationship-system|deckbuilding|tactical-rpg|management-game|game ui|游戏界面)/i,
  },
  {
    scene: "ecommerce-product",
    pattern:
      /(apparel-guide|fit-demo|functional-apparel|product detail|product page|sku|marketplace|shopping guide|size reference|support level|coverage|fabric texture|fabric detail|fabric close-up|profession-(everyday-)?carry-kit|profession-carry-kit|knolling|edc|retail-world|concept store|miniature concept store|product-showroom|packaging|商品页|详情页|尺码|面料|选购指南|电商)/i,
  },
  {
    scene: "fashion-beauty",
    pattern:
      /(hairstyle-analysis|chinese-hairstyle-report|head shape|best hairstyles|worst hairstyles|hair & head shape|beauty-editorial|makeup-closeup|beauty-campaign|lookbook|try-on|outfit-board|发型|头型|妆发|美妆|造型分析)/i,
  },
  {
    scene: "advertising-marketing",
    pattern:
      /(advertising-marketing|campaign|key visual|commercial poster|ooh|subway-ooh|billboard|poster-in-environment|bus-shelter|fragrance-campaign|movie-poster|album poster|launch poster|performance ad|paid ad|品牌广告|广告|营销|海报投放)/i,
  },
  {
    scene: "education-knowledge-visual",
    pattern:
      /(education-knowledge-visual|sports-instruction-poster|16-panel-action-breakdown|coaching manual|training manual|educational-poster|explainer|diagram|tutorial|footwork|stepback|crossover|动作分解|教学|教程|训练手册)/i,
  },
  {
    scene: "ui-product-mockup",
    pattern:
      /(ui-product-mockup|viral-ui-satire|dashboard|app-screen|workflow-diagram|mixed reality|augmented reality|\b(ar|mr)\b|glassmorphism|interface overlay|spatial ui|smart glasses|food scan|calories|freshness score|product ui|软件界面|产品界面|空间 ui)/i,
  },
  {
    scene: "anime-ip-character",
    pattern:
      /(anime-ip-character|character-design-sheet|character-reference|reference-sheet|turnaround-reference-sheet|expression-sheet|official-setting-material|graffiti-reference-sheet|cosplay-poster|serpent-empress|pirate-empress|character-fashion-portrait|角色设定|设定图|动漫)/i,
  },
  {
    scene: "design-asset",
    pattern:
      /(design-asset|emoji-avatar|avatar-grid|cyber-game-avatar|cyber-rpg-avatar|3x3|character-select-icons|ui-native-asset|sticker|token|chibi-video-seed|chibi first-frame|squash|rebound|inflatable|original character poster|cyber ninja|desert queen|设计资产|头像|九宫格)/i,
  },
  {
    scene: "lifestyle-social-content",
    pattern:
      /(lifestyle-social-content|camera-roll|candid|phone photo|phone-photo|iphone|selfie|mirror selfie|dirty-mirror|direct-flash|night street|street-fashion-motion-blur|shutter-drag|ricoh|gr3|creator-lifestyle|event backstage|car show|motorcycle expo|gaming expo|forest-character-selfie|accidental-selfie|metro second-look|sports-broadcast-screenshot|live-event-audience|生活|抓拍|街拍|健身)/i,
  },
  {
    scene: "editorial-publishing",
    pattern:
      /(editorial-publishing|magazine-cover|article-hero|book-cover|zine|photo-essay|storyboard|day-in-life-storyboard|interview-portrait|出版|编辑|杂志|书封)/i,
  },
];

function refineScene(scene, manifest, prompt) {
  const text = sceneText(manifest, prompt);
  const normalized = normalizeScene(scene);

  if (normalized === "character-card") {
    return normalized;
  }

  for (const rule of canonicalSceneRules) {
    if (rule.pattern.test(text)) return normalizeScene(rule.scene);
  }

  return normalized;
}

function promptId(manifest, prompt, index) {
  return prompt.id ?? `${manifest.run_id}-${prompt.case ?? index + 1}`;
}

function inferScene(manifest, prompt) {
  if (prompt.id && sceneOverrides.has(prompt.id)) return normalizeScene(sceneOverrides.get(prompt.id));
  const explicitScene = prompt.scene_id ?? manifest.scene_id ?? manifest.scene;
  if (explicitScene) {
    const normalizedExplicitScene = normalizeScene(explicitScene);
    if (normalizedExplicitScene === "character-card") return normalizedExplicitScene;
    return refineScene(normalizedExplicitScene, manifest, prompt);
  }
  const text = sceneText(manifest, prompt);
  const promptText = String(prompt.prompt ?? "").toLowerCase();

  if (/\b(game|arpg|mmo|hud|quest|inventory|playable)\b|skill tree|dialogue-choice/.test(text)) {
    return refineScene("game-interactive", manifest, prompt);
  }
  if (/(camera-roll|vacation|travel|candid|lifestyle|phone|selfie|hotel|mirror|night-market|iPhone|iphone|gallery|collage)/i.test(text)) {
    return refineScene("lifestyle-social-content", manifest, prompt);
  }
  if (/(ecommerce|marketplace|product hero|product shot|packaging|sku|flat-lay|try-on)/.test(text)) {
    return refineScene("ecommerce-product", manifest, prompt);
  }
  if (/(advertising|marketing|campaign|performance ad|paid ad|brand story|ooh poster|launch banner)/.test(text)) {
    return refineScene("advertising-marketing", manifest, prompt);
  }
  if (
    /(adult korean woman|cosplayer|seoul|cctv|surveillance|control-room|elevator|convenience-store|bar|bookstore|cafe|apartment|hotel|mirror|bedroom|phone photo|photorealistic)/.test(
      text,
    )
  ) {
    return refineScene("lifestyle-social-content", manifest, prompt);
  }
  if (/(camera-roll|candid|phone photo|iphone|selfie|mirror|hotel|bedroom|photorealistic|cosplayer|seoul|convenience-store|bar|cafe|apartment)/i.test(promptText)) {
    return normalizeScene("lifestyle-social-content");
  }
  if (/(dashboard|app screen|product ui|mixed reality|augmented reality|spatial ui|smart glasses|food scan)/i.test(promptText)) {
    return normalizeScene("ui-product-mockup");
  }
  return refineScene("uncategorized", manifest, prompt);
}

function sceneLabel(scene) {
  return sceneLabels.get(scene) ?? scene;
}

const searchAliasRules = [
  {
    pattern: /(creator|lifestyle|camera-roll|candid|phone photo|street|event backstage)/i,
    aliases: ["创作者", "生活方式", "随手拍", "街拍", "活动后台", "手机照片"],
  },
  {
    pattern: /(pov|partner|hotel|travel|private moment)/i,
    aliases: ["第一视角", "旅行", "酒店", "生活照", "私人记录"],
  },
  {
    pattern: /(gym|fitness|workout|athleisure|bench|mirror selfie|sports tank|leggings)/i,
    aliases: ["健身", "健身房", "运动", "镜子自拍", "身材", "训练", "腹肌", "马甲线"],
  },
  {
    pattern: /(athlete|archer|archery|sports|tennis|volleyball|runner|arena|competition)/i,
    aliases: ["女运动员", "运动员", "体育", "竞技", "活力", "射箭", "网球", "排球", "跑步"],
  },
  {
    pattern: /(forest|warrior|princess|fur cloak|face paint|tribal|wolf|woodland)/i,
    aliases: ["森林", "森林自拍", "角色自拍", "战士", "公主", "野性", "奇幻", "亚洲面孔"],
  },
  {
    pattern: /(cyber|avatar|3x3|arcade|roster|token|faction|rarity|emoji)/i,
    aliases: ["赛博", "头像", "九宫格", "3x3", "游戏头像", "表情包", "角色选择", "徽章", "资产"],
  },
  {
    pattern: /(game|first-person|hud|quest|dialogue|rpg|playable|relationship)/i,
    aliases: ["游戏", "第一视角", "HUD", "RPG", "可玩截图", "对话选择", "互动界面"],
  },
  {
    pattern: /(hairstyle|head shape|analysis report|best hairstyles|worst hairstyles)/i,
    aliases: ["发型", "发型分析", "头型", "报告", "分析报告"],
  },
  {
    pattern: /(ecommerce|product detail|product page|sku|size reference)/i,
    aliases: ["电商", "详情页", "商品页", "产品", "尺码"],
  },
  {
    pattern: /(apparel|garment|fabric|fit demo|size reference|try-on|outfit detail)/i,
    aliases: ["服装", "面料", "版型", "尺码", "试穿", "细节展示", "选购指南"],
  },
  {
    pattern: /(cosplay|character|heroine|anime|poster|reference sheet|thick paint)/i,
    aliases: ["cosplay", "角色", "动漫", "海报", "角色设定", "厚涂", "设定图"],
  },
  {
    pattern: /(ricoh|street fashion|street-photo|streetwear|golden hour|negative film|gr3)/i,
    aliases: ["街拍", "日系街拍", "Ricoh", "理光", "GR3", "时尚", "胶片"],
  },
];

function searchAliasesFor(...values) {
  const text = values.filter(Boolean).join(" ");
  const aliases = new Set();
  for (const rule of searchAliasRules) {
    if (rule.pattern.test(text)) {
      rule.aliases.forEach((alias) => aliases.add(alias));
    }
  }
  return [...aliases];
}

function addSceneStat(scene, { visible = 0, rated = 0, deleted = 0 } = {}) {
  const stat = sceneStats.get(scene) ?? { visible: 0, rated: 0, deleted: 0 };
  stat.visible += visible;
  stat.rated += rated;
  stat.deleted += deleted;
  sceneStats.set(scene, stat);
}

function deletedCard({ id, imagePath, label, manifest, prompt, scene, categories, saved }) {
  return `
    <article class="trashCard" data-trash-card data-id="${escapeAttr(id)}" data-src="${escapeAttr(saved.image_path ?? imagePath)}">
      <label class="trashSelect">
        <input type="checkbox" class="trashSelectInput" data-id="${escapeAttr(id)}" data-src="${escapeAttr(saved.image_path ?? imagePath)}" aria-label="选择 ${escapeAttr(label)}">
      </label>
      <img src="${escapeAttr(imagePath)}" alt="${escapeAttr(label)}" loading="lazy">
      <div>
        <strong>${escapeHtml(label)}</strong>
        <span>${escapeHtml(manifest.run_id)} · ${escapeHtml(sceneLabel(scene))}</span>
      </div>
      <button class="restoreDeleted" type="button"
        data-id="${escapeAttr(id)}"
        data-run="${escapeAttr(saved.run_id ?? manifest.run_id)}"
        data-label="${escapeAttr(saved.label ?? label)}"
        data-src="${escapeAttr(saved.image_path ?? imagePath)}"
        data-scene="${escapeAttr(saved.scene ?? scene)}"
        data-categories="${escapeAttr(saved.categories ?? categories.join(", "))}"
        data-rating="${escapeAttr(saved.rating ?? 0)}"
        data-comment="${escapeAttr(saved.comment ?? "")}"
        data-character-reserve="${isCharacterReserve(saved) ? "true" : "false"}"
        data-character-label="${escapeAttr(characterReserveLabel(saved, saved.label ?? label))}"
        data-prompt="${escapeAttr(saved.prompt ?? prompt.prompt ?? "")}">恢复</button>
    </article>`;
}

const sections = runs
  .map(({ manifest, images }) => {
    const prompts = manifest.prompts ?? [];
    const entries = prompts.map((prompt, index) => ({
      prompt,
      index,
      id: promptId(manifest, prompt, index),
    }));
    const usedIds = new Set(entries.map((entry) => entry.id));
    for (const [index, output] of (manifest.image_outputs ?? []).entries()) {
      const id = output.id ?? `${manifest.run_id}-${output.case ?? index + 1}`;
      if (usedIds.has(id)) continue;
      usedIds.add(id);
      entries.push({
        index,
        id,
        prompt: {
          id,
          label: output.label ?? `${index + 1}. ${id}`,
          prompt: output.prompt ?? "",
          scene_id: output.scene_id,
          categories: output.categories ?? [],
        },
      });
      if (output.path) images.set(id, output.path);
    }

    const cards = entries
      .map(({ prompt, index, id }) => {
        const scene = inferScene(manifest, prompt);
        const inheritedCategories = manifest.scene_id === "mixed" ? [] : manifest.categories ?? [];
        const promptCategories = prompt.categories ?? [];
        const categories = [
          ...(promptCategories.length ? [] : inheritedCategories),
          ...promptCategories,
          ...(promptCategories.length ? [] : [manifest.category]),
        ].filter(Boolean);
        const imagePath = images.get(id) ?? `outputs/${id}.png`;
        const imageFile = path.join(root, imagePath);
        const hasImage = fs.existsSync(imageFile);
        const label = prompt.label ?? `${index + 1}. ${id}`;
        const saved = feedbackItems[id] ?? {};
        const searchAliases = searchAliasesFor(
          manifest.run_id,
          scene,
          sceneLabel(scene),
          label,
          ...categories,
        );

        if (!hasImage || saved.deleted) {
          if (hasImage && saved.deleted) {
            addSceneStat(scene, { deleted: 1 });
            deletedImages.push(deletedCard({ id, imagePath, label, manifest, prompt, scene, categories, saved }));
          }
          return "";
        }

        visibleImages.push(id);
        const rating = Number(saved.rating ?? 0) || 0;
        const comment = saved.comment ?? "";
        const characterReserve = isCharacterReserve(saved);
        const reserveLabel = characterReserveLabel(saved, label);
        addSceneStat(scene, { visible: 1, rated: rating > 0 ? 1 : 0 });
        const badge = rating > 0 ? `<span class="ratingBadge">${"★".repeat(rating)}</span>` : "";
        const commentMark = comment.trim() ? `<span class="commentBadge">note</span>` : "";
        const reserveMark = characterReserve ? `<span class="reserveBadge">角色</span>` : "";
        const sceneMark = `<span class="sceneBadge">${escapeHtml(sceneLabel(scene))}</span>`;

        return `
          <button class="thumb" type="button"
            data-id="${escapeAttr(id)}"
            data-src="${escapeAttr(imagePath)}"
            data-label="${escapeAttr(label)}"
            data-run="${escapeAttr(manifest.run_id)}"
            data-scene="${escapeAttr(scene)}"
            data-scene-label="${escapeAttr(sceneLabel(scene))}"
            data-categories="${escapeAttr(categories.join(", "))}"
            data-search-extra="${escapeAttr(searchAliases.join(", "))}"
            data-rating="${escapeAttr(rating)}"
            data-comment="${escapeAttr(comment)}"
            data-character-reserve="${characterReserve ? "true" : "false"}"
            data-character-label="${escapeAttr(reserveLabel)}"
            data-prompt="${escapeAttr(prompt.prompt ?? "")}">
            <span class="bulkSelect"><input type="checkbox" class="bulkSelectInput" aria-label="选择 ${escapeAttr(label)}"></span>
            <img src="${escapeAttr(imagePath)}" alt="${escapeAttr(label)}" loading="lazy">
            ${badge}${commentMark}${reserveMark}${sceneMark}
            <span class="thumbLabel">${escapeHtml(label)}</span>
          </button>`;
      })
      .filter(Boolean)
      .join("\n");

    const promptOnlyItems = prompts
      .map((prompt, index) => {
        const id = promptId(manifest, prompt, index);
        const imagePath = images.get(id) ?? `outputs/${id}.png`;
        const imageFile = path.join(root, imagePath);
        if (fs.existsSync(imageFile)) {
          return "";
        }

        const label = prompt.label ?? `${index + 1}. ${id}`;
        return `
          <li>
            <strong>${escapeHtml(label)}</strong>
            <span>${escapeHtml(prompt.prompt ?? "")}</span>
          </li>`;
      })
      .filter(Boolean)
      .join("\n");

    if (!cards && promptOnlyItems && statusLabel(manifest.status) === "planned") {
      return "";
    }
    if (!cards && !promptOnlyItems) {
      return "";
    }

    return `
      <section data-run="${escapeAttr(manifest.run_id)}">
        <header>
          <h2>${escapeHtml(manifest.run_id)} <span>${escapeHtml(manifest.mode ?? "")}</span></h2>
          <p>${escapeHtml(manifest.feedback_instruction ?? "按图号打分并备注。")}</p>
        </header>
        ${
          cards
            ? `<div class="thumbGrid">${cards}</div>`
            : `<div class="promptOnly"><h3>仅 Prompt 记录</h3><p>这一轮用于整理 Prompt，没有生成图片。</p><ul>${promptOnlyItems}</ul></div>`
        }
      </section>`;
  })
  .join("\n");

const imageCount = visibleImages.length;
const deletedCount = deletedImages.length;
const savedCount = Object.values(feedbackItems).filter((item) => item && !item.deleted && (item.rating || item.comment)).length;
const sceneButtons = [...sceneStats.entries()]
  .sort((a, b) => b[1].visible - a[1].visible || sceneLabel(a[0]).localeCompare(sceneLabel(b[0])))
  .map(([scene, stat]) => {
    return `<button class="sceneFilter" type="button" data-scene-filter="${escapeAttr(scene)}">
      <strong>${escapeHtml(sceneLabel(scene))}</strong>
      <span>${stat.visible} visible · ${stat.rated} rated${stat.deleted ? ` · ${stat.deleted} deleted` : ""}</span>
    </button>`;
  })
  .join("\n");

const statusCounts = new Map();
for (const item of inspirationItems) {
  const status = statusLabel(item.status);
  statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
}

function isVideoInspiration(item) {
  return (
    /video/i.test(String(item.type ?? "")) ||
    toArray(item.video_paths).length > 0 ||
    toArray(item.categories).some((category) => /video/i.test(String(category)))
  );
}

function renderInspirationCards(items) {
  return items.map((item) => ({
    item,
    usedRuns: usageRunsForInspiration(item),
  }))
  .sort((a, b) => {
    const statusOrder = new Map([
      ["active", 0],
      ["new", 1],
      ["safety-filtered-new", 2],
      ["used-with-mismatch", 3],
      ["cooldown", 4],
      ["promoted", 5],
      ["parked-after-2026-05-02-020", 6],
      ["rejected", 7],
      ["archived", 8],
    ]);
    const aRank = statusOrder.get(statusLabel(a.item.status)) ?? 3;
    const bRank = statusOrder.get(statusLabel(b.item.status)) ?? 3;
    return aRank - bRank || String(b.item.created_at ?? "").localeCompare(String(a.item.created_at ?? "")) || a.item.id.localeCompare(b.item.id);
  })
  .map(({ item, usedRuns }) => {
    const status = statusLabel(item.status);
    const scene = normalizeScene(item.scene_id ?? "uncategorized");
    const categories = toArray(item.categories);
    const mechanics = toArray(item.mechanics).slice(0, 4);
    const antiPatterns = toArray(item.anti_patterns).slice(0, 3);
    const images = inspirationImagePaths(item);
    const videos = inspirationVideoPaths(item);
    const isVideo = isVideoInspiration(item);
    const archiveState = inspirationArchiveState(item, images);
    const allMechanics = toArray(item.mechanics);
    const allAntiPatterns = toArray(item.anti_patterns);
    return `
      <article class="factorCard factorKind-${isVideo ? "video" : "image"} factorStatus-${escapeAttr(status.replace(/[^a-z0-9_-]/gi, "-"))}" tabindex="0"
        data-factor-id="${escapeAttr(item.id)}"
        data-factor-kind="${isVideo ? "视频扰动" : "图片扰动"}"
        data-factor-status="${escapeAttr(status)}"
        data-factor-scene="${escapeAttr(scene)}"
        data-factor-weight="${escapeAttr(item.weight ?? "unset")}"
        data-factor-used="${escapeAttr(usedRuns.length ? usedRuns.join(", ") : "not run")}"
        data-factor-categories="${escapeAttr(categories.join(", "))}"
        data-factor-content="${escapeAttr(item.content || item.notes || item.source || "")}"
        data-factor-mechanics="${escapeAttr(allMechanics.join("\n"))}"
        data-factor-avoid="${escapeAttr(allAntiPatterns.join("\n"))}"
        data-factor-archive-state="${escapeAttr(archiveState.key)}"
        data-factor-archive-label="${escapeAttr(archiveState.label)}"
        data-factor-images="${escapeAttr(images.map(imageSrcForGallery).join("|"))}"
        data-factor-videos="${escapeAttr(videos.map(imageSrcForGallery).join("|"))}">
        ${
          images.length
            ? `<div class="referenceImages">${images
                .slice(0, 4)
                .map((imagePath) => `<img src="${escapeAttr(imageSrcForGallery(imagePath))}" alt="${escapeAttr(item.id)} reference" loading="lazy">`)
                .join("")}</div>`
            : `<div class="missingReference archiveState-${escapeAttr(archiveState.key)}">${escapeHtml(archiveState.emptyLabel)}</div>`
        }
        <span class="archiveStateBadge archiveState-${escapeAttr(archiveState.key)}">${isVideo ? "视频扰动" : "图片扰动"} · ${escapeHtml(archiveState.label)}${videos.length ? ` · 原视频 ${videos.length}` : ""}</span>
        <div class="factorCardTop">
          <strong>${escapeHtml(item.id)}</strong>
          <span>${escapeHtml(status)}</span>
        </div>
        <p>${escapeHtml(shortText(item.content || item.notes || item.source, 170))}</p>
        <dl>
          <div><dt>场景</dt><dd>${escapeHtml(sceneLabel(scene))}</dd></div>
          <div><dt>权重</dt><dd>${escapeHtml(item.weight ?? "unset")}</dd></div>
          <div><dt>使用</dt><dd>${usedRuns.length ? escapeHtml(usedRuns.join(", ")) : "未使用"}</dd></div>
          ${categories.length ? `<div><dt>标签</dt><dd>${escapeHtml(categories.slice(0, 5).join(", "))}${categories.length > 5 ? "…" : ""}</dd></div>` : ""}
        </dl>
        ${
          mechanics.length || antiPatterns.length
            ? `<details class="factorDetails"><summary>因子摘要</summary>
                ${mechanics.length ? `<p class="factorSmall"><b>mechanics:</b> ${escapeHtml(mechanics.join(" / "))}</p>` : ""}
                ${antiPatterns.length ? `<p class="factorSmall muted"><b>avoid:</b> ${escapeHtml(antiPatterns.join(" / "))}</p>` : ""}
              </details>`
            : ""
        }
      </article>`;
  })
  .join("\n");
}

const videoInspirationItems = inspirationItems.filter(isVideoInspiration);
const imageInspirationItems = inspirationItems.filter((item) => !isVideoInspiration(item));
const imageInspirationCards = renderInspirationCards(imageInspirationItems);
const videoInspirationCards = renderInspirationCards(videoInspirationItems);

const inspirationById = new Map(inspirationItems.map((item) => [item.id, item]));

function zhVideoLabel(value) {
  const text = String(value || "视频 Prompt").trim();
  const replacements = [
    [/Version A - World Cup broadcast cutaway/i, "版本 A：赛事转播观众切镜"],
    [/Version B - Phone-shot fan diary/i, "版本 B：朋友手机球迷日记"],
    [/Character-card \+ storyboard prompt test for 10s football fan video/i, "角色卡 + 分镜 Prompt：10 秒球迷视频测试"],
    [/Two video-reference storyboard tests: character motion and apparel fit demo/i, "两组视频参考分镜测试：角色动作 + 服装试拍"],
    [/Mirror apparel fit-demo: higher-energy music and retention camera moves/i, "镜前服装试拍：更强节奏与留存运镜"],
    [/Seedance 2\.0 prompt package v2 from 2026-06-02 video perturbation batch/i, "Seedance 2.0 视频 Prompt 包 v2：2026-06-02 四个视频扰动"],
    [/Seedance 2\.0 prompts from 2026-06-02 video perturbation batch/i, "Seedance 2.0 视频 Prompt 包：2026-06-02 四个视频扰动"],
    [/Q-version soft doll first-frame \+ rebound video/i, "Q 版软娃首帧 + 回弹视频"],
    [/Mirror athletic apparel fit-demo turnaround/i, "镜前运动服装转身试拍"],
    [/A - EDM mirror hook cut/i, "A：EDM 镜前强节奏版"],
    [/B - Gym pump mirror transition/i, "B：健身节奏镜前转场"],
    [/C - Night-city influencer tease/i, "C：夜景时尚短视频版"],
    [/D - Product fit-demo remix/i, "D：产品试穿节奏版"],
    [/dorm-room/i, "宿舍固定机位"],
    [/night street selfie/i, "夜街自拍视频"],
    [/room gesture/i, "室内手势互动"],
    [/couple walk pov/i, "牵手同行 POV"],
    [/pose transition/i, "姿态切换"],
    [/pure_text/i, "纯文本"],
    [/video prompt/i, "视频 Prompt"],
  ];
  return replacements.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), text);
}

function sourceTitle(sourceId) {
  const item = inspirationById.get(sourceId);
  if (!item) return sourceId || "未标来源";
  const content = shortText(item.content || item.source || item.notes || sourceId, 62);
  return `${sourceId}${content ? ` · ${content}` : ""}`;
}

function mediaForSourceId(sourceId, manifest) {
  const item = inspirationById.get(sourceId);
  const manifestSources = [
    ...toArray(manifest.asset_references),
    ...toArray(manifest.source_references),
    manifest.source_reference,
  ].filter(Boolean);
  const matchingSources = manifestSources.filter((source) => (
    source.inbox_id === sourceId ||
    source.id === sourceId ||
    source.source_inspiration === sourceId
  ));
  const imagePaths = existingMediaPaths([
    ...toArray(item?.asset_paths),
    ...matchingSources.flatMap((source) => [
      source.sheet_path,
      source.preview_path,
      source.image_path,
      source.reference_image,
      ...toArray(source.preview_paths),
      ...toArray(source.image_paths),
    ]),
  ]);
  const videoPaths = existingMediaPaths([
    ...toArray(item?.video_paths),
    ...matchingSources.flatMap((source) => [
      source.video_path,
      ...toArray(source.video_paths),
    ]),
  ]);
  return { imagePaths, videoPaths };
}

function manifestVideoSourceIds(manifest) {
  return [
    ...toArray(manifest.source_inspirations),
    manifest.source_reference,
    ...toArray(manifest.source_references),
  ]
    .filter(Boolean)
    .map((source) => typeof source === "string" ? source : source.inbox_id)
    .filter(Boolean)
    .filter((source, index, all) => all.indexOf(source) === index);
}

function videoSourceKey(manifest) {
  const sourceIds = manifestVideoSourceIds(manifest).sort();
  return sourceIds.length ? sourceIds.join("|") : `run:${manifest.run_id}`;
}

const videoRuns = runs
  .filter(({ manifest }) => manifest.type === "video_prompt_experiment" || /video/i.test(String(manifest.run_id ?? "")))
  .sort((a, b) => String(b.manifest.run_id ?? "").localeCompare(String(a.manifest.run_id ?? "")))
  .filter(({ manifest }, index, all) => {
    const key = videoSourceKey(manifest);
    return all.findIndex((item) => videoSourceKey(item.manifest) === key) === index;
  });

const videoPromptCards = videoRuns
  .map(({ manifest }) => {
    const experiments = [
      ...toArray(manifest.experiments),
      ...toArray(manifest.prompts),
    ];
    const sourceIds = manifestVideoSourceIds(manifest);
    const sourceReference = sourceIds.join(" · ");
    const groups = new Map();
    for (const [index, experiment] of experiments.entries()) {
      const sourceId = experiment.source_inspiration || toArray(experiment.source_inspirations)[0] || sourceIds[0] || `${manifest.run_id}-source`;
      if (!groups.has(sourceId)) groups.set(sourceId, []);
      groups.get(sourceId).push({ experiment, index });
    }
    return `
      <section class="videoPromptRun">
        <div class="videoPromptRunHead">
          <div>
            <h3>${escapeHtml(zhVideoLabel(manifest.title || manifest.run_id))}</h3>
            <p>${escapeHtml([manifest.run_id, manifest.status, sourceReference].filter(Boolean).join(" · "))}</p>
          </div>
          <span>${groups.size} 个 case · ${experiments.length} 条 Prompt</span>
        </div>
        <div class="videoPromptCaseGrid">
          ${[...groups.entries()].map(([sourceId, items], groupIndex) => {
            const media = mediaForSourceId(sourceId, manifest);
            return `<article class="videoPromptCase">
              <div class="videoPromptCaseHead">
                <div>
                  <strong>${escapeHtml(sourceTitle(sourceId))}</strong>
                  <span>${items.length} 个变体</span>
                </div>
                ${
                  sourceId && inspirationById.has(sourceId)
                    ? `<button class="videoPromptSource openFactorFromPrompt" type="button" data-factor-open="${escapeAttr(sourceId)}">查看来源</button>`
                    : ""
                }
              </div>
              ${
                media.imagePaths.length
                  ? `<div class="videoPromptMedia">${media.imagePaths.slice(0, 3).map((imagePath) => `<img src="${escapeAttr(imageSrcForGallery(imagePath))}" alt="${escapeAttr(sourceId)} keyframe" loading="lazy">`).join("")}</div>`
                  : ""
              }
              ${
                media.videoPaths.length
                  ? `<div class="videoPromptMediaLinks">${media.videoPaths.slice(0, 2).map((videoPath) => `<a href="${escapeAttr(imageSrcForGallery(videoPath))}">原视频</a>`).join("")}</div>`
                  : ""
              }
              <div class="videoVariantTabs" role="tablist">
                ${items.map(({ experiment }, index) => `<button class="videoVariantTab ${index === 0 ? "active" : ""}" type="button" data-video-case="${escapeAttr(manifest.run_id)}-${groupIndex}" data-video-panel="${index}">${escapeHtml(zhVideoLabel(experiment.label || experiment.id || `变体 ${index + 1}`))}</button>`).join("")}
              </div>
              <div class="videoVariantPanels" data-video-case-panels="${escapeAttr(manifest.run_id)}-${groupIndex}">
                ${items.map(({ experiment }, index) => {
                  const prompt = experiment.pure_text_prompt || experiment.storyboard_prompt_short || experiment.prompt || experiment.storyboard_prompt || "";
                  const reference = experiment.reference_video_prompt || experiment.recommended_reference || experiment.reference_instruction || "";
                  const negative = experiment.negative_prompt || "";
                  return `<section class="videoVariantPanel" data-video-panel="${index}" ${index === 0 ? "" : "hidden"}>
                    <div class="videoPromptCardTop">
                      <strong>${escapeHtml(zhVideoLabel(experiment.label || experiment.id || `变体 ${index + 1}`))}</strong>
                      <button class="copyVideoPrompt" type="button">复制 Prompt</button>
                    </div>
                    <pre class="videoPromptText">${escapeHtml(prompt)}</pre>
                    ${reference ? `<details class="videoPromptNegative"><summary>参考/素材用法</summary><p>${escapeHtml(reference)}</p></details>` : ""}
                    ${negative ? `<details class="videoPromptNegative"><summary>避坑约束</summary><p>${escapeHtml(negative)}</p></details>` : ""}
                  </section>`;
                }).join("")}
              </div>
            </article>`;
          }).join("\n")}
        </div>
      </section>`;
  })
  .join("\n");

const factorRunCards = runs
  .filter(({ manifest }) => Array.isArray(manifest.direction_factors) && manifest.direction_factors.length)
  .sort((a, b) => b.manifest.run_id.localeCompare(a.manifest.run_id))
  .map(({ manifest }) => {
    const factorNames = manifest.direction_factors.map((factor) => factor.factor).filter(Boolean);
    const effects = manifest.direction_factors
      .flatMap((factor) => toArray(factor.effects).map((effect) => `${factor.factor}: ${effect}`))
      .slice(0, 5);
    return `
      <article class="factorRunCard">
        <strong>${escapeHtml(manifest.run_id)}</strong>
        <span>${escapeHtml(factorNames.join(" · "))}</span>
        <p>${escapeHtml(manifest.title ?? manifest.mode ?? "")}</p>
        ${effects.length ? `<small>${escapeHtml(effects.join(" / "))}</small>` : ""}
      </article>`;
  })
  .join("\n");

const factorSummary = [...statusCounts.entries()]
  .sort((a, b) => a[0].localeCompare(b[0]))
  .map(([status, count]) => `${status}: ${count}`)
  .join(" · ");

function renderOptions(items, getLabel = (item) => item, getValue = (item) => item) {
  return toArray(items)
    .map((item) => `<option value="${escapeAttr(getValue(item))}">${escapeHtml(getLabel(item))}</option>`)
    .join("");
}

function isCharacterReserve(saved = {}) {
  return saved.character_reserve === true || saved.characterReserve === true;
}

function characterReserveLabel(saved = {}, fallback = "") {
  return String(saved.character_label ?? saved.characterLabel ?? saved.label ?? fallback ?? "").trim();
}

function actorReferences() {
  const refs = [];
  const seen = new Set();
  const addRef = (ref) => {
    if (!ref?.id || seen.has(ref.id)) return;
    const saved = feedbackItems[ref.id] ?? {};
    const rating = Number(saved.rating ?? 0) || 0;
    const reserve = isCharacterReserve(saved);
    if (saved.deleted || (!reserve && rating < 4)) return;
    seen.add(ref.id);
    refs.push({
      ...ref,
      label: reserve ? characterReserveLabel(saved, ref.label || ref.id) : (ref.label || ref.id),
      use: reserve
        ? "Gallery 一键收录的人物储备；优先保持这张图里的脸型、发型、气质和身材比例，可继续扩展成同一位虚拟演员。"
        : ref.use,
      priority: reserve ? -1 : ref.priority,
      rating,
      reserve,
    });
  };

  for (const actor of toArray(studioPresets.actor_refs)) {
    addRef({
      id: actor.id,
      label: actor.label || actor.id,
      path: actor.path,
      use: actor.use || "",
      priority: 0,
    });
  }

  for (const { manifest, images } of runs) {
    for (const [index, prompt] of toArray(manifest.prompts).entries()) {
      const id = promptId(manifest, prompt, index);
      if (seen.has(id)) continue;
      const scene = inferScene(manifest, prompt);
      const categories = [
        ...toArray(manifest.categories),
        ...toArray(prompt.categories),
      ].join(" ");
      const isCharacterCard = scene === "character-card" || /character-card|realistic-digital-human|角色卡|虚拟演员/i.test(categories + " " + prompt.label);
      const saved = feedbackItems[id] ?? {};
      const reserve = isCharacterReserve(saved);
      if (!isCharacterCard && !reserve) continue;
      const imagePath = images.get(id) ?? `outputs/${id}.png`;
      const filePath = path.isAbsolute(imagePath) ? imagePath : path.join(root, imagePath);
      if (!fs.existsSync(filePath)) continue;
      addRef({
        id,
        label: reserve ? characterReserveLabel(saved, prompt.label || id) : (prompt.label || id),
        path: imagePath,
        use: /realistic-digital-human|真人感|虚拟演员/i.test(categories + " " + prompt.label)
          ? "真人感虚拟演员，可优先用于 AI 摄影棚和 Seedance 视频"
          : "历史角色卡素材，可作为风格/人物参考",
        priority: /realistic-digital-human|真人感|虚拟演员/i.test(categories + " " + prompt.label) ? 1 : 2,
      });
    }
  }

  return refs.sort((a, b) => (a.priority ?? 9) - (b.priority ?? 9) || String(b.id).localeCompare(String(a.id)));
}

const studioActorRefs = actorReferences();

function renderBeautyControls() {
  return toArray(studioPresets.beauty_controls)
    .map((item, index) => {
      const id = `studioBeauty${index}`;
      return `<label class="studioCheck" for="${escapeAttr(id)}">
        <input id="${escapeAttr(id)}" type="checkbox" value="${escapeAttr(item)}">
        <span>${escapeHtml(item)}</span>
      </label>`;
    })
    .join("");
}

const studioPanel = `
  <section class="studioSection">
    <div class="studioHero">
      <div>
        <h2>${escapeHtml(studioPresets.title || "AI Photo Studio")}</h2>
        <p>${escapeHtml(studioPresets.summary || "人物参考 + 场景 + 摄影参数 + 套图生成。")} 选择参数后可直接拼装 Prompt，复制或加入项目队列。</p>
      </div>
    </div>

    <div class="studioGrid">
      <section class="studioPanelBlock studioWide">
        <h3>创建套图 Prompt</h3>
        <div class="studioBuilder">
          <label>
            <span>人物参考</span>
            <select id="studioActor">
              ${renderOptions(studioActorRefs, (actor) => `${actor.label || actor.id} · ${actor.id}`, (actor) => actor.id)}
            </select>
          </label>
          <label>
            <span>拍摄场景</span>
            <select id="studioScene">
              ${renderOptions(studioPresets.scene_presets)}
            </select>
          </label>
          <label>
            <span>服装风格</span>
            <select id="studioWardrobe">
              ${renderOptions(studioPresets.wardrobe_presets)}
            </select>
          </label>
          <label>
            <span>摄影语言</span>
            <select id="studioArchetype">
              ${renderOptions(studioPresets.photographic_archetypes)}
            </select>
          </label>
          <label>
            <span>器材 / 胶片</span>
            <select id="studioCamera">
              ${renderOptions(studioPresets.camera_profiles)}
            </select>
          </label>
          <label>
            <span>张数</span>
            <input id="studioSetSize" type="number" min="1" max="12" value="4">
          </label>
        </div>
        <div class="studioActorPreview" id="studioActorPreview"></div>
        <div class="studioBeautyBox">
          <strong>重点加工</strong>
          <div class="studioCheckGrid">${renderBeautyControls()}</div>
        </div>
        <label class="studioFreeform">
          <span>补充要求</span>
          <textarea id="studioNotes" placeholder="例如：保持地铁主线那种远距离故事感；亚洲面孔，高挑长腿，真实手机抓拍，不要棚拍。"></textarea>
        </label>
        <div class="studioPromptActions">
          <button class="studioPrimary" type="button" id="studioCopyPrompt">复制 Prompt</button>
          <button type="button" id="studioQueuePrompt">加入任务队列</button>
          <span id="studioQueueStatus"></span>
        </div>
        <textarea class="studioPromptOutput" id="studioPromptOutput" placeholder="这里会出现拼装后的套图 prompt。"></textarea>
      </section>
    </div>
  </section>`;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Prompt Lab 图库</title>
  <style>
    :root {
      color-scheme: dark;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --bg: #070808;
      --bg-2: #0d0f0f;
      --panel: rgba(17, 20, 20, 0.88);
      --panel-solid: #121515;
      --panel-soft: #161a1a;
      --surface: #191d1d;
      --surface-2: #202525;
      --line: rgba(190, 205, 205, 0.16);
      --line-strong: rgba(111, 232, 216, 0.42);
      --text: #e9f1f6;
      --muted: #9aa3a7;
      --muted-2: #687174;
      --accent: #65ead7;
      --accent-2: #8aa4ff;
      --warning: #e6bf6a;
      --danger: #ff8d7d;
      background: var(--bg);
      color: var(--text);
    }
    body {
      margin: 0;
      padding: 18px;
      min-height: 100vh;
      background:
        radial-gradient(circle at 18% -10%, rgba(101, 234, 215, 0.08), transparent 32%),
        radial-gradient(circle at 84% 2%, rgba(230, 191, 106, 0.055), transparent 30%),
        linear-gradient(180deg, #090b0b 0%, #050606 46%, #080909 100%);
    }
    button, textarea {
      font: inherit;
    }
    main {
      max-width: 1680px;
      margin: 0 auto;
    }
    .appChrome {
      position: sticky;
      top: 0;
      z-index: 4;
      margin: -18px -18px 16px;
      padding: 0 18px 10px;
      background: rgba(6, 10, 15, 0.82);
      border-bottom: 1px solid #d9d0c3;
      backdrop-filter: blur(10px);
    }
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      padding: 14px 0 10px;
    }
    h1 {
      font-size: 20px;
      margin: 0;
      letter-spacing: 0;
    }
    .intro {
      margin: 0;
      color: #625b50;
      line-height: 1.4;
      font-size: 13px;
      text-align: right;
    }
    .topTabs {
      display: flex;
      gap: 8px;
      margin: 0;
      padding: 0;
      background: transparent;
    }
    .tabButton {
      min-height: 40px;
      padding: 8px 14px;
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      background: #fffefa;
      color: #1c1a17;
      cursor: pointer;
      font-weight: 750;
      text-align: center;
    }
    .tabButton.active {
      border-color: #1c1a17;
      background: #1c1a17;
      color: #fff8ee;
    }
    .tabPanel[hidden] {
      display: none;
    }
    .utilityTabs {
      margin-left: auto;
    }
    .utilityTabs .tabButton {
      min-height: 34px;
      padding: 6px 10px;
      color: #625b50;
      background: transparent;
      font-weight: 650;
    }
    .utilityTabs .tabButton.active {
      color: #fff8ee;
      background: #473f35;
      border-color: #473f35;
    }
    .galleryShell {
      display: grid;
      grid-template-columns: 238px minmax(0, 1fr) 360px;
      gap: 16px;
      align-items: start;
    }
    .sidebar {
      position: sticky;
      top: 108px;
      max-height: calc(100vh - 126px);
      overflow: auto;
      padding-right: 2px;
    }
    .galleryWorkspace {
      min-width: 0;
    }
    .galleryControls {
      position: sticky;
      top: 108px;
      z-index: 2;
      display: grid;
      grid-template-columns: minmax(180px, 1fr) minmax(140px, 0.7fr) minmax(132px, 0.6fr);
      gap: 8px;
      align-items: center;
      margin: 0 0 14px;
      padding: 10px;
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      background: rgba(255, 254, 250, 0.94);
      backdrop-filter: blur(10px);
    }
    .galleryControls input,
    .galleryControls select {
      width: 100%;
      box-sizing: border-box;
      min-height: 36px;
      border: 1px solid #d6cbbd;
      border-radius: 7px;
      background: #fffefa;
      color: #1c1a17;
      padding: 0 10px;
      font: inherit;
      font-size: 13px;
    }
    .reviewInspector {
      position: sticky;
      top: 108px;
      max-height: calc(100vh - 126px);
      min-width: 0;
      overflow: auto;
      display: grid;
      gap: 12px;
      padding: 12px;
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      background: rgba(255, 254, 250, 0.94);
      backdrop-filter: blur(10px);
    }
    .inspectorEmpty {
      display: grid;
      place-items: center;
      min-height: 220px;
      padding: 18px;
      border: 1px dashed #d6cbbd;
      border-radius: 8px;
      color: #6d6459;
      text-align: center;
      line-height: 1.5;
      font-size: 13px;
    }
    .inspectorEmpty[hidden] {
      display: none;
    }
    .inspectorBody {
      display: grid;
      gap: 12px;
    }
    .inspectorBody[hidden] {
      display: none;
    }
    .inspectorPreview {
      width: 100%;
      max-height: 44vh;
      object-fit: contain;
      display: block;
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      background: #15120f;
      cursor: zoom-in;
    }
    .inspectorKicker {
      margin: 0 0 4px;
      color: #6d6459;
      font-size: 11px;
      font-weight: 800;
      line-height: 1.35;
      word-break: break-word;
    }
    .inspectorTitle {
      margin: 0;
      font-size: 15px;
      line-height: 1.35;
      word-break: break-word;
    }
    .inspectorMeta {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .inspectorMeta span {
      min-height: 24px;
      box-sizing: border-box;
      padding: 5px 8px;
      border: 1px solid #e2d8ca;
      border-radius: 999px;
      background: #f8f3ea;
      color: #473f35;
      font-size: 11px;
      font-weight: 800;
      line-height: 1;
    }
    .inspectorPrompt {
      max-height: 24vh;
    }
    .inspectorActions {
      display: flex;
      gap: 8px;
    }
    .inspectorActions button {
      flex: 1 1 0;
    }
    .bulkAction {
      min-height: 36px;
      border: 1px solid #d6cbbd;
      border-radius: 7px;
      background: #fffefa;
      color: #473f35;
      cursor: pointer;
      font-weight: 800;
      white-space: nowrap;
    }
    .bulkAction.danger {
      color: #7f1d1d;
      border-color: #efb5a9;
      background: #fff1ee;
    }
    .bulkAction:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .bulkSelect {
      position: absolute;
      z-index: 2;
      right: 6px;
      bottom: 6px;
      display: grid;
      place-items: center;
      width: 26px;
      height: 26px;
      border-radius: 7px;
      background: rgba(6, 10, 15, 0.72);
      border: 1px solid rgba(255,255,255,0.14);
    }
    .bulkSelectInput,
    .trashSelectInput {
      margin: 0;
      accent-color: #65ead7;
    }
    .thumb.batchSelected {
      border-color: #65ead7;
      box-shadow: 0 0 0 2px rgba(101, 234, 215, 0.28), 0 16px 34px rgba(0, 0, 0, 0.34);
    }
    .bulkStatus {
      min-height: 18px;
      margin: -4px 0 10px;
      color: #6d6459;
      font-size: 12px;
    }
    .viewButtons {
      display: flex;
      justify-content: flex-start;
      gap: 6px;
    }
    .viewButton {
      min-width: 42px;
      min-height: 36px;
      border: 1px solid #d6cbbd;
      border-radius: 7px;
      background: #fffefa;
      color: #473f35;
      cursor: pointer;
      font-weight: 800;
    }
    .viewButton.active {
      border-color: #1c1a17;
      background: #1c1a17;
      color: #fff8ee;
    }
    .sceneNav {
      display: grid;
      grid-template-columns: 1fr;
      gap: 8px;
      margin: 0;
    }
    .sceneFilter {
      min-height: 48px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      justify-content: center;
      gap: 5px;
      padding: 10px 12px;
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      background: #fffefa;
      color: #1c1a17;
      cursor: pointer;
      text-align: left;
    }
    .sceneFilter strong {
      font-size: 14px;
      letter-spacing: 0;
    }
    .sceneFilter span {
      color: #6d6459;
      font-size: 12px;
    }
    .sceneFilter.active {
      border-color: #1c1a17;
      background: #1c1a17;
      color: #fff8ee;
    }
    .sceneFilter.active span {
      color: #d8cdbd;
    }
    .factorSection {
      margin: 0 0 18px;
      padding: 12px;
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      background: #fffefa;
    }
    .factorSection h2,
    .studioSection h2,
    .trashSection h2 {
      margin: 0;
      font-size: 14px;
      letter-spacing: 0;
    }
    .studioSection {
      margin: 0 0 18px;
    }
    .studioHero {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin: 0 0 14px;
      padding: 14px;
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      background: #fffefa;
    }
    .studioHero p {
      margin: 6px 0 0;
      color: #6d6459;
      font-size: 13px;
      line-height: 1.4;
    }
    .studioGrid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .studioPanelBlock {
      min-width: 0;
      padding: 12px;
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      background: #fffefa;
    }
    .studioPanelBlock h3 {
      margin: 0 0 8px;
      font-size: 13px;
    }
    .studioPanelBlock p {
      margin: 0 0 10px;
      color: #6d6459;
      font-size: 12px;
      line-height: 1.4;
    }
    .studioBuilder {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }
    .studioBuilder label,
    .studioFreeform {
      display: grid;
      gap: 6px;
      color: #625b50;
      font-size: 12px;
      font-weight: 750;
    }
    .studioBuilder select,
    .studioBuilder input,
    .studioFreeform textarea,
    .studioPromptOutput {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      background: #fffefa;
      color: #1c1a17;
      padding: 9px 10px;
      font: inherit;
      font-size: 13px;
    }
    .studioFreeform {
      margin-top: 12px;
    }
    .studioFreeform textarea {
      min-height: 74px;
      resize: vertical;
    }
    .studioBeautyBox {
      margin-top: 12px;
      padding: 10px;
      border: 1px solid #e2d8ca;
      border-radius: 8px;
      background: #f8f3ea;
    }
    .studioBeautyBox strong {
      display: block;
      margin-bottom: 8px;
      font-size: 12px;
    }
    .studioCheckGrid {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .studioCheck {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 30px;
      padding: 4px 8px;
      border: 1px solid #e2d8ca;
      border-radius: 999px;
      background: #fffefa;
      color: #473f35;
      font-size: 12px;
      cursor: pointer;
    }
    .studioActorPreview {
      display: grid;
      grid-template-columns: 82px minmax(0, 1fr);
      gap: 10px;
      align-items: center;
      margin-top: 12px;
      padding: 8px;
      border: 1px solid #e2d8ca;
      border-radius: 8px;
      background: #f8f3ea;
    }
    .studioActorPreview[hidden] {
      display: none;
    }
    .studioActorPreview img {
      width: 82px;
      aspect-ratio: 3 / 4;
      object-fit: cover;
      border-radius: 7px;
      background: #e7dccd;
    }
    .studioActorPreview strong {
      display: block;
      margin-bottom: 4px;
      font-size: 13px;
    }
    .studioActorPreview span {
      display: block;
      color: #8a7f71;
      font-size: 11px;
      margin-bottom: 6px;
    }
    .studioActorPreview p {
      margin: 0;
      color: #625b50;
      font-size: 12px;
      line-height: 1.35;
    }
    .studioCheck input {
      margin: 0;
    }
    .studioPromptActions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 12px 0 10px;
    }
    .studioPromptActions button {
      min-height: 36px;
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      background: #fffefa;
      color: #1c1a17;
      padding: 7px 11px;
      cursor: pointer;
      font-weight: 800;
    }
    .studioPromptActions .studioPrimary {
      border-color: #1c1a17;
      background: #1c1a17;
      color: #fff8ee;
    }
    #studioQueueStatus {
      color: #6d6459;
      font-size: 12px;
    }
    .studioPromptOutput {
      min-height: 180px;
      resize: vertical;
      line-height: 1.5;
    }
    .studioWide {
      grid-column: 1 / -1;
    }
    .factorSummary {
      margin: 6px 0 0;
      color: #6d6459;
      font-size: 12px;
      line-height: 1.35;
    }
    .factorSubhead {
      margin: 14px 0 8px;
      font-size: 13px;
      color: #1c1a17;
    }
    .factorGrid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      gap: 10px;
      margin-top: 12px;
    }
    .factorCard,
    .factorRunCard {
      padding: 8px;
      border: 1px solid #e2d8ca;
      border-radius: 8px;
      background: #f8f3ea;
      min-width: 0;
    }
    .factorCard {
      position: relative;
      cursor: zoom-in;
    }
    .factorCard:hover {
      border-color: #b69b63;
      background: #fff8ee;
    }
    .referenceImages {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(72px, 1fr));
      gap: 6px;
      margin-bottom: 8px;
    }
    .referenceImages img {
      width: 100%;
      aspect-ratio: 1 / 1;
      object-fit: cover;
      border-radius: 6px;
      background: #e7dccd;
      display: block;
    }
    .missingReference {
      display: grid;
      place-items: center;
      min-height: 132px;
      margin-bottom: 8px;
      border: 1px dashed #cbbda9;
      border-radius: 6px;
      color: #7b7164;
      background: #f1eadf;
      font-size: 12px;
      font-weight: 700;
    }
    .missingReference.archiveState-text-only {
      border-style: solid;
      color: #5d5549;
      background: #ece6dc;
    }
    .archiveStateBadge {
      position: absolute;
      top: 14px;
      left: 14px;
      display: inline-flex;
      align-items: center;
      min-height: 22px;
      box-sizing: border-box;
      padding: 3px 8px;
      border-radius: 999px;
      border: 1px solid rgba(28, 26, 23, 0.12);
      background: rgba(255, 254, 250, 0.92);
      color: #473b2d;
      font-size: 11px;
      font-weight: 800;
      line-height: 1;
      box-shadow: 0 1px 4px rgba(28, 26, 23, 0.12);
    }
    .archiveStateBadge.archiveState-archived {
      background: rgba(220, 252, 231, 0.94);
      color: #14532d;
    }
    .archiveStateBadge.archiveState-missing {
      background: rgba(254, 226, 226, 0.94);
      color: #7f1d1d;
    }
    .archiveStateBadge.archiveState-text-only {
      background: rgba(231, 220, 205, 0.94);
      color: #473b2d;
    }
    .factorCardTop {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 8px;
    }
    .factorCardTop strong,
    .factorRunCard strong {
      font-size: 12px;
      line-height: 1.25;
      word-break: break-word;
    }
    .factorCardTop span {
      flex: 0 0 auto;
      padding: 3px 7px;
      border-radius: 999px;
      background: #e7dccd;
      color: #473b2d;
      font-size: 11px;
      font-weight: 700;
    }
    .factorStatus-new .factorCardTop span,
    .factorStatus-safety-filtered-new .factorCardTop span {
      background: #dbeafe;
      color: #173b71;
    }
    .factorStatus-promoted .factorCardTop span {
      background: #dcfce7;
      color: #14532d;
    }
    .factorStatus-cooldown .factorCardTop span,
    .factorStatus-used-with-mismatch .factorCardTop span {
      background: #fee2e2;
      color: #7f1d1d;
    }
    .factorCard p,
    .factorRunCard p {
      margin: 0 0 6px;
      color: #463f36;
      font-size: 12px;
      line-height: 1.4;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .factorCard dl {
      display: grid;
      gap: 4px;
      margin: 0 0 8px;
      font-size: 11px;
      line-height: 1.35;
    }
    .factorCard dl div {
      display: grid;
      grid-template-columns: 50px minmax(0, 1fr);
      gap: 8px;
    }
    .factorCard dt {
      color: #7b7164;
      font-weight: 700;
    }
    .factorCard dd {
      margin: 0;
      color: #2c271f;
      word-break: break-word;
    }
    .factorSmall {
      margin-top: 6px !important;
    }
    .factorDetails {
      margin-top: 8px;
      font-size: 12px;
    }
    .factorDetails summary {
      cursor: pointer;
      color: #6d6459;
      font-weight: 700;
    }
    .muted {
      color: #766b5d !important;
    }
    .factorRunGrid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
      gap: 8px;
    }
    .factorRunCard {
      background: #f4efe6;
    }
    .factorRunCard span,
    .factorRunCard small {
      display: block;
      margin-top: 5px;
      color: #6d6459;
      font-size: 11px;
      line-height: 1.35;
    }
    .trashSection {
      margin: 0 0 18px;
      padding: 12px;
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      background: #fffefa;
    }
    .trashSection summary {
      cursor: pointer;
      font-weight: 700;
      font-size: 14px;
    }
    .trashGrid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 10px;
      margin-top: 12px;
    }
    .trashCard {
      display: grid;
      grid-template-columns: 28px 56px minmax(0, 1fr) auto;
      align-items: center;
      gap: 10px;
      padding: 8px;
      border: 1px solid #e2d8ca;
      border-radius: 8px;
      background: #f6f1e8;
    }
    .trashActions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 12px 0 0;
    }
    .trashSelect {
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border: 1px solid #e2d8ca;
      border-radius: 7px;
      background: #fffefa;
    }
    .trashCard.trashSelected {
      border-color: #efb5a9;
      box-shadow: 0 0 0 1px rgba(255, 141, 125, 0.22);
    }
    .trashCard img {
      width: 56px;
      height: 56px;
      object-fit: cover;
      border-radius: 6px;
      display: block;
    }
    .trashCard strong {
      display: block;
      font-size: 12px;
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .trashCard span {
      display: block;
      margin-top: 3px;
      color: #6d6459;
      font-size: 11px;
      line-height: 1.25;
    }
    .restoreDeleted {
      height: 32px;
      padding: 0 10px;
      border: 1px solid #b69b63;
      border-radius: 6px;
      background: #f4c542;
      color: #21180a;
      cursor: pointer;
      font-weight: 700;
      font-size: 12px;
    }
    section {
      margin: 0 0 28px;
    }
    header {
      display: flex;
      align-items: end;
      justify-content: space-between;
      gap: 24px;
      margin: 0 0 8px;
      border-top: 1px solid #d8d0c4;
      padding-top: 12px;
    }
    h2 {
      font-size: 15px;
      margin: 0;
      letter-spacing: 0;
    }
    h2 span {
      font-size: 12px;
      font-weight: 500;
      color: #7b7164;
      margin-left: 8px;
    }
    header p {
      margin: 0;
      color: #625b50;
      font-size: 12px;
      max-width: 560px;
      line-height: 1.35;
    }
    .thumbGrid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
      gap: 8px;
    }
    .galleryPanel.view-large .thumbGrid {
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      gap: 12px;
    }
    .galleryPanel.view-list .thumbGrid {
      grid-template-columns: 1fr;
      gap: 6px;
    }
    .thumb {
      position: relative;
      aspect-ratio: 1 / 1;
      display: block;
      padding: 0;
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      overflow: hidden;
      background: #ddd4c8;
      cursor: zoom-in;
      text-align: left;
      box-shadow: none;
    }
    .galleryPanel.view-list .thumb {
      aspect-ratio: auto;
      min-height: 86px;
      display: grid;
      grid-template-columns: 86px minmax(0, 1fr);
      background: #fffefa;
    }
    .galleryPanel.view-list .thumb img {
      height: 86px;
    }
    .galleryPanel.view-list .thumbLabel {
      position: static;
      display: flex;
      align-items: center;
      padding: 10px 12px;
      background: transparent;
      color: #1c1a17;
      font-size: 13px;
      white-space: normal;
    }
    .galleryPanel.view-list .sceneBadge {
      left: 96px;
      bottom: 8px;
      color: #473f35;
      background: #eee5d7;
    }
    .galleryPanel.view-list .ratingBadge {
      left: 8px;
    }
    .galleryPanel.view-list .reserveBadge {
      left: 62px;
      top: 6px;
    }
    .thumb[hidden] {
      display: none;
    }
    .thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      transition: transform 160ms ease;
    }
    .thumb:hover img {
      transform: scale(1.04);
    }
    .thumbLabel {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      padding: 18px 6px 5px;
      background: linear-gradient(transparent, rgba(0, 0, 0, 0.68));
      color: white;
      font-size: 11px;
      line-height: 1.2;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ratingBadge, .commentBadge, .reserveBadge, .sceneBadge {
      position: absolute;
      z-index: 1;
      border-radius: 999px;
      color: #1f180e;
      font-size: 10px;
      line-height: 1;
      padding: 4px 6px;
      background: rgba(255, 220, 96, 0.92);
      box-shadow: 0 1px 5px rgba(0,0,0,0.24);
    }
    .ratingBadge {
      top: 6px;
      left: 6px;
    }
    .commentBadge {
      top: 6px;
      right: 6px;
      background: rgba(245, 245, 239, 0.9);
    }
    .reserveBadge {
      top: 30px;
      left: 6px;
      color: #f8f4eb;
      background: rgba(64, 118, 255, 0.88);
    }
    .sceneBadge {
      left: 6px;
      bottom: 29px;
      max-width: calc(100% - 12px);
      color: #f7efe4;
      background: rgba(20, 17, 13, 0.72);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    dialog {
      width: min(1500px, calc(100vw - 24px));
      height: min(980px, calc(100vh - 24px));
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: #15120f;
      color: #f8f3ec;
      box-shadow: 0 28px 80px rgba(0, 0, 0, 0.45);
    }
    dialog::backdrop {
      background: rgba(20, 17, 13, 0.72);
    }
    .viewer {
      height: 100%;
      min-height: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 360px;
    }
    .viewerImage {
      position: relative;
      min-width: 0;
      min-height: 0;
      height: 100%;
      box-sizing: border-box;
      display: grid;
      place-items: center;
      padding: 16px 56px;
      background: #0f0d0b;
      overflow: hidden;
    }
    .viewerImage img {
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      object-fit: contain;
      display: block;
      cursor: zoom-in;
    }
    .navButton {
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      width: 38px;
      height: 52px;
      display: grid;
      place-items: center;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.08);
      color: white;
      cursor: pointer;
      font-size: 24px;
    }
    .navButton:hover {
      background: rgba(255, 255, 255, 0.15);
    }
    .prevButton {
      left: 10px;
    }
    .nextButton {
      right: 10px;
    }
    .viewerMeta {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px;
      border-left: 1px solid rgba(255, 255, 255, 0.12);
      background: #211d18;
      min-width: 0;
      min-height: 0;
      overflow: auto;
    }
    .viewerMeta h3 {
      margin: 0;
      font-size: 16px;
      letter-spacing: 0;
    }
    .viewerMeta .run {
      margin: 0;
      color: #c9bda9;
      font-size: 12px;
    }
    .viewerMeta .scene {
      margin: -6px 0 0;
      color: #f5d579;
      font-size: 12px;
      line-height: 1.4;
    }
    .viewerMeta .categories {
      margin: -4px 0 0;
      color: #a99d8e;
      font-size: 12px;
      line-height: 1.45;
      word-break: break-word;
    }
    .prompt {
      margin: 0;
      color: #e5dbca;
      font-size: 12px;
      line-height: 1.55;
      max-height: 22vh;
      overflow: auto;
      border-top: 1px solid rgba(255,255,255,0.1);
      padding-top: 10px;
    }
    .promptHeader {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: -6px;
    }
    .promptHeader span {
      color: #c9bda9;
      font-size: 12px;
    }
    .copyPrompt {
      width: 32px;
      height: 32px;
      padding: 0;
      display: grid;
      place-items: center;
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
      cursor: pointer;
      font-size: 16px;
    }
    .copyPrompt.copied {
      border-color: #f4c542;
      color: #f4c542;
    }
    .topActions {
      display: flex;
      gap: 8px;
      justify-content: space-between;
    }
    .close, .save, .delete, .clearRating {
      height: 32px;
      padding: 0 12px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
      cursor: pointer;
    }
    .delete {
      color: #ffd6cc;
      border-color: rgba(255, 120, 92, 0.38);
    }
    .save {
      background: #f4c542;
      border-color: #f4c542;
      color: #21180a;
      font-weight: 700;
    }
    .feedbackBox {
      display: grid;
      gap: 10px;
      padding: 12px;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 8px;
      background: rgba(255,255,255,0.05);
    }
    .stars {
      display: flex;
      gap: 4px;
      align-items: center;
    }
    .star {
      width: 34px;
      height: 34px;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: rgba(255,255,255,0.08);
      color: #8f8575;
      cursor: pointer;
      font-size: 21px;
      line-height: 1;
    }
    .star.active {
      color: #ffd75f;
      background: rgba(255, 215, 95, 0.14);
    }
    textarea {
      width: 100%;
      box-sizing: border-box;
      min-height: 92px;
      resize: vertical;
      padding: 10px;
      border-radius: 6px;
      border: 1px solid rgba(255,255,255,0.16);
      background: rgba(0,0,0,0.2);
      color: #fff8ee;
      line-height: 1.45;
    }
    .reserveControls {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 8px;
      align-items: center;
    }
    .reserveCheck {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 34px;
      color: #fff8ee;
      font-size: 12px;
      white-space: nowrap;
    }
    .reserveCheck input {
      margin: 0;
    }
    .reserveControls input[type="text"] {
      min-width: 0;
      height: 34px;
      box-sizing: border-box;
      padding: 0 10px;
      border: 1px solid rgba(255,255,255,0.16);
      border-radius: 6px;
      background: rgba(0,0,0,0.2);
      color: #fff8ee;
    }
    .reserveSave {
      height: 34px;
      padding: 0 12px;
      border: 1px solid rgba(98, 147, 255, 0.62);
      border-radius: 6px;
      background: rgba(98, 147, 255, 0.18);
      color: #eef4ff;
      cursor: pointer;
      font-weight: 700;
      white-space: nowrap;
    }
    .reserveSave.active {
      border-color: rgba(255, 220, 96, 0.82);
      background: rgba(255, 220, 96, 0.18);
      color: #ffe59a;
    }
    .status {
      min-height: 18px;
      margin: 0;
      color: #cfbea7;
      font-size: 12px;
      line-height: 1.4;
    }
    .promptOnly {
      background: #fffefa;
      border: 1px dashed #cfc5b7;
      border-radius: 8px;
      padding: 16px;
    }
    .promptOnly h3 {
      margin: 0 0 6px;
      font-size: 15px;
    }
    .promptOnly p {
      margin: 0 0 12px;
      color: #6d6459;
      font-size: 13px;
    }
    .promptOnly ul {
      margin: 0;
      padding-left: 20px;
      color: #4f483f;
      font-size: 12px;
      line-height: 1.5;
    }
    .promptOnly li {
      margin: 0 0 8px;
    }
    .promptOnly strong {
      display: block;
      margin-bottom: 2px;
    }
    .promptOnly span {
      color: #665e54;
    }
    @media (max-width: 860px) {
      body {
        padding: 12px;
      }
      .appChrome {
        margin: -12px -12px 12px;
        padding: 0 12px 10px;
      }
      .topbar {
        display: block;
        padding: 12px 0 8px;
      }
      .intro {
        margin-top: 5px;
        text-align: left;
      }
      .topTabs {
        overflow-x: auto;
      }
      .galleryShell {
        grid-template-columns: 1fr;
      }
      .studioGrid {
        grid-template-columns: 1fr;
      }
      .studioHero {
        align-items: flex-start;
        flex-direction: column;
      }
      .studioBuilder {
        grid-template-columns: 1fr;
      }
      .sidebar {
        position: static;
        max-height: none;
      }
      .reviewInspector {
        position: static;
        max-height: none;
      }
      .sceneNav {
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      }
    .galleryControls {
      position: static;
      grid-template-columns: 1fr;
      }
      header {
        display: block;
      }
      header p {
        margin-top: 8px;
      }
      .thumbGrid {
        grid-template-columns: repeat(auto-fill, minmax(82px, 1fr));
        gap: 6px;
      }
      dialog {
        width: calc(100vw - 12px);
        height: calc(100vh - 12px);
      }
      .viewer {
        grid-template-columns: 1fr;
        grid-template-rows: minmax(0, 58vh) auto;
      }
      .viewerImage {
        height: 58vh;
        padding: 10px 46px;
      }
      .viewerMeta {
        max-height: 42vh;
        border-left: 0;
        border-top: 1px solid rgba(255, 255, 255, 0.12);
      }
    }
    .resultCount {
      color: #6d6459;
      font-size: 12px;
      line-height: 1.35;
      white-space: nowrap;
    }
    .searchSummary {
      margin: -8px 0 14px;
      min-height: 17px;
      color: #6d6459;
      font-size: 12px;
      line-height: 1.4;
    }
    .searchSummary strong {
      color: #1f1b16;
    }
    .clearFilters {
      min-height: 36px;
      border: 1px solid #d6cbbd;
      border-radius: 7px;
      background: #fffefa;
      color: #473f35;
      cursor: pointer;
      font-weight: 700;
    }
    .factorKindTabs {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 14px 0 16px;
    }
    .factorKindTab {
      min-height: 34px;
      border: 1px solid #d6cbbd;
      border-radius: 999px;
      padding: 0 13px;
      background: #fffefa;
      color: #473f35;
      cursor: pointer;
      font-size: 13px;
      font-weight: 800;
    }
    .factorKindTab.active {
      border-color: #1f1b16;
      background: #1f1b16;
      color: #fff8ee;
    }
    .factorKindPanel[hidden] {
      display: none;
    }
    .videoPromptPanel {
      display: grid;
      gap: 16px;
    }
    .videoPromptRun {
      border: 1px solid #d6cbbd;
      border-radius: 8px;
      background: #fffefa;
      padding: 16px;
    }
    .videoPromptRunHead {
      display: flex;
      justify-content: space-between;
      gap: 14px;
      margin-bottom: 14px;
    }
    .videoPromptRunHead h3 {
      margin: 0 0 5px;
      font-size: 18px;
    }
    .videoPromptRunHead p,
    .videoPromptMeta {
      margin: 0;
      color: #6d6459;
      font-size: 12px;
      line-height: 1.45;
    }
    .openFactorFromPrompt,
    .videoPromptSource {
      min-height: 28px;
      border: 1px solid #cdbda7;
      border-radius: 999px;
      background: #fffaf1;
      color: #5b3d13;
      cursor: pointer;
      font-size: 12px;
      font-weight: 750;
    }
    .videoPromptSource {
      justify-self: start;
      border-radius: 7px;
      background: #f4eadb;
    }
    .videoPromptRunHead span {
      white-space: nowrap;
      color: #473f35;
      font-weight: 750;
    }
    .videoPromptMedia {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 10px;
      margin-bottom: 14px;
    }
    .videoPromptMedia img,
    .videoPromptVideo video {
      width: 100%;
      aspect-ratio: 16 / 10;
      object-fit: contain;
      display: block;
      border: 1px solid #e2d8ca;
      border-radius: 8px;
      background: #1f1b16;
    }
    .videoPromptVideo {
      display: grid;
      gap: 6px;
    }
    .videoPromptVideo a {
      color: #7b4f16;
      font-size: 12px;
      font-weight: 750;
      text-decoration: none;
    }
    .videoPromptCaseGrid,
    .videoPromptGrid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 12px;
    }
    .videoPromptCase {
      min-width: 0;
      border: 1px solid #e2d8ca;
      border-radius: 8px;
      padding: 12px;
      background: #fbf5eb;
    }
    .videoPromptCaseHead {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
    }
    .videoPromptCaseHead strong {
      display: block;
      font-size: 13px;
      line-height: 1.35;
    }
    .videoPromptCaseHead span {
      display: block;
      margin-top: 4px;
      color: #8a7f71;
      font-size: 11px;
      font-weight: 750;
    }
    .videoPromptCase .videoPromptMedia {
      grid-template-columns: repeat(auto-fit, minmax(104px, 1fr));
      gap: 6px;
      margin: 0 0 10px;
    }
    .videoPromptCase .videoPromptMedia img {
      aspect-ratio: 16 / 9;
      object-fit: cover;
    }
    .videoPromptMediaLinks {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: -2px 0 10px;
    }
    .videoPromptMediaLinks a {
      color: #7b4f16;
      font-size: 12px;
      font-weight: 800;
      text-decoration: none;
      border: 1px solid #d6cbbd;
      border-radius: 999px;
      padding: 4px 8px;
      background: #fffaf1;
    }
    .videoVariantTabs {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0 0 10px;
    }
    .videoVariantTab {
      min-height: 30px;
      border: 1px solid #d6cbbd;
      border-radius: 999px;
      background: #fffefa;
      color: #473f35;
      cursor: pointer;
      font-size: 12px;
      font-weight: 800;
      padding: 4px 9px;
      text-align: left;
    }
    .videoVariantTab.active {
      border-color: #1f1b16;
      background: #1f1b16;
      color: #fff8ee;
    }
    .videoVariantPanel[hidden] {
      display: none;
    }
    .videoVariantPanel {
      display: grid;
      gap: 10px;
    }
    .videoPromptCard {
      display: grid;
      gap: 10px;
      min-width: 0;
      border: 1px solid #e2d8ca;
      border-radius: 8px;
      padding: 12px;
      background: #fbf5eb;
    }
    .videoPromptCardTop {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .copyVideoPrompt {
      min-height: 32px;
      border: 1px solid #ccbda9;
      border-radius: 7px;
      background: #1c1a17;
      color: #fff8ee;
      cursor: pointer;
      font-weight: 750;
      white-space: nowrap;
    }
    .videoPromptText {
      max-height: 260px;
      margin: 0;
      padding: 10px;
      overflow: auto;
      border-radius: 7px;
      background: #1f1b16;
      color: #fff8ee;
      font: 12px/1.55 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      white-space: pre-wrap;
    }
    .videoPromptNegative summary {
      cursor: pointer;
      color: #6d6459;
      font-size: 12px;
      font-weight: 750;
    }
    .videoPromptNegative p {
      margin: 8px 0 0;
      color: #6d6459;
      font-size: 12px;
      line-height: 1.45;
    }
    .factorDialog {
      width: min(1100px, calc(100vw - 24px));
      height: min(820px, calc(100vh - 24px));
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: #171410;
      color: #f8f3ec;
    }
    .factorViewer {
      height: 100%;
      display: grid;
      grid-template-columns: minmax(0, 1.1fr) minmax(320px, 0.9fr);
    }
    .factorViewerMedia {
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      padding: 0;
      background: #0f0d0b;
    }
    .factorViewerImages {
      width: 100%;
      flex: 1 1 auto;
      min-height: 0;
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 100%;
      gap: 0;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
    }
    .factorViewerImages img {
      width: 100%;
      height: 100%;
      min-height: 0;
      object-fit: contain;
      border-radius: 0;
      background: #0f0d0b;
      display: block;
      scroll-snap-align: center;
    }
    .factorViewerVideos {
      display: grid;
      gap: 10px;
      padding: 10px;
      border-top: 1px solid rgba(255,255,255,0.12);
      background: #171410;
    }
    .factorViewerVideo {
      display: grid;
      gap: 8px;
    }
    .factorViewerVideo video {
      width: 100%;
      max-height: 220px;
      border-radius: 7px;
      background: #0f0d0b;
    }
    .factorViewerVideo a {
      color: #f8d17d;
      font-size: 12px;
      text-decoration: none;
    }
    .factorViewerMissing {
      min-height: 300px;
      display: grid;
      place-items: center;
      border: 1px dashed rgba(255,255,255,0.22);
      border-radius: 8px;
      color: #c9bda9;
    }
    .factorViewerMissing.archiveState-text-only {
      border-style: solid;
      color: #e5dbca;
      background: rgba(255,255,255,0.04);
    }
    .factorViewerMeta {
      min-height: 0;
      overflow: auto;
      padding: 16px;
      border-left: 1px solid rgba(255,255,255,0.12);
      background: #211d18;
    }
    .factorViewerMeta h3 {
      margin: 0 0 10px;
      font-size: 16px;
      word-break: break-word;
    }
    .factorViewerMeta p,
    .factorViewerMeta li {
      color: #e5dbca;
      font-size: 12px;
      line-height: 1.55;
    }
    .factorViewerMeta dl {
      display: grid;
      grid-template-columns: 80px minmax(0, 1fr);
      gap: 6px 10px;
      margin: 10px 0;
      font-size: 12px;
    }
    .factorViewerMeta dt {
      color: #c9bda9;
      font-weight: 800;
    }
    .factorViewerMeta dd {
      margin: 0;
      word-break: break-word;
    }
    .appChrome {
      background: rgba(6, 10, 15, 0.82);
      border-bottom: 1px solid var(--line);
      box-shadow: 0 12px 40px rgba(0, 0, 0, 0.24);
    }
    .topbar {
      background: transparent;
      border-bottom: 0;
      box-shadow: none;
    }
    h1 {
      color: var(--text);
      font-weight: 760;
    }
    .intro,
    header p,
    h2 span,
    .resultCount,
    .searchSummary,
    .factorSummary,
    .studioHero p,
    .studioPanelBlock p,
    #studioQueueStatus,
    .factorDetails summary,
    .videoPromptRunHead p,
    .videoPromptMeta,
    .videoPromptNegative summary,
    .videoPromptNegative p,
    .trashCard span,
    .viewerMeta .run,
    .viewerMeta .categories,
    .promptHeader span {
      color: var(--muted);
    }
    .topTabs {
      background: transparent;
      border-bottom: 0;
    }
    .tabButton,
    .utilityTabs .tabButton,
    .viewButton,
    .clearFilters,
    .bulkAction,
    .factorKindTab,
    .videoVariantTab,
    .openFactorFromPrompt,
    .videoPromptSource,
    .videoPromptMediaLinks a,
    .copyVideoPrompt,
    .studioPromptActions button,
    .restoreDeleted,
    .close,
    .save,
    .delete,
    .clearRating,
    .copyPrompt,
    .reserveSave {
      border-color: var(--line);
      background: rgba(16, 24, 32, 0.78);
      color: var(--text);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
    }
    .tabButton:hover,
    .viewButton:hover,
    .clearFilters:hover,
    .bulkAction:hover,
    .sceneFilter:hover,
    .factorKindTab:hover,
    .videoVariantTab:hover,
    .studioPromptActions button:hover,
    .openFactorFromPrompt:hover,
    .videoPromptSource:hover,
    .videoPromptMediaLinks a:hover,
    .copyVideoPrompt:hover {
      border-color: var(--line-strong);
      background: rgba(25, 30, 30, 0.94);
      color: var(--accent);
    }
    .bulkAction.danger {
      color: #ffc2ba;
      border-color: rgba(255, 141, 125, 0.34);
      background: rgba(255, 141, 125, 0.08);
    }
    .trashSelect {
      border-color: var(--line);
      background: rgba(16, 24, 32, 0.78);
    }
    .tabButton.active,
    .utilityTabs .tabButton.active,
    .viewButton.active,
    .sceneFilter.active,
    .factorKindTab.active,
    .videoVariantTab.active,
    .studioPromptActions .studioPrimary {
      border-color: var(--line-strong);
      background: linear-gradient(180deg, rgba(33, 47, 46, 0.92), rgba(13, 18, 18, 0.96));
      color: var(--accent);
      box-shadow: 0 0 0 1px rgba(101, 234, 215, 0.06), 0 12px 26px rgba(0, 0, 0, 0.22);
    }
    .galleryShell {
      gap: 18px;
    }
    .sidebar {
      scrollbar-color: rgba(101, 234, 215, 0.32) transparent;
    }
    .galleryControls,
    .reviewInspector,
    .factorSection,
    .trashSection,
    .studioHero,
    .studioPanelBlock,
    .videoPromptRun,
    .promptOnly {
      border-color: var(--line);
      background: var(--panel);
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.035);
    }
    .galleryControls {
      top: 112px;
      border-radius: 8px;
      padding: 12px;
    }
    .reviewInspector {
      border-color: var(--line);
      background: var(--panel);
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.035);
    }
    .inspectorEmpty {
      border-color: rgba(190, 205, 205, 0.18);
      background: rgba(5, 7, 7, 0.42);
      color: var(--muted);
    }
    .inspectorPreview {
      border-color: var(--line);
      background: #020407;
    }
    .inspectorKicker,
    .inspectorCategories {
      color: var(--muted);
    }
    .inspectorTitle {
      color: var(--text);
    }
    .inspectorMeta span {
      border-color: var(--line);
      background: rgba(101, 234, 215, 0.09);
      color: var(--accent);
    }
    .galleryControls input,
    .galleryControls select,
    .studioBuilder select,
    .studioBuilder input,
    .studioFreeform textarea,
    .studioPromptOutput,
    .reserveControls input[type="text"],
    textarea {
      border-color: var(--line);
      background: rgba(5, 9, 13, 0.72);
      color: var(--text);
      outline: none;
    }
    .galleryControls input:focus,
    .galleryControls select:focus,
    .studioBuilder select:focus,
    .studioBuilder input:focus,
    .studioFreeform textarea:focus,
    .studioPromptOutput:focus,
    .reserveControls input[type="text"]:focus,
    textarea:focus {
      border-color: var(--line-strong);
      box-shadow: 0 0 0 3px rgba(101, 234, 215, 0.09);
    }
    .galleryControls input::placeholder,
    .studioFreeform textarea::placeholder,
    .studioPromptOutput::placeholder,
    textarea::placeholder {
      color: var(--muted-2);
    }
    .sceneNav {
      gap: 9px;
    }
    .sceneFilter {
      border-color: var(--line);
      background: linear-gradient(180deg, rgba(18, 22, 22, 0.9), rgba(9, 11, 11, 0.94));
      color: var(--text);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.035);
    }
    .sceneFilter span,
    .sceneFilter.active span {
      color: var(--muted);
    }
    header {
      border-top-color: rgba(148, 178, 205, 0.12);
      padding-top: 14px;
      position: relative;
    }
    header::before {
      content: "";
      position: absolute;
      top: -4px;
      left: 0;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--accent);
      box-shadow: 0 0 18px rgba(101, 234, 215, 0.7);
    }
    section[data-run] {
      padding-top: 2px;
    }
    h2,
    .factorSection h2,
    .studioSection h2,
    .trashSection h2,
    .factorSubhead {
      color: var(--text);
    }
    .thumbGrid {
      grid-template-columns: repeat(auto-fill, minmax(136px, 1fr));
      gap: 10px;
    }
    .galleryPanel.view-large .thumbGrid {
      gap: 14px;
    }
    .thumb {
      border-color: rgba(148, 178, 205, 0.16);
      background: #0a0f15;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.24);
      transition: border-color 160ms ease, transform 160ms ease, box-shadow 160ms ease;
    }
    .thumb::after {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      border-radius: 7px;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.035);
    }
    .thumb:hover {
      border-color: var(--line-strong);
      transform: translateY(-1px);
      box-shadow: 0 16px 34px rgba(0, 0, 0, 0.32), 0 0 0 1px rgba(101, 234, 215, 0.08);
    }
    .thumb.selected {
      border-color: var(--line-strong);
      box-shadow: 0 0 0 1px rgba(101, 234, 215, 0.2), 0 16px 34px rgba(0, 0, 0, 0.34);
    }
    .thumb:hover img {
      transform: scale(1.025);
    }
    .thumbLabel {
      padding: 30px 8px 7px;
      background: linear-gradient(180deg, transparent, rgba(3, 6, 9, 0.86));
      color: var(--text);
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.7);
    }
    .galleryPanel.view-list .thumb {
      background: rgba(13, 20, 27, 0.88);
    }
    .galleryPanel.view-list .thumbLabel {
      color: var(--text);
    }
    .galleryPanel.view-list .sceneBadge {
      color: var(--accent);
      background: rgba(101, 234, 215, 0.12);
    }
    .ratingBadge,
    .commentBadge,
    .reserveBadge,
    .sceneBadge,
    .archiveStateBadge,
    .factorCardTop span {
      border: 1px solid rgba(255, 255, 255, 0.09);
      box-shadow: 0 8px 18px rgba(0, 0, 0, 0.28);
    }
    .ratingBadge {
      background: rgba(230, 191, 106, 0.92);
      color: #151008;
    }
    .commentBadge {
      background: rgba(233, 241, 246, 0.88);
      color: #121515;
    }
    .reserveBadge {
      color: #eef4ff;
      background: rgba(88, 120, 255, 0.82);
    }
    .sceneBadge {
      color: var(--accent);
      background: rgba(6, 10, 15, 0.72);
      opacity: 0;
      transform: translateY(3px);
      transition: opacity 160ms ease, transform 160ms ease;
    }
    .thumb:hover .sceneBadge,
    .galleryPanel.view-list .sceneBadge {
      opacity: 1;
      transform: none;
    }
    .factorCard,
    .factorRunCard,
    .videoPromptCase,
    .videoPromptCard,
    .trashCard,
    .studioBeautyBox,
    .studioActorPreview {
      border-color: var(--line);
      background: rgba(19, 24, 24, 0.84);
    }
    .factorCard:hover {
      border-color: var(--line-strong);
      background: rgba(24, 31, 31, 0.96);
    }
    .factorCard p,
    .factorRunCard p,
    .factorCard dd,
    .promptOnly ul,
    .promptOnly span,
    .studioActorPreview p,
    .videoPromptCaseHead span {
      color: var(--muted);
    }
    .factorCard dt,
    .muted,
    .studioBuilder label,
    .studioFreeform,
    .studioActorPreview span {
      color: var(--muted);
    }
    .factorCardTop span,
    .archiveStateBadge.archiveState-text-only {
      background: rgba(101, 234, 215, 0.11);
      color: var(--accent);
    }
    .archiveStateBadge {
      background: rgba(13, 20, 27, 0.9);
      color: var(--text);
    }
    .archiveStateBadge.archiveState-archived,
    .factorStatus-promoted .factorCardTop span {
      background: rgba(80, 220, 142, 0.14);
      color: #8ff0ba;
    }
    .archiveStateBadge.archiveState-missing,
    .factorStatus-cooldown .factorCardTop span,
    .factorStatus-used-with-mismatch .factorCardTop span {
      background: rgba(255, 141, 125, 0.14);
      color: #ffb0a5;
    }
    .factorStatus-new .factorCardTop span,
    .factorStatus-safety-filtered-new .factorCardTop span {
      background: rgba(138, 164, 255, 0.14);
      color: #b7c6ff;
    }
    .referenceImages img,
    .studioActorPreview img,
    .trashCard img,
    .videoPromptMedia img,
    .videoPromptVideo video {
      border-color: var(--line);
      background: #05080c;
    }
    .missingReference {
      border-color: rgba(148, 178, 205, 0.22);
      background: rgba(7, 12, 17, 0.72);
      color: var(--muted);
    }
    dialog,
    .factorDialog {
      border: 1px solid rgba(148, 178, 205, 0.18);
      background: #070b10;
      color: var(--text);
      box-shadow: 0 30px 90px rgba(0, 0, 0, 0.66);
    }
    dialog::backdrop {
      background: rgba(2, 5, 8, 0.78);
      backdrop-filter: blur(5px);
    }
    .viewerImage,
    .factorViewerMedia,
    .factorViewerImages img {
      background: #020407;
    }
    .viewerMeta,
    .factorViewerMeta {
      border-left-color: var(--line);
      background: linear-gradient(180deg, #121515, #0d0f0f);
    }
    .viewerMeta .scene,
    .copyPrompt.copied,
    .reserveSave.active {
      color: var(--accent);
    }
    .prompt {
      border-top-color: var(--line);
      color: #d7e2ea;
    }
    .feedbackBox {
      border-color: var(--line);
      background: rgba(255, 255, 255, 0.035);
    }
    .star {
      background: rgba(255, 255, 255, 0.06);
      color: var(--muted-2);
    }
    .star.active {
      color: var(--warning);
      background: rgba(230, 191, 106, 0.13);
    }
    .save {
      border-color: rgba(101, 234, 215, 0.48);
      background: rgba(101, 234, 215, 0.16);
      color: var(--accent);
    }
    .delete {
      color: #ffc2ba;
      border-color: rgba(255, 141, 125, 0.34);
      background: rgba(255, 141, 125, 0.08);
    }
    .videoPromptText {
      background: #05080c;
      color: #dbe7ee;
    }
    .searchSummary strong {
      color: var(--accent);
    }
    .openFactorFromPrompt,
    .videoPromptSource,
    .videoPromptMediaLinks a {
      color: var(--accent);
    }
  </style>
</head>
<body>
  <main>
    <div class="appChrome">
      <div class="topbar">
        <h1>Prompt Lab 图库</h1>
        <p class="intro">${imageCount} 张图片 · ${savedCount} 条已保存反馈${deletedCount ? ` · 回收站 ${deletedCount} 张` : ""}。点击缩略图查看、打分、备注或软删除。</p>
      </div>
      <nav class="topTabs" aria-label="Gallery sections">
        <button class="tabButton active" type="button" data-tab-target="galleryPanel">图片评分</button>
        <span class="utilityTabs">
          <button class="tabButton" type="button" data-tab-target="studioPanel">AI 摄影棚</button>
          <button class="tabButton" type="button" data-tab-target="inspirationPanel">扰动因子库</button>
          <button class="tabButton" type="button" data-tab-target="videoPromptPanel">视频 Prompt 池</button>
          <button class="tabButton" type="button" data-tab-target="trashPanel">回收站 ${deletedImages.length ? `(${deletedImages.length})` : ""}</button>
        </span>
      </nav>
    </div>
    <div class="tabPanel galleryPanel view-thumbs" id="galleryPanel">
      <div class="galleryShell">
        <aside class="sidebar">
          <nav class="sceneNav" aria-label="Scene filters">
            <button class="sceneFilter active" type="button" data-scene-filter="all">
              <strong>全部场景</strong>
              <span>${imageCount} 张可见图片</span>
            </button>
            ${sceneButtons}
          </nav>
        </aside>
        <div class="galleryWorkspace">
          <div class="galleryControls" aria-label="Gallery controls">
            <input id="gallerySearch" type="search" placeholder="搜索日期、文件名、Prompt、分类">
            <select id="reviewMode" aria-label="Review queue">
              <option value="pending">待处理队列</option>
              <option value="highlights">精选 4 星以上</option>
              <option value="all">全部图库</option>
            </select>
            <input id="dateFilter" type="text" placeholder="日期：2026-05-13">
            <select id="sortOrder" aria-label="Sort order">
              <option value="newest">时间：新到旧</option>
              <option value="oldest">时间：旧到新</option>
              <option value="rating">评分：高到低</option>
            </select>
            <select id="ratingFilter" aria-label="Rating filter">
              <option value="all">评分：全部</option>
              <option value="min5">只看 5 星</option>
              <option value="min4">只看 4 星以上</option>
              <option value="min3">只看 3 星以上</option>
              <option value="rated">只看已评分</option>
              <option value="unrated">只看未评分</option>
            </select>
            <span class="resultCount" id="resultCount">${imageCount} 张</span>
            <button class="clearFilters" type="button" id="clearFilters">清空</button>
            <button class="bulkAction" type="button" id="selectVisible">选择可见</button>
            <button class="bulkAction danger" type="button" id="bulkSoftDelete" disabled>软删除 <span id="bulkSelectedCount">0</span></button>
            <div class="viewButtons" aria-label="View mode">
              <button class="viewButton active" type="button" data-view="thumbs" title="缩略图">▦</button>
              <button class="viewButton" type="button" data-view="large" title="大图画廊">▣</button>
              <button class="viewButton" type="button" data-view="list" title="列表">☰</button>
            </div>
          </div>
          <p class="searchSummary" id="searchSummary"></p>
          <div id="gallerySections">
            ${sections}
          </div>
        </div>
        <aside class="reviewInspector" aria-label="Review inspector">
          <div class="inspectorEmpty" id="inspectorEmpty">选择一张图片开始评分。默认优先显示待处理图片；没有待处理时，会显示最近的 4 星以上候选。</div>
          <div class="inspectorBody" id="inspectorBody" hidden>
            <img class="inspectorPreview" id="inspectorImage" alt="" title="点击全屏查看">
            <div>
              <p class="inspectorKicker" id="inspectorRun"></p>
              <h3 class="inspectorTitle" id="inspectorTitle"></h3>
            </div>
            <div class="inspectorMeta">
              <span id="inspectorScene"></span>
              <span id="inspectorRatingState"></span>
            </div>
            <p class="categories" id="inspectorCategories"></p>
            <div class="feedbackBox">
              <div class="stars" id="stars" aria-label="评分"></div>
              <textarea id="comment" placeholder="备注：为什么值得保留 / 问题在哪里 / 可复用方向"></textarea>
              <div class="reserveControls">
                <label class="reserveCheck">
                  <input id="characterReserve" type="checkbox">
                  <span>角色储备</span>
                </label>
                <input id="characterReserveLabel" type="text" placeholder="角色名或外形备注">
                <button class="reserveSave" type="button" id="saveCharacterReserve">一键收录</button>
              </div>
              <div class="topActions">
                <button class="clearRating" type="button" id="clearRating">清空评分</button>
                <button class="save" type="button" id="saveFeedback">保存反馈</button>
              </div>
              <p class="status" id="saveStatus"></p>
            </div>
            <div class="inspectorActions">
              <button class="close" type="button" id="openViewer">全屏查看</button>
              <button class="delete" type="button" id="deleteImage">软删除</button>
            </div>
            <div class="promptHeader">
              <span>Prompt</span>
              <button class="copyPrompt" type="button" id="copyPrompt" title="复制 Prompt" aria-label="复制 Prompt">⧉</button>
            </div>
            <p class="prompt inspectorPrompt" id="viewerPrompt"></p>
          </div>
        </aside>
      </div>
    </div>
    <div class="tabPanel" id="studioPanel" hidden>
      ${studioPanel}
    </div>
    <div class="tabPanel" id="inspirationPanel" hidden>
      <section class="factorSection">
        <h2>扰动因子库 · ${inspirationItems.length} 条</h2>
        <p class="factorSummary">${escapeHtml(factorSummary || "暂时没有扰动记录。")}</p>
        <div class="factorKindTabs" aria-label="扰动因子分类">
          <button class="factorKindTab active" type="button" data-factor-kind-tab="all">全部 · ${inspirationItems.length}</button>
          <button class="factorKindTab" type="button" data-factor-kind-tab="image">图片 · ${imageInspirationItems.length}</button>
          <button class="factorKindTab" type="button" data-factor-kind-tab="video">视频 · ${videoInspirationItems.length}</button>
        </div>
        <div class="factorKindPanel" data-factor-kind-panel="all">
          <h3 class="factorSubhead">全部扰动因子</h3>
          <div class="factorGrid">${renderInspirationCards(inspirationItems) || `<p class="factorSummary">暂无扰动因子。</p>`}</div>
        </div>
        <div class="factorKindPanel" data-factor-kind-panel="image" hidden>
          <h3 class="factorSubhead">图片扰动因子</h3>
          <div class="factorGrid">${imageInspirationCards || `<p class="factorSummary">暂无图片扰动因子。</p>`}</div>
        </div>
        <div class="factorKindPanel" data-factor-kind-panel="video" hidden>
          <h3 class="factorSubhead">视频扰动因子</h3>
          <p class="factorSummary">这里放你上传的视频、关键帧截图和动作/镜头机制。真正生成用的 Seedance 提示词放在“视频 Prompt 池”。</p>
          <div class="factorGrid">${videoInspirationCards || `<p class="factorSummary">暂无视频扰动因子。</p>`}</div>
        </div>
        ${factorRunCards ? `<h3 class="factorSubhead">方向因子运行记录</h3><div class="factorRunGrid">${factorRunCards}</div>` : ""}
      </section>
    </div>
    <div class="tabPanel videoPromptPanel" id="videoPromptPanel" hidden>
      ${videoPromptCards || `<section class="factorSection"><h2>视频 Prompt</h2><p class="factorSummary">目前还没有视频类 prompt 实验。</p></section>`}
    </div>
    <div class="tabPanel" id="trashPanel" hidden>
      <section class="trashSection">
        <h2>回收站 · ${deletedImages.length} 张已软删除图片</h2>
        ${deletedImages.length ? `
          <div class="trashActions">
            <button class="bulkAction" type="button" id="selectAllTrash">选择全部</button>
            <button class="bulkAction danger" type="button" id="permanentDeleteSelected" disabled>彻底删除 <span id="trashSelectedCount">0</span></button>
          </div>
          <div class="trashGrid">${deletedImages.join("\n")}</div>` : `<p class="factorSummary">目前没有 soft delete 的图片。</p>`}
      </section>
    </div>
  </main>
  <dialog id="viewerDialog">
    <div class="viewer" id="viewer">
      <div class="viewerImage" id="viewerImageArea">
        <button class="navButton prevButton" type="button" id="prevImage" aria-label="上一张">‹</button>
        <img id="viewerImage" alt="" title="点击全屏">
        <button class="navButton nextButton" type="button" id="nextImage" aria-label="下一张">›</button>
      </div>
      <aside class="viewerMeta">
        <div class="topActions">
          <button class="close" type="button" id="closeViewer">关闭</button>
        </div>
        <h3 id="viewerTitle"></h3>
        <p class="run" id="viewerRun"></p>
        <p class="scene" id="viewerScene"></p>
        <p class="categories" id="viewerCategories"></p>
      </aside>
    </div>
  </dialog>
  <dialog class="factorDialog" id="factorDialog">
    <div class="factorViewer">
      <div class="factorViewerMedia">
        <div class="factorViewerImages" id="factorViewerImages"></div>
        <div class="factorViewerVideos" id="factorViewerVideos"></div>
      </div>
      <aside class="factorViewerMeta">
        <div class="topActions">
          <button class="close" type="button" id="closeFactorViewer">关闭</button>
        </div>
        <h3 id="factorTitle"></h3>
        <dl>
          <dt>类型</dt><dd id="factorKind"></dd>
          <dt>状态</dt><dd id="factorStatus"></dd>
          <dt>参考归档</dt><dd id="factorArchiveState"></dd>
          <dt>场景</dt><dd id="factorScene"></dd>
          <dt>权重</dt><dd id="factorWeight"></dd>
          <dt>使用记录</dt><dd id="factorUsed"></dd>
          <dt>标签</dt><dd id="factorCategories"></dd>
        </dl>
        <p id="factorContent"></p>
        <h4>提取机制</h4>
        <ul id="factorMechanics"></ul>
        <h4>避坑</h4>
        <ul id="factorAvoid"></ul>
      </aside>
    </div>
  </dialog>
  <script>
    const dialog = document.getElementById("viewerDialog");
    const factorDialog = document.getElementById("factorDialog");
    const image = document.getElementById("viewerImage");
    const imageArea = document.getElementById("viewerImageArea");
    const title = document.getElementById("viewerTitle");
    const run = document.getElementById("viewerRun");
    const viewerScene = document.getElementById("viewerScene");
    const viewerCategories = document.getElementById("viewerCategories");
    const promptText = document.getElementById("viewerPrompt");
    const close = document.getElementById("closeViewer");
    const prev = document.getElementById("prevImage");
    const next = document.getElementById("nextImage");
    const inspectorEmpty = document.getElementById("inspectorEmpty");
    const inspectorBody = document.getElementById("inspectorBody");
    const inspectorImage = document.getElementById("inspectorImage");
    const inspectorTitle = document.getElementById("inspectorTitle");
    const inspectorRun = document.getElementById("inspectorRun");
    const inspectorScene = document.getElementById("inspectorScene");
    const inspectorRatingState = document.getElementById("inspectorRatingState");
    const inspectorCategories = document.getElementById("inspectorCategories");
    const openViewer = document.getElementById("openViewer");
    const stars = document.getElementById("stars");
    const comment = document.getElementById("comment");
    const characterReserve = document.getElementById("characterReserve");
    const characterReserveLabelInput = document.getElementById("characterReserveLabel");
    const saveCharacterReserve = document.getElementById("saveCharacterReserve");
    const save = document.getElementById("saveFeedback");
    const clearRating = document.getElementById("clearRating");
    const deleteImage = document.getElementById("deleteImage");
    const copyPrompt = document.getElementById("copyPrompt");
    const saveStatus = document.getElementById("saveStatus");
    const galleryPanel = document.getElementById("galleryPanel");
    const gallerySearch = document.getElementById("gallerySearch");
    const reviewMode = document.getElementById("reviewMode");
    const dateFilter = document.getElementById("dateFilter");
    const sortOrder = document.getElementById("sortOrder");
    const ratingFilter = document.getElementById("ratingFilter");
    const resultCount = document.getElementById("resultCount");
    const searchSummary = document.getElementById("searchSummary");
    const clearFilters = document.getElementById("clearFilters");
    const selectVisible = document.getElementById("selectVisible");
    const bulkSoftDelete = document.getElementById("bulkSoftDelete");
    const bulkSelectedCount = document.getElementById("bulkSelectedCount");
    const selectAllTrash = document.getElementById("selectAllTrash");
    const permanentDeleteSelected = document.getElementById("permanentDeleteSelected");
    const trashSelectedCount = document.getElementById("trashSelectedCount");
    const gallerySections = document.getElementById("gallerySections");
    const factorViewerImages = document.getElementById("factorViewerImages");
    const factorViewerVideos = document.getElementById("factorViewerVideos");
    const factorTitle = document.getElementById("factorTitle");
    const factorKind = document.getElementById("factorKind");
    const factorStatus = document.getElementById("factorStatus");
    const factorArchiveState = document.getElementById("factorArchiveState");
    const factorScene = document.getElementById("factorScene");
    const factorWeight = document.getElementById("factorWeight");
    const factorUsed = document.getElementById("factorUsed");
    const factorCategories = document.getElementById("factorCategories");
    const factorContent = document.getElementById("factorContent");
    const factorMechanics = document.getElementById("factorMechanics");
    const factorAvoid = document.getElementById("factorAvoid");
    const closeFactorViewer = document.getElementById("closeFactorViewer");
    const studioActor = document.getElementById("studioActor");
    const studioScene = document.getElementById("studioScene");
    const studioWardrobe = document.getElementById("studioWardrobe");
    const studioArchetype = document.getElementById("studioArchetype");
    const studioCamera = document.getElementById("studioCamera");
    const studioSetSize = document.getElementById("studioSetSize");
    const studioNotes = document.getElementById("studioNotes");
    const studioPromptOutput = document.getElementById("studioPromptOutput");
    const studioCopyPrompt = document.getElementById("studioCopyPrompt");
    const studioQueuePrompt = document.getElementById("studioQueuePrompt");
    const studioQueueStatus = document.getElementById("studioQueueStatus");
    const studioActorPreview = document.getElementById("studioActorPreview");
    const studioActorData = ${JSON.stringify(studioActorRefs.map((actor) => ({
      id: actor.id,
      label: actor.label,
      path: actor.path,
      use: actor.use,
    })))};

    let buttons = Array.from(document.querySelectorAll(".thumb"));
    let activeScene = "all";
    let activeSearch = "";
    let activeDate = "";
    let activeRatingFilter = "all";
    let activeReviewMode = buttons.some((button) => Number(button.dataset.rating || 0) === 0) ? "pending" : "highlights";
    let currentIndex = -1;
    let currentRating = 0;

    function activateTab(targetId) {
      document.querySelectorAll(".tabButton").forEach((button) => {
        button.classList.toggle("active", button.dataset.tabTarget === targetId);
      });
      document.querySelectorAll(".tabPanel").forEach((panel) => {
        panel.hidden = panel.id !== targetId;
      });
    }

    function selectedBeautySettings() {
      return Array.from(document.querySelectorAll(".studioCheck input:checked"))
        .map((input) => input.value)
        .filter(Boolean);
    }

    function studioActorLabel() {
      const option = studioActor?.selectedOptions?.[0];
      return option ? option.textContent.trim() : "";
    }

    function updateStudioActorPreview() {
      if (!studioActorPreview) return;
      const actor = studioActorData.find((item) => item.id === studioActor?.value);
      if (!actor) {
        studioActorPreview.hidden = true;
        studioActorPreview.innerHTML = "";
        return;
      }
      studioActorPreview.hidden = false;
      studioActorPreview.innerHTML = [
        actor.path ? '<img src="' + escapeInline(actor.path) + '" alt="' + escapeInline(actor.label) + '">' : '<div class="missingReference">缺少人物图</div>',
        '<div><strong>' + escapeInline(actor.label) + '</strong><span>' + escapeInline(actor.id) + '</span><p>' + escapeInline(actor.use || "") + '</p></div>'
      ].join("");
    }

    function composeStudioPrompt() {
      const actorId = studioActor?.value || "";
      const actorLabel = studioActorLabel();
      const scene = studioScene?.value || "";
      const wardrobe = studioWardrobe?.value || "";
      const archetype = studioArchetype?.value || "";
      const camera = studioCamera?.value || "";
      const count = studioSetSize?.value || "4";
      const beauty = selectedBeautySettings();
      const notes = studioNotes?.value.trim() || "";
      const beautyText = beauty.length ? beauty.join("、") : "自然修图";
      const extra = notes ? "\\n补充要求：" + notes : "";

      return [
        "AI 摄影棚套图生成。",
        "人物参考：" + actorLabel + "（" + actorId + "）。优先保持同一位原创成年东亚虚拟演员的脸型、发型、气质和身材比例；不要生成真实名人或真人身份复制。",
        "拍摄场景：" + scene + "。",
        "服装风格：" + wardrobe + "，根据场景自然搭配，整体时髦、有记忆点，但不要变成棚拍模板。",
        "摄影语言：" + archetype + "；器材/胶片质感：" + camera + "。把这些理解为中性摄影质感参考，不要在画面里出现真实品牌 logo、摄影师姓名或水印。",
        "美颜与妆发：" + beautyText + "。保持真实皮肤纹理、自然五官、清晰眼神，避免塑料皮肤、过度磨皮、欧美脸漂移和幼态感。",
        "套图要求：生成 " + count + " 张同一人物、同一拍摄主题下的候选照片；每张改变构图、距离、动作或局部场景细节，形成一组可挑选的写真/街拍套图。",
        "审美约束：成年亚洲女性，高挑修长、健康自然曲线、比例真实；画面真实、有故事感、有摄影质感。避免低俗、透明服装、过度暴露、肢体错误、手指畸形、文字水印、真实品牌标识。",
        "输出偏好：像可继续沿袭风格的系列照片，不是单张海报；如果某张风格成功，后续可以用同一人物和摄影语言继续扩展。",
        extra
      ].filter(Boolean).join("\\n");
    }

    function refreshStudioPrompt() {
      if (!studioPromptOutput) return "";
      updateStudioActorPreview();
      const prompt = composeStudioPrompt();
      studioPromptOutput.value = prompt;
      return prompt;
    }

    function visibleButtons() {
      return Array.from(document.querySelectorAll(".thumb")).filter((button) => !button.hidden && button.isConnected);
    }

    function currentButton() {
      return buttons[currentIndex];
    }

    function renderStars() {
      stars.innerHTML = "";
      for (let i = 1; i <= 5; i += 1) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "star" + (i <= currentRating ? " active" : "");
        button.textContent = "★";
        button.title = i + " star";
        button.addEventListener("click", () => {
          currentRating = i;
          renderStars();
        });
        stars.appendChild(button);
      }
    }

    function updateInspector(button) {
      const hasSelection = Boolean(button);
      if (inspectorEmpty) inspectorEmpty.hidden = hasSelection;
      if (inspectorBody) inspectorBody.hidden = !hasSelection;
      if (!button) return;
      if (inspectorImage) {
        inspectorImage.src = button.dataset.src;
        inspectorImage.alt = button.dataset.label;
      }
      if (inspectorTitle) inspectorTitle.textContent = button.dataset.label;
      if (inspectorRun) inspectorRun.textContent = button.dataset.run + " · " + button.dataset.id;
      if (inspectorScene) inspectorScene.textContent = button.dataset.sceneLabel || button.dataset.scene || "未分类";
      if (inspectorRatingState) {
        const rating = Number(button.dataset.rating || 0);
        inspectorRatingState.textContent = rating > 0 ? rating + " 星" : "待评分";
      }
      if (inspectorCategories) {
        inspectorCategories.textContent = button.dataset.categories ? "标签：" + button.dataset.categories : "";
      }
      promptText.textContent = button.dataset.prompt;
    }

    function syncViewer(button) {
      if (!button) return;
      image.src = button.dataset.src;
      image.alt = button.dataset.label;
      title.textContent = button.dataset.label;
      run.textContent = button.dataset.run;
      viewerScene.textContent = "场景：" + (button.dataset.sceneLabel || button.dataset.scene || "未分类");
      viewerCategories.textContent = button.dataset.categories ? "标签：" + button.dataset.categories : "";
    }

    function openAt(index, options = {}) {
      if (index < 0 || index >= buttons.length) return;
      currentIndex = index;
      const button = currentButton();
      if (!button || button.hidden) return;
      currentRating = Number(button.dataset.rating || 0);
      comment.value = button.dataset.comment || "";
      saveStatus.textContent = "";
      document.querySelectorAll(".thumb.selected").forEach((item) => item.classList.remove("selected"));
      button.classList.add("selected");
      updateInspector(button);
      syncViewer(button);
      renderStars();
      updateReserveControls();
      if (options.openViewer && !dialog.open) dialog.showModal();
    }

    function openButton(button) {
      const index = buttons.indexOf(button);
      if (index === -1) return;
      openAt(index);
    }

    function openCurrentViewer() {
      const button = currentButton();
      if (!button) return;
      syncViewer(button);
      if (!dialog.open) dialog.showModal();
    }

    function searchableText(button) {
      return [
        button.dataset.id,
        button.dataset.run,
        button.dataset.label,
        button.dataset.scene,
        button.dataset.sceneLabel,
        button.dataset.categories,
        button.dataset.searchExtra,
        button.dataset.comment,
        button.dataset.characterLabel,
        button.dataset.prompt
      ].join(" ").toLowerCase();
    }

    function tagSearchText(button) {
      return [
        button.dataset.id,
        button.dataset.run,
        button.dataset.label,
        button.dataset.scene,
        button.dataset.sceneLabel,
        button.dataset.categories,
        button.dataset.searchExtra,
        button.dataset.comment,
        button.dataset.characterLabel
      ].join(" ").toLowerCase();
    }

    function matchesQuery(button, query) {
      if (!query) return true;
      const normalizedQuery = normalizedId(query);
      if (/[\u4e00-\u9fff]/.test(query)) {
        return tagSearchText(button).includes(query.toLowerCase()) ||
          (normalizedQuery && (
            normalizedId(button.dataset.id).includes(normalizedQuery) ||
            normalizedId(button.dataset.run).includes(normalizedQuery)
          ));
      }
      return searchableText(button).includes(query.toLowerCase()) ||
        (normalizedQuery && (
          normalizedId(button.dataset.id).includes(normalizedQuery) ||
          normalizedId(button.dataset.run).includes(normalizedQuery)
        ));
    }

    function normalizedId(value) {
      return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    }

    function openFromHash() {
      const raw = decodeURIComponent(location.hash || "").replace(/^#/, "").trim();
      if (!raw) return;
      const wanted = normalizedId(raw);
      const button = buttons.find((item) => (
        item.dataset.id === raw ||
        normalizedId(item.dataset.id) === wanted
      ));
      if (button) openButton(button);
    }

    function move(delta) {
      const list = visibleButtons();
      if (!dialog.open || list.length === 0) return;
      const current = list.indexOf(currentButton());
      const nextIndex = (current + delta + list.length) % list.length;
      openAt(buttons.indexOf(list[nextIndex]));
    }

    function sectionDate(section) {
      return String(section.dataset.run || "").slice(0, 10);
    }

    function escapeInline(value) {
      return String(value || "").replace(/[&<>"']/g, (char) => {
        if (char === "&") return "&amp;";
        if (char === "<") return "&lt;";
        if (char === ">") return "&gt;";
        if (char === '"') return "&quot;";
        return "&#39;";
      });
    }

    function matchesRating(button) {
      const rating = Number(button.dataset.rating || 0);
      if (activeRatingFilter === "min5") return rating >= 5;
      if (activeRatingFilter === "min4") return rating >= 4;
      if (activeRatingFilter === "min3") return rating >= 3;
      if (activeRatingFilter === "rated") return rating > 0;
      if (activeRatingFilter === "unrated") return rating === 0;
      return true;
    }

    function matchesReviewMode(button) {
      const rating = Number(button.dataset.rating || 0);
      if (activeReviewMode === "pending") return rating === 0;
      if (activeReviewMode === "highlights") return rating >= 4;
      return true;
    }

    function ratingFilterLabel(value) {
      if (value === "min5") return "5 星";
      if (value === "min4") return "4 星以上";
      if (value === "min3") return "3 星以上";
      if (value === "rated") return "已评分";
      if (value === "unrated") return "未评分";
      return "";
    }

    function reviewModeLabel(value) {
      if (value === "pending") return "待处理";
      if (value === "highlights") return "4 星以上";
      return "";
    }

    function applyFilters() {
      let visibleCount = 0;
      document.querySelectorAll(".sceneFilter").forEach((button) => {
        button.classList.toggle("active", button.dataset.sceneFilter === activeScene);
      });
      document.querySelectorAll("section[data-run]").forEach((section) => {
        let shown = 0;
        const rawDate = sectionDate(section);
        const dateMatches = !activeDate ||
          rawDate.includes(activeDate) ||
          normalizedId(rawDate).includes(normalizedId(activeDate));
        section.querySelectorAll(".thumb").forEach((button) => {
          const sceneMatches = activeScene === "all" || button.dataset.scene === activeScene;
          const matches = dateMatches && sceneMatches && matchesReviewMode(button) && matchesRating(button) && matchesQuery(button, activeSearch);
          button.hidden = !matches;
          if (matches) shown += 1;
        });
        section.hidden = shown === 0;
        visibleCount += shown;
      });
      if (resultCount) resultCount.textContent = visibleCount + " 张";
      if (searchSummary) {
        const parts = [];
        if (activeSearch) parts.push("搜索 “<strong>" + escapeInline(activeSearch) + "</strong>”");
        if (activeDate) parts.push("日期 “<strong>" + escapeInline(activeDate) + "</strong>”");
        if (activeScene !== "all") {
          const activeSceneButton = document.querySelector('.sceneFilter[data-scene-filter="' + activeScene + '"] strong');
          parts.push("场景 “<strong>" + escapeInline(activeSceneButton?.textContent || activeScene) + "</strong>”");
        }
        if (activeRatingFilter !== "all") {
          parts.push("评分 “<strong>" + escapeInline(ratingFilterLabel(activeRatingFilter)) + "</strong>”");
        }
        if (activeReviewMode !== "all") {
          parts.unshift("队列 “<strong>" + escapeInline(reviewModeLabel(activeReviewMode)) + "</strong>”");
        }
        searchSummary.innerHTML = parts.length
          ? parts.join(" · ") + "：<strong>" + visibleCount + "</strong> 张"
          : "";
      }
      const list = visibleButtons();
      if (list.length === 0) {
        if (dialog.open) dialog.close();
        currentIndex = -1;
        updateInspector(null);
      } else if (!list.includes(currentButton())) {
        currentIndex = buttons.indexOf(list[0]);
        openAt(currentIndex);
      }
      updateBulkState();
    }

    function applySceneFilter(scene) {
      activeScene = scene;
      applyFilters();
    }

    function applySort() {
      if (!gallerySections) return;
      const sections = Array.from(gallerySections.querySelectorAll("section[data-run]"));
      const order = sortOrder?.value || "newest";
      sections.sort((a, b) => {
        if (order === "oldest") return a.dataset.run.localeCompare(b.dataset.run);
        if (order === "rating") {
          const bestRating = (section) => Math.max(
            0,
            ...Array.from(section.querySelectorAll(".thumb")).map((button) => Number(button.dataset.rating || 0))
          );
          return bestRating(b) - bestRating(a) || b.dataset.run.localeCompare(a.dataset.run);
        }
        return b.dataset.run.localeCompare(a.dataset.run);
      });
      sections.forEach((section) => gallerySections.appendChild(section));
    }

    function setViewMode(view) {
      if (!galleryPanel) return;
      galleryPanel.classList.remove("view-thumbs", "view-large", "view-list");
      galleryPanel.classList.add("view-" + view);
      document.querySelectorAll(".viewButton").forEach((button) => {
        button.classList.toggle("active", button.dataset.view === view);
      });
    }

    function listItems(value) {
      return String(value || "")
        .split("\\n")
        .map((item) => item.trim())
        .filter(Boolean);
    }

    function renderList(target, items) {
      if (!target) return;
      target.innerHTML = "";
      if (!items.length) {
        const li = document.createElement("li");
        li.textContent = "暂无记录。";
        target.appendChild(li);
        return;
      }
      for (const item of items) {
        const li = document.createElement("li");
        li.textContent = item;
        target.appendChild(li);
      }
    }

    function openFactorCard(card) {
      if (!factorDialog) return;
      const images = String(card.dataset.factorImages || "").split("|").filter(Boolean);
      const videos = String(card.dataset.factorVideos || "").split("|").filter(Boolean);
      factorViewerImages.innerHTML = "";
      factorViewerVideos.innerHTML = "";
      if (images.length) {
        for (const src of images) {
          const img = document.createElement("img");
          img.src = src;
          img.alt = card.dataset.factorId + " 参考图";
          factorViewerImages.appendChild(img);
        }
      } else {
        const missing = document.createElement("div");
        missing.className = "factorViewerMissing archiveState-" + (card.dataset.factorArchiveState || "missing");
        missing.textContent = card.dataset.factorArchiveLabel || "缺少参考图";
        factorViewerImages.appendChild(missing);
      }
      if (videos.length) {
        for (const [index, src] of videos.entries()) {
          const wrapper = document.createElement("div");
          wrapper.className = "factorViewerVideo";
          const video = document.createElement("video");
          video.src = src;
          video.controls = true;
          video.preload = "metadata";
          const link = document.createElement("a");
          link.href = src;
          link.target = "_blank";
          link.rel = "noopener";
          link.textContent = "打开原视频 " + (index + 1);
          wrapper.append(video, link);
          factorViewerVideos.appendChild(wrapper);
        }
      }
      factorTitle.textContent = card.dataset.factorId || "";
      factorKind.textContent = card.dataset.factorKind || "";
      factorStatus.textContent = card.dataset.factorStatus || "";
      factorArchiveState.textContent = card.dataset.factorArchiveLabel || "";
      factorScene.textContent = card.dataset.factorScene || "";
      factorWeight.textContent = card.dataset.factorWeight || "";
      factorUsed.textContent = card.dataset.factorUsed || "";
      factorCategories.textContent = card.dataset.factorCategories || "";
      factorContent.textContent = card.dataset.factorContent || "";
      renderList(factorMechanics, listItems(card.dataset.factorMechanics));
      renderList(factorAvoid, listItems(card.dataset.factorAvoid));
      factorDialog.showModal();
    }

    function isReservedButton(button) {
      return button?.dataset.characterReserve === "true";
    }

    function updateReserveControls() {
      const button = currentButton();
      if (!button) return;
      const reserved = isReservedButton(button);
      if (characterReserve) characterReserve.checked = reserved;
      if (characterReserveLabelInput) {
        characterReserveLabelInput.value = button.dataset.characterLabel || button.dataset.label || "";
      }
      if (saveCharacterReserve) {
        saveCharacterReserve.classList.toggle("active", reserved);
        saveCharacterReserve.textContent = reserved ? "保存储备" : "一键收录";
      }
    }

    async function saveReserveState(targetState = Boolean(characterReserve?.checked)) {
      const button = currentButton();
      if (!button) return;
      if (characterReserve) characterReserve.checked = targetState;
      if (characterReserveLabelInput && !characterReserveLabelInput.value.trim()) {
        characterReserveLabelInput.value = button.dataset.characterLabel || button.dataset.label || "";
      }
      const reserveLabel = (characterReserveLabelInput?.value || button.dataset.label || "").trim();
      saveStatus.textContent = targetState ? "收录中..." : "移出角色储备中...";
      if (saveCharacterReserve) saveCharacterReserve.disabled = true;
      if (characterReserve) characterReserve.disabled = true;
      try {
        const ok = await persist({
          character_reserve: targetState,
          character_label: reserveLabel,
        });
        markButtonSaved(button, currentRating, comment.value, targetState, reserveLabel);
        updateReserveControls();
        saveStatus.textContent = targetState
          ? (ok ? "已收录为角色储备，刷新后会保留。" : "已在当前浏览器收录。用本地服务打开 Gallery 后才能写回项目。")
          : (ok ? "已移出角色储备，刷新后会保留。" : "已在当前浏览器移出。用本地服务打开 Gallery 后才能写回项目。");
      } catch {
        saveStatus.textContent = "操作失败。请用本地服务打开 Gallery 后重试。";
        if (characterReserve) characterReserve.checked = isReservedButton(button);
      } finally {
        if (saveCharacterReserve) saveCharacterReserve.disabled = false;
        if (characterReserve) characterReserve.disabled = false;
      }
    }

    function markButtonSaved(button, rating, savedComment, reserved = false, reserveLabel = "") {
      if (!button) return;
      button.dataset.rating = String(rating || 0);
      button.dataset.comment = savedComment || "";
      button.dataset.characterReserve = reserved ? "true" : "false";
      button.dataset.characterLabel = reserveLabel || button.dataset.label || "";
      button.querySelector(".ratingBadge")?.remove();
      button.querySelector(".commentBadge")?.remove();
      button.querySelector(".reserveBadge")?.remove();
      if (rating > 0) {
        const badge = document.createElement("span");
        badge.className = "ratingBadge";
        badge.textContent = "★".repeat(rating);
        button.appendChild(badge);
      }
      if ((savedComment || "").trim()) {
        const badge = document.createElement("span");
        badge.className = "commentBadge";
        badge.textContent = "备注";
        button.appendChild(badge);
      }
      if (reserved) {
        const badge = document.createElement("span");
        badge.className = "reserveBadge";
        badge.textContent = "角色";
        button.appendChild(badge);
      }
    }

    function removeButton(button) {
      if (!button) return;
      buttons = buttons.filter((item) => item !== button);
      button.remove();
      applySceneFilter(activeScene);
    }

    function applyFeedbackItem(item) {
      if (!item?.id) return;
      const button = buttons.find((candidate) => candidate.dataset.id === item.id);
      if (!button) return;
      if (item.deleted) {
        removeButton(button);
        return;
      }
      const hasReserveField = Object.prototype.hasOwnProperty.call(item, "character_reserve") ||
        Object.prototype.hasOwnProperty.call(item, "characterReserve");
      const reserved = hasReserveField
        ? (item.character_reserve === true || item.characterReserve === true)
        : isReservedButton(button);
      const reserveLabel = item.character_label || item.characterLabel || item.label || "";
      markButtonSaved(button, Number(item.rating || 0), item.comment || "", reserved, reserveLabel);
      if (button === currentButton()) {
        currentRating = Number(button.dataset.rating || 0);
        comment.value = button.dataset.comment || "";
        updateReserveControls();
        renderStars();
      }
    }

    function feedbackValues(source) {
      return Object.values(source?.items || source || {});
    }

    function readLocalFeedback() {
      try {
        return JSON.parse(localStorage.getItem("prompt-lab-gallery-feedback") || "{}");
      } catch {
        return {};
      }
    }

    async function hydrateSavedFeedback() {
      feedbackValues(readLocalFeedback()).forEach(applyFeedbackItem);
      try {
        const response = await fetch("/api/gallery-feedback", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        feedbackValues(data).forEach(applyFeedbackItem);
      } catch {
        // file:// mode keeps using localStorage only.
      }
    }

    async function persist(extra = {}) {
      const button = currentButton();
      if (!button) return false;
      const payload = payloadForButton(button, {
        rating: currentRating,
        comment: comment.value,
        character_reserve: Boolean(characterReserve?.checked),
        character_label: (characterReserveLabelInput?.value || button.dataset.label || "").trim(),
        ...extra
      });

      try {
        const response = await fetch("/api/gallery-feedback", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (!response.ok) throw new Error("save failed");
        return true;
      } catch {
        const key = "prompt-lab-gallery-feedback";
        try {
          const stored = readLocalFeedback();
          stored[payload.id] = { ...stored[payload.id], ...payload, updated_at: new Date().toISOString() };
          localStorage.setItem(key, JSON.stringify(stored));
          saveStatus.textContent = "已保存到当前浏览器。用本地服务打开 Gallery 后才能写回项目。";
          return false;
        } catch {
          saveStatus.textContent = "保存失败。请用本地服务打开 Gallery 后重试。";
          throw new Error("local save failed");
        }
      }
    }

    function payloadForButton(button, extra = {}) {
      return {
        id: button.dataset.id,
        run_id: button.dataset.run,
        label: button.dataset.label,
        image_path: button.dataset.src,
        prompt: button.dataset.prompt,
        scene: button.dataset.scene,
        categories: button.dataset.categories,
        rating: Number(button.dataset.rating || 0),
        comment: button.dataset.comment || "",
        character_reserve: button.dataset.characterReserve === "true",
        character_label: button.dataset.characterLabel || button.dataset.label || "",
        ...extra
      };
    }

    function selectedBulkButtons() {
      return buttons.filter((button) => button.querySelector(".bulkSelectInput")?.checked && !button.hidden && button.isConnected);
    }

    function updateBulkState() {
      const selected = selectedBulkButtons();
      selected.forEach((button) => button.classList.add("batchSelected"));
      buttons.forEach((button) => {
        if (!selected.includes(button)) button.classList.remove("batchSelected");
      });
      if (bulkSelectedCount?.isConnected) {
        bulkSelectedCount.textContent = String(selected.length);
      } else if (bulkSoftDelete) {
        bulkSoftDelete.textContent = "软删除 " + selected.length;
      }
      if (bulkSoftDelete) bulkSoftDelete.disabled = selected.length === 0;
      if (selectVisible) {
        const visible = visibleButtons();
        const allVisibleSelected = visible.length > 0 && visible.every((button) => button.querySelector(".bulkSelectInput")?.checked);
        selectVisible.textContent = allVisibleSelected ? "取消可见选择" : "选择可见";
      }
    }

    function updateTrashBulkState() {
      const selected = Array.from(document.querySelectorAll(".trashSelectInput:checked"));
      document.querySelectorAll("[data-trash-card]").forEach((card) => {
        const checked = card.querySelector(".trashSelectInput")?.checked;
        card.classList.toggle("trashSelected", Boolean(checked));
      });
      if (trashSelectedCount) trashSelectedCount.textContent = String(selected.length);
      if (permanentDeleteSelected) permanentDeleteSelected.disabled = selected.length === 0;
      if (selectAllTrash) {
        const all = Array.from(document.querySelectorAll(".trashSelectInput"));
        const allSelected = all.length > 0 && all.every((input) => input.checked);
        selectAllTrash.textContent = allSelected ? "取消全部" : "选择全部";
      }
    }

    async function bulkDeleteSelected() {
      const selected = selectedBulkButtons();
      if (!selected.length) return;
      const okToDelete = confirm("确定要软删除选中的 " + selected.length + " 张图片吗？原图文件会保留在 outputs 里。");
      if (!okToDelete) return;
      bulkSoftDelete.disabled = true;
      const previousBulkText = bulkSoftDelete.innerHTML;
      bulkSoftDelete.textContent = "软删除中...";
      try {
        const response = await fetch("/api/gallery-feedback/batch", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            deleted: true,
            items: selected.map((button) => payloadForButton(button, { deleted: true }))
          })
        });
        if (!response.ok) throw new Error("bulk delete failed");
        selected.forEach(removeButton);
        updateBulkState();
        applyFilters();
      } catch {
        alert("批量软删除失败。请确认当前是本地服务打开的 Gallery。");
      } finally {
        bulkSoftDelete.innerHTML = previousBulkText;
        updateBulkState();
      }
    }

    async function purgeSelectedTrash() {
      const selected = Array.from(document.querySelectorAll(".trashSelectInput:checked"));
      if (!selected.length) return;
      const okToDelete = confirm("确定要彻底删除选中的 " + selected.length + " 张图片文件吗？这会删除 outputs 里的 PNG，不能从回收站恢复。");
      if (!okToDelete) return;
      permanentDeleteSelected.disabled = true;
      permanentDeleteSelected.textContent = "彻底删除中...";
      try {
        const response = await fetch("/api/gallery-trash/purge", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            items: selected.map((input) => ({
              id: input.dataset.id,
              image_path: input.dataset.src
            }))
          })
        });
        if (!response.ok) throw new Error("purge failed");
        location.reload();
      } catch {
        alert("彻底删除失败。只允许删除回收站中已软删除的 outputs/*.png。");
        permanentDeleteSelected.disabled = false;
        permanentDeleteSelected.innerHTML = '彻底删除 <span id="trashSelectedCount">' + selected.length + '</span>';
      }
    }

    document.querySelectorAll(".thumb").forEach((button) => {
      button.addEventListener("click", () => openButton(button));
    });

    document.querySelectorAll(".bulkSelectInput").forEach((input) => {
      input.addEventListener("click", (event) => event.stopPropagation());
      input.addEventListener("change", updateBulkState);
    });

    selectVisible?.addEventListener("click", () => {
      const visible = visibleButtons();
      const shouldSelect = !visible.every((button) => button.querySelector(".bulkSelectInput")?.checked);
      visible.forEach((button) => {
        const input = button.querySelector(".bulkSelectInput");
        if (input) input.checked = shouldSelect;
      });
      updateBulkState();
    });

    bulkSoftDelete?.addEventListener("click", bulkDeleteSelected);

    document.querySelectorAll(".sceneFilter").forEach((button) => {
      button.addEventListener("click", () => applySceneFilter(button.dataset.sceneFilter));
    });

    gallerySearch?.addEventListener("input", () => {
      activeSearch = gallerySearch.value.trim();
      if (activeSearch) activeScene = "all";
      applyFilters();
    });

    reviewMode?.addEventListener("change", () => {
      activeReviewMode = reviewMode.value || "all";
      if (activeReviewMode === "highlights" && sortOrder) sortOrder.value = "rating";
      applySort();
      applyFilters();
    });

    dateFilter?.addEventListener("input", () => {
      activeDate = dateFilter.value.trim();
      applyFilters();
    });

    sortOrder?.addEventListener("change", () => {
      applySort();
      applyFilters();
    });

    ratingFilter?.addEventListener("change", () => {
      activeRatingFilter = ratingFilter.value || "all";
      applyFilters();
    });

    document.querySelectorAll(".viewButton").forEach((button) => {
      button.addEventListener("click", () => setViewMode(button.dataset.view));
    });

    clearFilters?.addEventListener("click", () => {
      activeScene = "all";
      activeSearch = "";
      activeDate = "";
      activeRatingFilter = "all";
      activeReviewMode = "all";
      if (gallerySearch) gallerySearch.value = "";
      if (reviewMode) reviewMode.value = "all";
      if (dateFilter) dateFilter.value = "";
      if (sortOrder) sortOrder.value = "newest";
      if (ratingFilter) ratingFilter.value = "all";
      applySort();
      applyFilters();
    });

    document.querySelectorAll(".factorCard").forEach((card) => {
      card.addEventListener("click", (event) => {
        if (event.target.closest("details")) return;
        openFactorCard(card);
      });
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openFactorCard(card);
        }
      });
    });

    closeFactorViewer?.addEventListener("click", () => factorDialog?.close());
    factorDialog?.addEventListener("click", (event) => {
      if (event.target === factorDialog) factorDialog.close();
    });

    function setFactorKind(kind) {
      document.querySelectorAll(".factorKindTab").forEach((button) => {
        button.classList.toggle("active", button.dataset.factorKindTab === kind);
      });
      document.querySelectorAll(".factorKindPanel").forEach((panel) => {
        panel.hidden = panel.dataset.factorKindPanel !== kind;
      });
    }

    document.querySelectorAll(".factorKindTab").forEach((button) => {
      button.addEventListener("click", () => setFactorKind(button.dataset.factorKindTab || "all"));
    });

    document.querySelectorAll(".openFactorFromPrompt").forEach((button) => {
      button.addEventListener("click", () => {
        const factorId = button.dataset.factorOpen || "";
        const card = Array.from(document.querySelectorAll(".factorCard")).find((item) => item.dataset.factorId === factorId);
        if (!card) return;
        activateTab("inspirationPanel");
        openFactorCard(card);
      });
    });

    document.querySelectorAll(".tabButton").forEach((button) => {
      button.addEventListener("click", () => activateTab(button.dataset.tabTarget));
    });

    studioCopyPrompt?.addEventListener("click", async () => {
      const prompt = studioPromptOutput?.value.trim() || refreshStudioPrompt();
      if (!prompt) return;
      try {
        await navigator.clipboard.writeText(prompt);
        if (studioQueueStatus) studioQueueStatus.textContent = "已复制。";
      } catch {
        if (studioQueueStatus) studioQueueStatus.textContent = "复制失败，可以手动选中文本框内容。";
      }
    });
    studioQueuePrompt?.addEventListener("click", async () => {
      const prompt = studioPromptOutput?.value.trim() || refreshStudioPrompt();
      if (!prompt) return;
      if (studioQueueStatus) studioQueueStatus.textContent = "正在加入队列...";
      try {
        const response = await fetch("/api/studio-queue", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            actor_reference: studioActor?.value || "",
            scene_preset: studioScene?.value || "",
            wardrobe_preset: studioWardrobe?.value || "",
            camera_profile: studioCamera?.value || "",
            photographic_archetype: studioArchetype?.value || "",
            set_size: Number(studioSetSize?.value || 4),
            beauty_settings: selectedBeautySettings(),
            prompt
          })
        });
        if (!response.ok) throw new Error("queue failed");
        const data = await response.json();
        if (studioQueueStatus) studioQueueStatus.textContent = "已加入任务队列：" + data.item.id;
      } catch {
        if (studioQueueStatus) studioQueueStatus.textContent = "当前像是 file 打开或服务未启动；Prompt 已在文本框，可先复制。";
      }
    });
    [studioActor, studioScene, studioWardrobe, studioArchetype, studioCamera, studioSetSize].forEach((field) => {
      field?.addEventListener("change", refreshStudioPrompt);
    });
    studioSetSize?.addEventListener("input", refreshStudioPrompt);
    studioNotes?.addEventListener("input", refreshStudioPrompt);
    document.querySelectorAll(".studioCheck input").forEach((input) => {
      input.addEventListener("change", refreshStudioPrompt);
    });
    refreshStudioPrompt();

    document.querySelectorAll(".videoVariantTab").forEach((button) => {
      button.addEventListener("click", () => {
        const caseId = button.dataset.videoCase;
        const panelIndex = button.dataset.videoPanel;
        document.querySelectorAll('.videoVariantTab[data-video-case="' + caseId + '"]').forEach((tab) => {
          tab.classList.toggle("active", tab.dataset.videoPanel === panelIndex);
        });
        document.querySelectorAll('[data-video-case-panels="' + caseId + '"] .videoVariantPanel').forEach((panel) => {
          panel.hidden = panel.dataset.videoPanel !== panelIndex;
        });
      });
    });

    document.querySelectorAll(".copyVideoPrompt").forEach((button) => {
      button.addEventListener("click", async () => {
        const card = button.closest(".videoVariantPanel") || button.closest(".videoPromptCard");
        const text = card?.querySelector(".videoPromptText")?.textContent || "";
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
          const previous = button.textContent;
          button.textContent = "已复制";
          setTimeout(() => {
            button.textContent = previous;
          }, 1200);
        } catch (error) {
          button.textContent = "复制失败";
        }
      });
    });

    save.addEventListener("click", async () => {
      saveStatus.textContent = "保存中...";
      const ok = await persist();
      const savedButton = currentButton();
      markButtonSaved(
        savedButton,
        currentRating,
        comment.value,
        Boolean(characterReserve?.checked),
        (characterReserveLabelInput?.value || savedButton?.dataset.label || "").trim()
      );
      updateReserveControls();
      updateInspector(savedButton);
      applyFilters();
      if (ok) saveStatus.textContent = "已保存到项目。";
    });

    saveCharacterReserve?.addEventListener("click", async () => {
      await saveReserveState(Boolean(characterReserve?.checked) || !isReservedButton(currentButton()));
    });

    characterReserve?.addEventListener("change", async () => {
      await saveReserveState(Boolean(characterReserve.checked));
    });

    deleteImage.addEventListener("click", async () => {
      const button = currentButton();
      if (!button) return;
      const okToDelete = confirm("确定要从 Gallery 软删除这张图吗？原图文件会继续保留在 outputs 里。");
      if (!okToDelete) return;
      const listBeforeDelete = visibleButtons();
      const positionBeforeDelete = listBeforeDelete.indexOf(button);
      saveStatus.textContent = "删除中...";
      deleteImage.disabled = true;
      try {
        const ok = await persist({ deleted: true });
        removeButton(button);
        const list = visibleButtons();
        if (list.length === 0) {
          dialog.close();
        } else {
          const nextPosition = positionBeforeDelete >= 0 ? Math.min(positionBeforeDelete, list.length - 1) : 0;
          const nextButton = list[nextPosition] ?? list[0];
          openAt(buttons.indexOf(nextButton));
        }
        saveStatus.textContent = ok ? "已从项目软删除。" : "已在当前浏览器软删除。用本地服务打开 Gallery 后才能写回项目。";
      } catch {
        saveStatus.textContent = "删除失败。请用本地服务打开 Gallery 后重试。";
      } finally {
        deleteImage.disabled = false;
      }
    });

    document.querySelectorAll(".restoreDeleted").forEach((button) => {
      button.addEventListener("click", async () => {
        button.disabled = true;
        button.textContent = "恢复中...";
        const payload = {
          id: button.dataset.id,
          run_id: button.dataset.run,
          label: button.dataset.label,
          image_path: button.dataset.src,
          prompt: button.dataset.prompt,
          scene: button.dataset.scene,
          categories: button.dataset.categories,
          rating: Number(button.dataset.rating || 0),
          comment: button.dataset.comment || "",
          character_reserve: button.dataset.characterReserve === "true",
          character_label: button.dataset.characterLabel || button.dataset.label || "",
          deleted: false
        };
        try {
          if (location.protocol === "file:") {
            throw new Error("server required");
          }
          const response = await fetch("/api/gallery-feedback", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload)
          });
          if (!response.ok) throw new Error("restore failed");
          location.reload();
        } catch {
          const key = "prompt-lab-gallery-feedback";
          const stored = JSON.parse(localStorage.getItem(key) || "{}");
          stored[payload.id] = { ...stored[payload.id], ...payload, updated_at: new Date().toISOString() };
          localStorage.setItem(key, JSON.stringify(stored));
          button.disabled = false;
          button.textContent = "恢复";
          alert("恢复需要用本地服务打开 Gallery 才能写回项目。请打开 http://127.0.0.1:4173/ 后再恢复。");
        }
      });
    });

    document.querySelectorAll(".trashSelectInput").forEach((input) => {
      input.addEventListener("change", updateTrashBulkState);
    });

    selectAllTrash?.addEventListener("click", () => {
      const all = Array.from(document.querySelectorAll(".trashSelectInput"));
      const shouldSelect = !all.every((input) => input.checked);
      all.forEach((input) => {
        input.checked = shouldSelect;
      });
      updateTrashBulkState();
    });

    permanentDeleteSelected?.addEventListener("click", purgeSelectedTrash);

    clearRating.addEventListener("click", () => {
      currentRating = 0;
      renderStars();
      const button = currentButton();
      if (button && inspectorRatingState) inspectorRatingState.textContent = "待评分";
    });

    close.addEventListener("click", () => dialog.close());
    openViewer?.addEventListener("click", openCurrentViewer);
    inspectorImage?.addEventListener("click", openCurrentViewer);
    prev.addEventListener("click", () => move(-1));
    next.addEventListener("click", () => move(1));
    copyPrompt.addEventListener("click", async () => {
      const text = promptText.textContent || "";
      try {
        await navigator.clipboard.writeText(text);
        copyPrompt.classList.add("copied");
        copyPrompt.textContent = "✓";
        setTimeout(() => {
          copyPrompt.classList.remove("copied");
          copyPrompt.textContent = "⧉";
        }, 900);
      } catch {
        saveStatus.textContent = "复制失败，可以手动选中 Prompt 文本。";
      }
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    image.addEventListener("click", async () => {
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        } else {
          await imageArea.requestFullscreen();
        }
      } catch {
        window.open(image.src, "_blank");
      }
    });
    window.addEventListener("keydown", (event) => {
      if (!dialog.open) return;
      const target = event.target;
      const isTyping =
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLInputElement ||
        target?.isContentEditable;
      if (isTyping) return;
      if (event.key === "Escape") dialog.close();
      if (event.key === "ArrowLeft") move(-1);
      if (event.key === "ArrowRight") move(1);
    });

    renderStars();
    if (reviewMode) reviewMode.value = activeReviewMode;
    if (sortOrder && activeReviewMode === "highlights") sortOrder.value = "rating";
    hydrateSavedFeedback().then(() => {
      if (!buttons.some((button) => Number(button.dataset.rating || 0) === 0)) {
        activeReviewMode = "highlights";
        if (reviewMode) reviewMode.value = "highlights";
        if (sortOrder) sortOrder.value = "rating";
      }
      applySort();
      applyFilters();
    });
    applySort();
    applyFilters();
    window.addEventListener("hashchange", openFromHash);
    openFromHash();
  </script>
</body>
</html>
`;

fs.writeFileSync(galleryPath, html);
console.log(galleryPath);
