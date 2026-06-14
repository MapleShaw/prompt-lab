import fs from "node:fs";
import path from "node:path";
import { polishPrompt } from "./prompt_polish.mjs";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const poolPath = fs.existsSync(path.join(root, "prompt_pool.json"))
  ? path.join(root, "prompt_pool.json")
  : path.join(root, "prompt_pool.example.json");
const pool = JSON.parse(fs.readFileSync(poolPath, "utf8"));
const historyPath = path.join(root, "history.json");
const runsDir = path.join(root, "outputs");

const history = fs.existsSync(historyPath)
  ? JSON.parse(fs.readFileSync(historyPath, "utf8"))
  : { runs: [] };

const count = Number.parseInt(process.argv[2] ?? "3", 10);
const mode = process.argv[3] ?? "explore";
const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
}).format(new Date());
const runId = `${today}-${String(history.runs.length + 1).padStart(3, "0")}`;

function pick(list, salt) {
  const seed = [...`${runId}-${salt}`].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return list[seed % list.length];
}

function recentSignatures() {
  return new Set(
    history.runs
      .slice(-pool.dedupe_rules.recent_window)
      .flatMap((run) => run.prompts ?? [])
      .map((item) => item.signature)
  );
}

function feedbackBias() {
  const feedbackPath = path.join(root, "feedback.json");
  if (!fs.existsSync(feedbackPath)) return { increase: [], decrease: [] };

  const feedback = JSON.parse(fs.readFileSync(feedbackPath, "utf8"));
  return feedback.preference_summary?.generation_bias ?? { increase: [], decrease: [] };
}

function scenarioCandidates() {
  const bias = feedbackBias();
  const increase = new Set(bias.increase ?? []);
  const decrease = new Set(bias.decrease ?? []);

  if (mode === "focus") {
    const focused = pool.scenario_packs.filter((scenario) => increase.has(scenario.name));
    return focused.length > 0 ? focused : pool.scenario_packs;
  }

  const demoted = pool.scenario_packs.filter((scenario) => decrease.has(scenario.name));
  const normal = pool.scenario_packs.filter((scenario) => !increase.has(scenario.name) && !decrease.has(scenario.name));
  const promoted = pool.scenario_packs.filter((scenario) => increase.has(scenario.name));

  return [...normal, ...promoted, ...demoted];
}

const used = recentSignatures();
const prompts = [];
const scenarios = scenarioCandidates();

for (let i = 0; i < count; i += 1) {
  let candidate;
  let guard = 0;

  do {
    const offset = i + guard;
    const subject = pick(pool.subject, `subject-${offset}`);
    const scenario = pick(scenarios, `scenario-${offset}`);
    const mood = pick(pool.mood, `mood-${offset}`);
    const signature = `${scenario.name} :: ${scenario.camera}`;

    const rawPrompt = [
      `Create a photorealistic image: ${scenario.perspective}.`,
      `Subject: ${subject}.`,
      `Scene: ${scenario.scene}.`,
      `Action: ${scenario.action}.`,
      `Mood: ${mood}.`,
      `Camera and texture: ${scenario.camera}.`,
      `Style guide: ${scenario.style}.`,
      `Constraints: ${pool.avoid.join("; ")}.`
    ].join(" ");
    const polished = polishPrompt(rawPrompt, {
      scene_id: scenario.scene_id,
      categories: scenario.categories ?? [],
      label: scenario.name
    });

    candidate = {
      id: `${runId}-${i + 1}`,
      signature,
      raw_prompt: polished.raw_prompt,
      prompt: polished.prompt,
      prompt_polish: polished.prompt_polish
    };

    guard += 1;
  } while (used.has(candidate.signature) && guard < 50);

  used.add(candidate.signature);
  prompts.push(candidate);
}

const run = {
  run_id: runId,
  mode,
  created_at: new Date().toISOString(),
  source_notes: pool.source_patterns ?? [
    "Prompt-gallery patterns are remixed into original modules instead of copied verbatim."
  ],
  prompts
};

fs.mkdirSync(runsDir, { recursive: true });
fs.writeFileSync(path.join(runsDir, `${runId}.json`), `${JSON.stringify(run, null, 2)}\n`);
history.runs.push(run);
fs.writeFileSync(historyPath, `${JSON.stringify(history, null, 2)}\n`);

console.log(JSON.stringify(run, null, 2));
