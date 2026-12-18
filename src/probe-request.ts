export function probeRequest(modelId: string) {
  return {
    modelId,
    prompt: "Reply with OK.",
    maxTokens: 32,
  };
}
