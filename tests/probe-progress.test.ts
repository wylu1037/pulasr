import assert from "node:assert/strict";
import test from "node:test";
import type { ProbeResult } from "../src/contracts.ts";
import { createProbeBatch, getProbeProgress, recordProbeResult } from "../web/src/probe-progress.ts";

const result = (modelId: string, status: ProbeResult["status"] = "ok"): ProbeResult => ({ modelId, status, elapsedMs: 120, httpStatus: 200, detail: "offline" });

test("a new batch starts empty and keeps its original model selection", () => {
  const visibleIds = ["a/first", "b/second"];
  const batch = createProbeBatch(visibleIds);
  visibleIds.splice(0, 1);
  const progress = getProbeProgress(batch);
  assert.equal(progress.count, 2);
  assert.equal(progress.done, 0);
  assert.equal(progress.waiting, 2);
  assert.equal(progress.label, "等待结果");
  assert.deepEqual(progress.segments.map((segment) => segment.tone), ["pending", "pending"]);
});

test("out-of-order results color their own cell and failed probes count as completed", () => {
  let batch = createProbeBatch(["a", "b", "c"]);
  batch = recordProbeResult(batch, result("c", "timeout"));
  batch = recordProbeResult(batch, result("a"));
  const progress = getProbeProgress(batch);
  assert.equal(progress.done, 2);
  assert.equal(progress.success, 1);
  assert.equal(progress.failure, 1);
  assert.equal(progress.waiting, 1);
  assert.deepEqual(progress.segments.map((segment) => segment.tone), ["success", "pending", "failure"]);
  const repeated = recordProbeResult(batch, result("a"));
  assert.equal(getProbeProgress(repeated).done, 2, "a duplicate must not advance the count");
  const unrelated = recordProbeResult(batch, result("not-in-batch"));
  assert.equal(getProbeProgress(unrelated).done, 2, "results outside this batch must not affect it");
});

test("all returned failure statuses advance completion without claiming availability", () => {
  const statuses: ProbeResult["status"][] = ["empty", "http_error", "invalid_response", "timeout", "network_error"];
  let batch = createProbeBatch(statuses);
  for (const status of statuses) batch = recordProbeResult(batch, result(status, status));
  const progress = getProbeProgress({ ...batch, state: "complete" });
  assert.equal(progress.label, "探测完成");
  assert.equal(progress.done, 5);
  assert.equal(progress.success, 0);
  assert.equal(progress.failure, 5);
  assert.equal(progress.waiting, 0);
});

test("interruption leaves unreceived cells grey and a new run discards previous outcomes", () => {
  let batch = createProbeBatch(["a", "b", "c"]);
  batch = recordProbeResult(batch, result("b"));
  const interrupted = getProbeProgress({ ...batch, state: "interrupted" });
  assert.equal(interrupted.label, "探测中断");
  assert.equal(interrupted.done, 1);
  assert.equal(interrupted.failure, 0);
  assert.equal(interrupted.waiting, 2);
  assert.deepEqual(interrupted.segments.map((segment) => segment.tone), ["pending", "success", "pending"]);
  const next = getProbeProgress(createProbeBatch(["b"]));
  assert.equal(next.count, 1);
  assert.equal(next.done, 0);
  assert.deepEqual(next.segments, [{ tone: "pending", weight: 1 }]);
});

test("up to 24 items use cells and larger batches preserve exact result proportions", () => {
  const small = getProbeProgress(createProbeBatch(Array.from({ length: 24 }, (_, index) => String(index))));
  assert.equal(small.aggregated, false);
  assert.equal(small.segments.length, 24);
  for (const size of [25, 100]) {
    let batch = createProbeBatch(Array.from({ length: size }, (_, index) => String(index)));
    for (let index = 0; index < 7; index++) batch = recordProbeResult(batch, result(String(index)));
    batch = recordProbeResult(batch, result("7", "http_error"));
    batch = recordProbeResult(batch, result("8", "timeout"));
    const progress = getProbeProgress(batch);
    assert.equal(progress.aggregated, true);
    assert.equal(progress.done, 9);
    assert.deepEqual(progress.segments, [{ tone: "success", weight: 7 }, { tone: "failure", weight: 2 }, { tone: "pending", weight: size - 9 }]);
    assert.equal(progress.segments.reduce((sum, segment) => sum + segment.weight, 0), size);
  }
});

test("model IDs matching object prototype keys still start as pending", () => {
  const batch = createProbeBatch(["constructor", "__proto__"]);
  assert.equal(getProbeProgress(batch).done, 0);
  assert.equal(getProbeProgress(recordProbeResult(batch, result("__proto__"))).done, 1);
});
