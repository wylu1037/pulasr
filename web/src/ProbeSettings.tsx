import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useReducedMotion } from "motion/react";
import { Slider } from "@base-ui/react/slider";
import { IconAdjustmentsHorizontal as Settings2, IconClock as Clock, IconStack2 as Stack } from "@tabler/icons-react";
import { MAX_PROBE_TIMEOUT_MS, type ProbeOptions } from "../../src/contracts.ts";
import { probeSettingsSchema, type ProbeSettingsInput } from "./probe-settings";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const concurrencyItems = ["1", "2", "3", "4"];
const timeoutPresets = [20, 60, 180, 360];
const maxTimeoutSeconds = MAX_PROBE_TIMEOUT_MS / 1000;
type Props = { value: ProbeOptions; disabled: boolean; onApply: (value: ProbeOptions) => void };

export function ProbeSettings({ value, disabled, onApply }: Props) {
  const [open, setOpen] = useState(false);
  const [editingTimeout, setEditingTimeout] = useState(false);
  const editing = useRef(false);
  const timeoutInput = useRef<HTMLInputElement>(null);
  const timeoutButton = useRef<HTMLButtonElement>(null);
  const editStart = useRef("");
  const defaults = { concurrency: String(value.concurrency), timeout: String(value.timeoutMs / 1000) };
  const { control, handleSubmit, reset, formState: { isDirty } } = useForm<ProbeSettingsInput, unknown, ProbeOptions>({
    resolver: zodResolver(probeSettingsSchema),
    defaultValues: defaults,
    mode: "onChange",
  });

  useEffect(() => { if (editingTimeout) timeoutInput.current?.select(); }, [editingTimeout]);
  const endEditing = () => { editing.current = false; setEditingTimeout(false); };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { endEditing(); reset(defaults); setOpen(nextOpen); }}>
      <Tooltip><TooltipTrigger render={<DialogTrigger render={<Button variant="ghost" size="icon-sm" disabled={disabled} aria-label="探测设置" />} />}><Settings2 /></TooltipTrigger><TooltipContent>探测设置</TooltipContent></Tooltip>
      <DialogContent className="probe-settings-dialog">
        <DialogHeader><DialogTitle>探测设置</DialogTitle><DialogDescription>调整请求节奏，应用后用于下一次探测。</DialogDescription></DialogHeader>
        <form noValidate className="probe-settings-form" onSubmit={handleSubmit((settings) => {
          if (disabled) return;
          endEditing();
          onApply(settings);
          setOpen(false);
        })}>
          <ScrollArea className="probe-settings-scroll" viewportLabel="探测参数">
            <FieldGroup className="probe-settings-fields">
              <Controller name="concurrency" control={control} render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <div className="settings-field-heading">
                    <div><FieldLabel id="concurrency-label" className="settings-field-title"><Stack aria-hidden="true" />并发数</FieldLabel><p className="settings-field-caption">同时发起的探测请求数</p></div>
                    <span className="settings-lanes" aria-hidden="true">{concurrencyItems.map((item) => <i key={item} data-on={Number(item) <= Number(field.value)} />)}</span>
                  </div>
                  <ToggleGroup className="settings-segments" value={[field.value]} disabled={disabled} aria-labelledby="concurrency-label" onBlur={field.onBlur} onValueChange={(values) => { if (typeof values[0] === "string") field.onChange(values[0]); }} style={{ "--selected": Number(field.value) - 1 } as CSSProperties}>
                    <span className="settings-segment-marker" aria-hidden="true" />
                    {concurrencyItems.map((item) => <ToggleGroupItem key={item} value={item} ref={item === field.value ? field.ref : undefined} aria-label={item + " 路并发"}>{item}</ToggleGroupItem>)}
                  </ToggleGroup>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )} />
              <Controller name="timeout" control={control} render={({ field, fieldState }) => {
                const parsed = probeSettingsSchema.safeParse({ concurrency: "1", timeout: field.value });
                const seconds = parsed.success ? parsed.data.timeoutMs / 1000 : value.timeoutMs / 1000;
                const finishEditing = () => {
                  if (!editing.current) return true;
                  field.onBlur();
                  if (!parsed.success) return false;
                  field.onChange(String(seconds));
                  endEditing();
                  return true;
                };
                const chooseTimeout = (next: number) => { endEditing(); field.onChange(String(next)); };
                return <Field data-invalid={fieldState.invalid || undefined}>
                  <div className="settings-field-heading">
                    <FieldLabel id="timeout-label" htmlFor={editingTimeout ? "timeout" : "timeout-value"} className="settings-field-title"><Clock aria-hidden="true" />请求超时</FieldLabel>
                    <div className="settings-readout">
                      <Button ref={timeoutButton} id="timeout-value" type="button" variant="ghost" className="settings-value" hidden={editingTimeout} disabled={disabled} data-long={String(seconds).length > 3} aria-label={"超时 " + seconds + " 秒，点击编辑"} onClick={() => { editStart.current = field.value; editing.current = true; setEditingTimeout(true); }}>
                        <RollingNumber value={String(seconds)} />
                      </Button>
                      <Input {...field} ref={(node) => { field.ref(node); timeoutInput.current = node; }} id="timeout" className="settings-timeout-input" inputMode="decimal" hidden={!editingTimeout} disabled={disabled} aria-label="超时秒数" aria-invalid={fieldState.invalid} aria-describedby={fieldState.error ? "timeout-error" : undefined} onBlur={finishEditing} onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          if (finishEditing()) requestAnimationFrame(() => timeoutButton.current?.focus());
                        }
                        if (event.key === "Escape") {
                          event.preventDefault(); event.stopPropagation();
                          endEditing(); field.onChange(editStart.current);
                          requestAnimationFrame(() => timeoutButton.current?.focus());
                        }
                      }} />
                      <span className="settings-unit">秒</span>
                    </div>
                  </div>
                  <FieldError id="timeout-error" errors={[fieldState.error]} />
                  <Slider.Root className="settings-slider" min={1} max={maxTimeoutSeconds} step={1} value={seconds} disabled={disabled} onValueChange={chooseTimeout}>
                    <Slider.Control className="settings-slider-control">
                      <Slider.Track className="settings-slider-track"><Slider.Indicator className="settings-slider-fill" /></Slider.Track>
                      <Slider.Thumb className="settings-slider-thumb" aria-labelledby="timeout-label" getAriaValueText={(_formatted, next) => next + " 秒"} />
                    </Slider.Control>
                  </Slider.Root>
                  <div className="settings-range-labels" aria-hidden="true"><span>1s</span><span>6 分钟</span></div>
                  <div className="settings-presets" role="group" aria-label="超时快捷值">{timeoutPresets.map((preset) => <Button key={preset} type="button" variant="ghost" size="sm" disabled={disabled} aria-pressed={parsed.success && seconds === preset} onClick={() => chooseTimeout(preset)}>{preset < 60 ? preset + " 秒" : preset / 60 + " 分钟"}</Button>)}</div>
                </Field>;
              }} />
            </FieldGroup>
          </ScrollArea>
          <DialogFooter className="settings-footer">
            <span className="settings-draft-status" aria-live="polite">{isDirty ? "尚未应用" : "当前设置"}</span>
            <div className="settings-footer-actions">
              <Button type="button" variant="outline" onClick={() => { endEditing(); reset(defaults); setOpen(false); }}>取消</Button>
              <Button type="submit" variant="primary" disabled={disabled}>应用设置</Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RollingNumber({ value }: { value: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const previous = useRef(value);
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const oldValue = previous.current;
    previous.current = value;
    const direction = Number(value) > Number(oldValue) ? 1 : -1;
    const animations: Animation[] = [];
    node.replaceChildren();
    [...value].forEach((character, index) => {
      const digit = document.createElement("span");
      digit.className = "settings-digit";
      digit.dataset.dot = String(character === ".");
      const glyph = document.createElement("span");
      glyph.textContent = character;
      digit.append(glyph); node.append(digit);
      const old = oldValue[index - value.length + oldValue.length];
      if (reducedMotion || old === character) return;
      const options: KeyframeAnimationOptions = { duration: 380, delay: index * 16, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" };
      animations.push(glyph.animate([{ transform: "translateY(" + direction * 105 + "%)", opacity: .35 }, { transform: "translateY(0)", opacity: 1 }], options));
      if (old !== undefined) {
        const outgoing = document.createElement("span");
        outgoing.className = "settings-digit-outgoing"; outgoing.textContent = old; digit.append(outgoing);
        const animation = outgoing.animate([{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(" + -direction * 105 + "%)", opacity: .2 }], options);
        animation.onfinish = () => outgoing.remove(); animations.push(animation);
      }
    });
    return () => { animations.forEach((animation) => animation.cancel()); };
  }, [value, reducedMotion]);
  return <span className="settings-number" aria-hidden="true" ref={root} />;
}
