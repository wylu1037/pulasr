import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { IconAdjustmentsHorizontal as Settings2 } from "@tabler/icons-react";
import type { ProbeOptions } from "../../src/contracts.ts";
import { probeSettingsSchema, type ProbeSettingsInput } from "./probe-settings";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const concurrencyItems = ["1", "2", "3", "4"].map((value) => ({ value, label: value }));
type Props = { value: ProbeOptions; disabled: boolean; onApply: (value: ProbeOptions) => void };

export function ProbeSettings({ value, disabled, onApply }: Props) {
  const [open, setOpen] = useState(false);
  const defaults = { concurrency: String(value.concurrency), timeout: String(value.timeoutMs / 1000) };
  const { register, control, handleSubmit, reset, formState: { errors } } = useForm<ProbeSettingsInput, unknown, ProbeOptions>({
    resolver: zodResolver(probeSettingsSchema),
    defaultValues: defaults,
    mode: "onChange",
  });

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { reset(defaults); setOpen(nextOpen); }}>
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" disabled={disabled} aria-label="探测设置" />}><Settings2 /></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>探测设置</DialogTitle><DialogDescription>设置并发数与请求超时，应用后用于下一次探测。</DialogDescription></DialogHeader>
        <form noValidate className="grid gap-5" onSubmit={handleSubmit((settings) => {
          if (disabled) return;
          onApply(settings);
          setOpen(false);
        })}>
          <FieldGroup>
            <Controller name="concurrency" control={control} render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid || undefined}>
                <FieldLabel htmlFor="concurrency">并发数</FieldLabel>
                <Select name={field.name} items={concurrencyItems} value={field.value} disabled={disabled} onValueChange={(next) => { if (next !== null) field.onChange(next); }}>
                  <SelectTrigger ref={field.ref} onBlur={field.onBlur} id="concurrency" className="w-full probe-settings-select" aria-invalid={fieldState.invalid} aria-describedby={fieldState.error ? "concurrency-error" : undefined}><SelectValue /></SelectTrigger>
                  <SelectContent><SelectGroup>{concurrencyItems.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectGroup></SelectContent>
                </Select>
                <FieldError id="concurrency-error" errors={[fieldState.error]} />
              </Field>
            )} />
            <Field data-invalid={Boolean(errors.timeout) || undefined}>
              <FieldLabel htmlFor="timeout">超时 / 秒</FieldLabel>
              <Input id="timeout" inputMode="decimal" disabled={disabled} aria-invalid={Boolean(errors.timeout)} aria-describedby={errors.timeout ? "timeout-error" : undefined} {...register("timeout")} />
              <FieldError id="timeout-error" errors={[errors.timeout]} />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => { reset(defaults); setOpen(false); }}>取消</Button>
            <Button type="submit" variant="primary" disabled={disabled}>应用设置</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
