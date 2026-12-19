export function FingerprintWave({ compact = false }: { compact?: boolean }) {
  return <span className={"fingerprint-wave" + (compact ? " fingerprint-wave-compact" : "")} aria-hidden="true">
    {Array.from({ length: compact ? 5 : 17 }, (_, index) => <span key={index} />)}
  </span>;
}
