export function probeRequest(modelId: string) {
  return {
    model: modelId,
    messages: [{ role: "user", content: "Reply with OK." }],
    max_tokens: 32,
    stream: false,
  };
}
