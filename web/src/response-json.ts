import type { z } from "zod";

export function readJsonResponse(response: Response): Promise<unknown>;
export function readJsonResponse<T>(response: Response, schema: z.ZodType<T>): Promise<T>;
export async function readJsonResponse(response: Response, schema?: z.ZodType) {
  const failure = "请求失败（HTTP " + response.status + "），请确认服务正常后重试";
  const body: unknown = await response.json().catch((cause: unknown) => {
    if (!(cause instanceof SyntaxError)) throw cause;
    throw new Error(response.ok ? "服务返回了无效的数据，请刷新后重试" : failure);
  });
  if (!response.ok) {
    const message = typeof body === "object" && body !== null && "error" in body ? body.error : undefined;
    throw new Error(typeof message === "string" && message ? message : failure);
  }
  if (schema) {
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new Error("服务返回了无效的数据，请刷新后重试");
    return parsed.data;
  }
  return body;
}
