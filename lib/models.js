// Models offered in the picker. IDs are from https://console.groq.com/docs/models
// Groq changes its lineup often. If a model is retired, edit this list.
export const MODELS = [
  {
    id: "openai/gpt-oss-120b",
    label: "GPT-OSS 120B (best quality)",
  },
  {
    id: "openai/gpt-oss-20b",
    label: "GPT-OSS 20B (fastest)",
  },
  {
    id: "qwen/qwen3.8-27b",
    label: "Qwen 3.8 27B (newest, preview)",
  },
  {
    id: "llama-3.1-8b-instant",
    label: "Llama 3.1 8B (instant)",
  },
];

const envModel = process.env.GROQ_MODEL;

export const DEFAULT_MODEL =
  envModel && MODELS.some((m) => m.id === envModel)
    ? envModel
    : MODELS[0].id;
