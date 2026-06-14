import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..");
const feedbackPath = path.join(root, "gallery_feedback.json");
const studioQueuePath = path.join(root, "studio_queue.json");
const buildScriptPath = path.join(scriptDir, "build_gallery.mjs");
const port = Number(process.env.PORT || 4173);

const mimeTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".svg", "image/svg+xml"],
]);

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

function sendJson(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(body));
}

function rebuildGallery() {
  const result = spawnSync(process.execPath, [buildScriptPath], {
    cwd: path.resolve(root, ".."),
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || "gallery rebuild failed");
  }
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2_000_000) {
        reject(new Error("body too large"));
        request.destroy();
      }
    });
    request.on("end", () => resolve(body));
    request.on("error", reject);
  });
}

function cleanText(value, limit = 12000) {
  return String(value ?? "").slice(0, limit);
}

function isSafeOutputPath(value) {
  const text = String(value ?? "");
  return /^outputs\/[\w.-]+\.png$/.test(text);
}

function safeOutputFilePath(value) {
  if (!isSafeOutputPath(value)) return null;
  const filePath = path.resolve(root, value);
  const outputsDir = path.resolve(root, "outputs");
  if (!filePath.startsWith(outputsDir + path.sep)) return null;
  return filePath;
}

function isValidFeedbackId(value) {
  return /^\d{4}-\d{2}-\d{2}-\d{3}-\d+$/.test(String(value ?? ""));
}

function feedbackPayload(input, existing = {}, now = new Date().toISOString()) {
  const id = cleanText(input.id, 120);
  const rating = Number(input.rating ?? existing.rating ?? 0);
  const safeRating = Number.isFinite(rating) ? Math.max(0, Math.min(5, Math.round(rating))) : 0;
  return {
    ...existing,
    id,
    run_id: cleanText(input.run_id ?? existing.run_id, 80),
    label: cleanText(input.label ?? existing.label, 240),
    image_path: cleanText(input.image_path ?? existing.image_path, 240),
    prompt: cleanText(input.prompt ?? existing.prompt, 12000),
    scene: cleanText(input.scene ?? existing.scene, 120),
    categories: cleanText(input.categories ?? existing.categories, 1000),
    rating: safeRating,
    comment: cleanText(input.comment ?? existing.comment, 4000),
    character_reserve: Boolean(input.character_reserve ?? input.characterReserve ?? existing.character_reserve ?? existing.characterReserve),
    character_label: cleanText(input.character_label ?? input.characterLabel ?? existing.character_label ?? existing.characterLabel, 240),
    deleted: Boolean(input.deleted ?? existing.deleted),
    updated_at: now,
  };
}

function validateFeedbackInput(input) {
  const id = cleanText(input.id, 120);
  if (!isValidFeedbackId(id)) return { error: "invalid id" };
  if (!isSafeOutputPath(input.image_path)) return { error: "invalid image path" };
  return { id };
}

