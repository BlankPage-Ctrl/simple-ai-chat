import { Hono } from "hono";
import { models, defaultModelName } from "../store";
import { config } from "../config";

const health = new Hono();

health.get("/", (c) => {
  return c.json({
    ok: true,
    defaultModel: defaultModelName || null,
    modelCount: models.size,
    provider: config.provider,
    ollama: {
      baseURL: config.provider === "ollama" ? config.defaultBaseURL : null,
      think: config.think ?? null,
      options: config.ollamaOptions ?? null,
    },
    openai: {
      baseURL: config.provider === "openai" ? config.defaultBaseURL : null,
    },
  });
});

export default health;
