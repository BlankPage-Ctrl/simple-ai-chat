import type { ModelMessage } from "ai";
import { createOllama } from "ollama-ai-provider-v2";
import { createOpenAI } from "@ai-sdk/openai";
import type { AIModel } from "./types";

export const chatHistory = new Map<string, ModelMessage[]>();
export const models = new Map<string, AIModel>();
export const activeAbortControllers = new Map<string, AbortController>();
export let defaultModelName = "";

export function setDefaultModelName(name: string) {
  defaultModelName = name;
}

export const CHAT_ID = "default";

const ollamaProviderCache = new Map<string, ReturnType<typeof createOllama>>();
const openaiProviderCache = new Map<string, ReturnType<typeof createOpenAI>>();

function getOrCreateOllamaProvider(baseURL: string) {
  // ollama-ai-provider-v2 expects baseURL like http://localhost:11434/api
  // Normalize: strip trailing slash
  const normalized = baseURL.replace(/\/+$/, "");
  let p = ollamaProviderCache.get(normalized);
  if (!p) {
    p = createOllama({ baseURL: normalized });
    ollamaProviderCache.set(normalized, p);
  }
  return p;
}

function getOrCreateOpenAIProvider(baseURL: string, apiKey: string) {
  // OpenAI-compatible servers (llama.cpp llama-server, LM Studio, vLLM, ...)
  // expect baseURL like http://localhost:8080/v1 and serve POST /v1/chat/completions.
  // Pass baseURL through untouched (only strip trailing slashes).
  // llama-server needs no key by default; the SDK still wants a string, so fall back to a dummy.
  const normalized = baseURL.replace(/\/+$/, "");
  const cacheKey = `${normalized}::${apiKey ? "key" : "nokey"}`;
  let p = openaiProviderCache.get(cacheKey);
  if (!p) {
    p = createOpenAI({ baseURL: normalized, apiKey: apiKey || "sk-no-key" });
    openaiProviderCache.set(cacheKey, p);
  }
  return p;
}

function lookupModel(modelName?: string): { name: string; model: AIModel } {
  const name = modelName || ([...models.keys()][0] ?? "default");
  const model = models.get(name);
  if (!model) {
    throw new Error(`Model "${name}" not found. Available: ${[...models.keys()].join(", ")}`);
  }
  if (model.provider !== "ollama" && model.provider !== "openai") {
    throw new Error(
      `Model "${name}" has unknown provider "${(model as { provider?: unknown }).provider}". Expected "ollama" or "openai".`
    );
  }
  return { name, model };
}

export function getModel(modelName?: string) {
  const { model } = lookupModel(modelName);
  if (model.provider === "openai") {
    const provider = getOrCreateOpenAIProvider(model.baseURL, model.apiKey);
    // .chat() = Chat Completions API (POST /v1/chat/completions).
    // Default provider(...) uses the Responses API (/v1/responses),
    // which llama.cpp llama-server does not implement.
    return provider.chat(model.modelId);
  }
  const provider = getOrCreateOllamaProvider(model.baseURL);
  return provider(model.modelId);
}

export function getModelWithSettings(modelName?: string, settings?: { think?: boolean; options?: AIModel["options"] }) {
  const { model } = lookupModel(modelName);
  if (model.provider === "openai") {
    const provider = getOrCreateOpenAIProvider(model.baseURL, model.apiKey);
    return provider.chat(model.modelId);
  }
  const provider = getOrCreateOllamaProvider(model.baseURL);
  const think = settings?.think ?? model.think;
  const options = settings?.options ?? model.options;
  if (think !== undefined || options !== undefined) {
    return provider.chat(model.modelId, {
      ...(think !== undefined ? { think } : {}),
      ...(options !== undefined ? { options } : {}),
    });
  }
  return provider(model.modelId);
}
