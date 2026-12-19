import { probeEventSchema } from "../../src/contracts.ts";

export function parseProbeEvent(line: string) {
  let body: unknown;
  try { body = JSON.parse(line); }
  catch { throw new Error("探测返回了无效的数据"); }
  const parsed = probeEventSchema.safeParse(body);
  if (!parsed.success) throw new Error("探测返回了无效的数据");
  return parsed.data;
}
