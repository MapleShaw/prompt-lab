import fs from "node:fs";
import path from "node:path";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const rulesPath = fs.existsSync(path.join(root, "prompt_polish_rules.json"))
  ? path.join(root, "prompt_polish_rules.json")
  : path.join(root, "prompt_polish_rules.example.json");
const rules = JSON.parse(fs.readFileSync(rulesPath, "utf8"));

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function includesAny(text, terms = []) {
  const lower = text.toLowerCase();
  return terms.some((term) => lower.includes(String(term).toLowerCase()));
}

function replaceAllLiteral(text, from, to) {
  return text.split(from).join(to);
}

export function polishPrompt(input, options = {}) {
  const rawPrompt = String(input ?? "").trim();
  const sceneId = options.scene_id ?? options.sceneId ?? "";
  const categories = Array.isArray(options.categories) ? options.categories : [];
  const label = options.label ?? "";
  const context = [sceneId, label, ...categories, rawPrompt].join(" ");

  let polished = rawPrompt;
  const replacementsApplied = [];

  for (const replacement of rules.replacements ?? []) {
    if (!replacement.from || !polished.includes(replacement.from)) continue;
    polished = replaceAllLiteral(polished, replacement.from, replacement.to);
    replacementsApplied.push({
      from: replacement.from,
      to: replacement.to
    });
  }

  const riskTermsFound = unique((rules.risk_terms ?? []).filter((term) => rawPrompt.includes(term)));
  const matchedProfiles = unique([
    ...(rules.default_profiles ?? []),
    ...Object.entries(rules.profiles ?? {})
      .filter(([, profile]) => includesAny(context, profile.match))
      .map(([name]) => name)
  ]);

  const tails = matchedProfiles
    .map((name) => rules.profiles?.[name]?.tail)
    .filter(Boolean);
  if (rules.global_tail) tails.push(rules.global_tail);

  const guardrailText = unique(tails).join(" ");
  if (guardrailText && !polished.includes("Overall safety/stability:")) {
    polished = `${polished.trim()}\n\n${guardrailText}`;
  }

  return {
    raw_prompt: rawPrompt,
    prompt: polished,
    prompt_polish: {
      version: rules.version,
      profiles: matchedProfiles,
      risk_terms_found: riskTermsFound,
      replacements_applied: replacementsApplied,
      guardrails_added: unique(tails)
    }
  };
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (!value.startsWith("--")) {
      args._.push(value);
      continue;
    }
    const key = value.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
      continue;
    }
    args[key] = next;
    index += 1;
  }
  return args;
}

function polishManifest(manifest) {
  return {
    ...manifest,
    prompt_polish_enabled: true,
    prompt_polish_version: rules.version,
    prompts: (manifest.prompts ?? []).map((item) => {
      const result = polishPrompt(item.raw_prompt ?? item.prompt, item);
      return {
        ...item,
        raw_prompt: item.raw_prompt ?? result.raw_prompt,
        prompt: result.prompt,
        prompt_polish: result.prompt_polish
      };
    })
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.text) {
    const result = polishPrompt(args.text, {
      scene_id: args.scene,
      categories: args.categories ? String(args.categories).split(",").map((item) => item.trim()) : [],
      label: args.label
    });
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (args.manifest) {
    const manifestPath = path.isAbsolute(args.manifest) ? args.manifest : path.join(process.cwd(), args.manifest);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const polished = polishManifest(manifest);
    const outPath = args.out
      ? (path.isAbsolute(args.out) ? args.out : path.join(process.cwd(), args.out))
      : manifestPath;
    fs.writeFileSync(outPath, `${JSON.stringify(polished, null, 2)}\n`);
    console.log(JSON.stringify({ manifest: outPath, prompts: polished.prompts?.length ?? 0 }, null, 2));
    return;
  }

  console.error("Usage:");
  console.error("  node prompt-lab/scripts/prompt_polish.mjs --text <prompt> [--scene <scene>] [--categories a,b]");
  console.error("  node prompt-lab/scripts/prompt_polish.mjs --manifest <path> [--out <path>]");
  process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
