export function sse(events: unknown[], done = false) {
  return events.map((event) => {
    const type = (event as { type?: string }).type;
    return (type ? "event: " + type + "\n" : "") + "data: " + JSON.stringify(event) + "\n\n";
  }).join("") + (done ? "data: [DONE]\n\n" : "");
}

export function completionBody(text = "OK", finish: string | null = "stop", field = "content") {
  return sse([
    { id: "test", choices: [{ index: 0, delta: { role: "assistant", [field]: text }, finish_reason: null }] },
    { id: "test", choices: [{ index: 0, delta: {}, finish_reason: finish }] },
  ], true);
}

export function completion(text = "OK", finish: string | null = "stop", field = "content") {
  return new Response(completionBody(text, finish, field), { headers: { "content-type": "text/event-stream" } });
}

export function responsesBody(text = "OK") {
  const item = { id: "msg_test", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text, annotations: [] }] };
  return sse([
    { type: "response.created", response: { id: "resp_test", status: "in_progress" } },
    { type: "response.output_item.added", output_index: 0, item: { ...item, content: [], status: "in_progress" } },
    { type: "response.output_text.delta", output_index: 0, content_index: 0, delta: text },
    { type: "response.output_item.done", output_index: 0, item },
    { type: "response.completed", response: { id: "resp_test", status: "completed", output: [item] } },
  ]);
}

export function anthropicBody(text = "OK") {
  return sse([
    { type: "message_start", message: { id: "msg_test", model: "test", role: "assistant", content: [], usage: { input_tokens: 5, output_tokens: 0 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } },
    { type: "message_stop" },
  ]);
}
