const styles: Record<string, string> = {
  ready: "bg-[rgba(52,211,153,0.15)] text-[var(--success)]",
  processing: "bg-[rgba(251,191,36,0.15)] text-[var(--warning)]",
  pending: "bg-[rgba(251,191,36,0.15)] text-[var(--warning)]",
  failed: "bg-[rgba(248,113,113,0.15)] text-[var(--danger)]",
  deleting: "bg-[rgba(148,163,184,0.15)] text-[var(--text-muted)]",
  superseded: "bg-[rgba(148,163,184,0.15)] text-[var(--text-muted)]",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize ${
        styles[status] ?? styles.pending
      }`}
    >
      {status}
    </span>
  );
}
