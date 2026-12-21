import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { zstdCompressSync } from "node:zlib";

// Synthetic SDK-format reference data. No downloaded banks or real model weights are used.
export function fingerprintData(version = "offline-v1") {
  const models = Array.from({ length: 5 }, (_, i) => ({
    id: "fixture-" + i, display_name: "Fixture " + i, family: "fixture", family_name: "Fixture", response_count: 36,
  }));
  const zero = (size: number) => Array(size).fill(0);
  const parameters = (size: number) => ({ mean: zero(size), scale: Array(size).fill(1) });
  const centroids = (size: number) => models.map(() => zero(size));
  const base = (size: number) => ({
    feature_mean: zero(size), feature_scale: Array(size).fill(1), nuisance_basis: [],
    centroids: centroids(size), environment_centroids: [centroids(size)],
  });
  const detector = {
    schema: "shared-detector-v2", bank_built_at: version,
    model_ids: models.map((model) => model.id), response_counts: models.map((model) => model.response_count),
    base_sha256: "offline-base", source_reference_sha256: "offline-reference",
    ranker: {
      full_params: [parameters(355), parameters(74)], head_params: [parameters(355), parameters(74)],
      lda_weights: models.map(() => []), lda_bias: models.map((_, i) => 5 - i),
      references: models.map(() => [zero(429)]),
      bank: { hellinger: base(355), ordered_blocks: base(74) },
      positional: { params: [355, 74, 102, 220].map(parameters), weights: models.map(() => []), bias: models.map((_, i) => 5 - i) },
      blend: { frequency: 0.5, positional: 0.5 },
    },
    calibration: {
      schema: "shared-confidence-v2", method: "ranking-temperature", tau: 1, calibration_run: "offline",
      binding: { base_sha256: "offline-base", reference_sha256: "offline-reference", model_ids: models.map((model) => model.id) },
    },
  };
  const header = Buffer.from(JSON.stringify(detector));
  const bytes = Buffer.alloc(Math.ceil((4 + header.length) / 4) * 4);
  bytes.writeUInt32LE(header.length);
  header.copy(bytes, 4);
  const bundle = {
    schema: "lmfpd-data-v1", detector_schema: "shared-detector-v2", built_at: version, models,
    files: { "shared_detector.bin": { parts: [version + ".zst"], bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") } },
  };
  const manifest = Buffer.from(JSON.stringify(bundle));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(manifest.length);
  return { bundle, chunk: zstdCompressSync(bytes), cache: Buffer.concat([length, manifest, bytes]) };
}

export async function writeFingerprintCache(path: string, version?: string) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, fingerprintData(version).cache);
}

export function fingerprintNumbers() {
  let seed = 17;
  return Array.from({ length: 340 }, (_, index) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (index % 2 ? 200 : 1) + seed % 120;
  }).join(", ");
}