async function handleApi(request, response) {
  if (request.url === "/api/gallery-feedback" && request.method === "GET") {
    sendJson(response, 200, readJson(feedbackPath, { items: {} }));
    return true;
  }

  if (request.url === "/api/gallery-feedback" && request.method === "POST") {
    const body = await readBody(request);
    const input = JSON.parse(body || "{}");

    const validation = validateFeedbackInput(input);
    if (validation.error) {
      sendJson(response, 400, { error: validation.error });
      return true;
    }

    const now = new Date().toISOString();
    const data = readJson(feedbackPath, { updated_at: now, items: {} });
    data.items ??= {};
    data.items[validation.id] = feedbackPayload(input, data.items[validation.id] ?? {}, now);
    data.updated_at = now;
    writeJson(feedbackPath, data);
    rebuildGallery();
    sendJson(response, 200, { ok: true, item: data.items[validation.id] });
    return true;
  }

  if (request.url === "/api/gallery-feedback/batch" && request.method === "POST") {
    const body = await readBody(request);
    const input = JSON.parse(body || "{}");
    const items = Array.isArray(input.items) ? input.items : [];
    if (!items.length || items.length > 500) {
      sendJson(response, 400, { error: "invalid items" });
      return true;
    }

    const now = new Date().toISOString();
    const data = readJson(feedbackPath, { updated_at: now, items: {} });
    data.items ??= {};
    const saved = [];
    for (const item of items) {
      const mergedInput = { ...item, deleted: input.deleted ?? item.deleted };
      const validation = validateFeedbackInput(mergedInput);
      if (validation.error) {
        sendJson(response, 400, { error: validation.error, id: item.id });
        return true;
      }
      data.items[validation.id] = feedbackPayload(mergedInput, data.items[validation.id] ?? {}, now);
      saved.push(data.items[validation.id]);
    }
    data.updated_at = now;
    writeJson(feedbackPath, data);
    rebuildGallery();
    sendJson(response, 200, { ok: true, items: saved });
    return true;
  }

  if (request.url === "/api/gallery-trash/purge" && request.method === "POST") {
    const body = await readBody(request);
    const input = JSON.parse(body || "{}");
    const items = Array.isArray(input.items) ? input.items : [];
    if (!items.length || items.length > 500) {
      sendJson(response, 400, { error: "invalid items" });
      return true;
    }

    const now = new Date().toISOString();
    const data = readJson(feedbackPath, { updated_at: now, items: {} });
    data.items ??= {};
    const purged = [];
    for (const item of items) {
      const id = cleanText(item.id, 120);
      if (!isValidFeedbackId(id)) {
        sendJson(response, 400, { error: "invalid id", id });
        return true;
      }
      const existing = data.items[id];
      if (!existing?.deleted) {
        sendJson(response, 400, { error: "item is not in trash", id });
        return true;
      }
      const imagePath = cleanText(item.image_path ?? item.imagePath ?? existing.image_path, 240);
      if (imagePath !== existing.image_path) {
        sendJson(response, 400, { error: "image path mismatch", id });
        return true;
      }
      const filePath = safeOutputFilePath(imagePath);
      if (!filePath) {
        sendJson(response, 400, { error: "invalid image path", id });
        return true;
      }
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      data.items[id] = {
        ...existing,
        deleted: true,
        purged: true,
        purged_at: now,
        updated_at: now,
      };
      purged.push(id);
    }
    data.updated_at = now;
    writeJson(feedbackPath, data);
    rebuildGallery();
    sendJson(response, 200, { ok: true, purged });
    return true;
  }

  if (request.url === "/api/studio-queue" && request.method === "GET") {
    sendJson(response, 200, readJson(studioQueuePath, { items: [] }));
    return true;
  }

  if (request.url === "/api/studio-queue" && request.method === "POST") {
    const body = await readBody(request);
    const input = JSON.parse(body || "{}");
    const prompt = cleanText(input.prompt, 12000).trim();
    if (!prompt) {
      sendJson(response, 400, { error: "missing prompt" });
      return true;
    }

    const now = new Date().toISOString();
    const data = readJson(studioQueuePath, { updated_at: now, items: [] });
    data.items = Array.isArray(data.items) ? data.items : [];
    const id = `studio-${now.replace(/[:.]/g, "-")}`;
    const item = {
      id,
      status: "queued",
      actor_reference: cleanText(input.actor_reference, 200),
      scene_preset: cleanText(input.scene_preset, 200),
      wardrobe_preset: cleanText(input.wardrobe_preset, 200),
      camera_profile: cleanText(input.camera_profile, 200),
      photographic_archetype: cleanText(input.photographic_archetype, 200),
      set_size: Math.max(1, Math.min(8, Number(input.set_size ?? 4) || 4)),
      beauty_settings: Array.isArray(input.beauty_settings)
        ? input.beauty_settings.map((value) => cleanText(value, 80)).filter(Boolean).slice(0, 12)
        : [],
      prompt,
      created_at: now,
      updated_at: now,
    };
    data.items.unshift(item);
    data.updated_at = now;
    writeJson(studioQueuePath, data);
    sendJson(response, 200, { ok: true, item });
    return true;
  }

  return false;
}

function serveStatic(request, response) {
  const url = new URL(request.url ?? "/", `http://localhost:${port}`);
  const pathname = decodeURIComponent(url.pathname);
  const relative = pathname === "/" ? "gallery.html" : pathname.replace(/^\/+/, "");
  const filePath = path.resolve(root, relative);

  if (!filePath.startsWith(root + path.sep) && filePath !== root) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  const mime = mimeTypes.get(path.extname(filePath).toLowerCase()) ?? "application/octet-stream";
  response.writeHead(200, {
    "content-type": mime,
    "cache-control": "no-store",
  });
  fs.createReadStream(filePath).pipe(response);
}

const server = http.createServer(async (request, response) => {
  try {
    if (await handleApi(request, response)) return;
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405);
      response.end("Method not allowed");
      return;
    }
    serveStatic(request, response);
  } catch (error) {
    sendJson(response, 500, { error: error.message });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Prompt Lab Gallery: http://127.0.0.1:${port}/`);
});
