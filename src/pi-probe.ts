import { randomUUID } from "node:crypto";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { openAIResponsesApi } from "@earendil-works/pi-ai/api/openai-responses.lazy";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import { normalizeContext } from "@earendil-works/pi-ai/utils/transcript";
import { PI_ATTRIBUTION } from "@earendil-works/pi-ai/utils/identity";
import { PI_AI_VERSION } from "@earendil-works/pi-ai/utils/version";
import { resolveProbeModel, type MagpieConfig } from "./config.ts";
import { probeRequest } from "./probe-request.ts";
import type { Fetcher } from "./core.ts";

const apis = {
  "openai-completions": openAICompletionsApi(),
  "openai-responses": openAIResponsesApi(),
  "anthropic-messages": anthropicMessagesApi(),
};

export async function requestPiProbe(config: MagpieConfig, modelId: string, signal: AbortSignal, fetcher: Fetcher, onStatus: (status: number) => void) {
  const model = resolveProbeModel(config, modelId);
  const request = probeRequest(modelId);
  const maxTokens = Math.min(request.maxTokens, model.maxTokens);
  return apis[model.api].streamSimple(model, normalizeContext({
    messages: [{ role: "user", content: request.prompt, timestamp: Date.now() }],
  }), {
    apiKey: config.provider?.apiKey,
    headers: model.headers,
    identity: { userAgent: "detailed", version: PI_AI_VERSION, attribution: PI_ATTRIBUTION },
    maxTokens,
    maxRetries: 0,
    signal,
    sessionId: randomUUID(),
    disableContinuation: true,
    onPayload: (payload) => {
      const body: Record<string, unknown> = { ...payload as Record<string, unknown>, model: modelId, stream: true };
      // Sampling overrides must not expand a probe's output budget or change its selected model.
      for (const field of ["max_tokens", "max_completion_tokens", "max_output_tokens"]) {
        if (field in body) {
          const value = body[field];
          body[field] = typeof value === "number" && value > 0 ? Math.min(value, maxTokens) : maxTokens;
        }
      }
      return body;
    },
    fetch: async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      const response = await fetcher(url, { ...init, signal, redirect: "error" });
      onStatus(response.status);
      return response;
    },
  }).result();
}
