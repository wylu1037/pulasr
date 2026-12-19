import { z } from "zod";
import { concurrencySchema, timeoutSchema } from "../../src/contracts.ts";

const timeoutError = "请输入 1–360 秒（最多 6 分钟），最多三位小数";
export const probeSettingsSchema = z.object({
  concurrency: z.string().trim().regex(/^[1-4]$/, "请选择 1–4 的并发数").transform(Number).pipe(concurrencySchema),
  timeout: z.string().trim().regex(/^\d+(?:\.\d{1,3})?$/, timeoutError)
    .transform((value) => Math.round(Number(value) * 1000))
    .refine((value) => value >= 1000 && timeoutSchema.safeParse(value).success, timeoutError),
}).transform(({ concurrency, timeout }) => ({ concurrency, timeoutMs: timeout }));

export type ProbeSettingsInput = z.input<typeof probeSettingsSchema>;
