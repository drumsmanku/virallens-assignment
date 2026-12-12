"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type DocumentItem } from "@/lib/api";
import { StatusBadge } from "@/components/StatusBadge";

export default function DocumentDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [doc, setDoc] = useState<DocumentItem | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { document } = await api.getDocument(params.id);
    setDoc(document);
  }, [params.id]);

  useEffect(() => {
    void load().catch((err) =>
      setError(err instanceof ApiError ? err.message : "Failed to load")
    );
  }, [load]);

  useEffect(() => {
    if (!doc || doc.status !== "processing") return;
    const id = setInterval(() => void load(), 2500);
    return () => clearInterval(id);
  }, [doc, load]);

  async function onReplace(file: File) {
    setBusy(true);
    setError("");
    try {
      await api.replaceVersion(params.id, file);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Replace failed");
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    setBusy(true);
    try {
      await api.deleteDocument(params.id);
      router.push("/documents");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
      setBusy(false);
    }
  }

  if (!doc && !error) {
    return <p className="text-[var(--text-muted)]">Loading…</p>;
  }

  if (!doc) {
    return <p className="text-[var(--danger)]">{error}</p>;
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <Link href="/documents" className="text-sm text-[var(--accent)]">
        ← Back to documents
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl mb-2">{doc.title}</h1>
          <StatusBadge status={doc.status} />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm hover:bg-[var(--bg-muted)]"
          >
            Upload new version
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onReplace(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmDelete(true)}
            className="rounded-lg border border-[var(--danger)] text-[var(--danger)] px-3 py-2 text-sm hover:bg-[rgba(248,113,113,0.1)]"
          >
            Delete
          </button>
        </div>
      </div>

      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

      {doc.status === "processing" && (
        <div className="rounded-lg border border-[var(--warning)]/40 bg-[rgba(251,191,36,0.08)] px-4 py-3 text-sm">
          Processing document… text extraction, chunking, and embeddings are in progress.
        </div>
      )}

      {doc.status === "failed" && (
        <div className="rounded-lg border border-[var(--danger)]/40 bg-[rgba(248,113,113,0.08)] px-4 py-3 text-sm">
          Processing failed
          {doc.versions?.[0]?.errorMessage ? `: ${doc.versions[0].errorMessage}` : "."}
        </div>
      )}

      <section className="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
        <h2 className="font-semibold mb-3">Version history</h2>
        <ul className="space-y-3">
          {(doc.versions ?? []).map((v) => (
            <li
              key={v.id}
              className="flex flex-wrap items-center justify-between gap-2 text-sm border-b border-[var(--border)] pb-3 last:border-0"
            >
              <div>
                <p>
                  v{v.versionNumber} · {v.originalFilename}
                  {v.isActive ? " · active" : ""}
                </p>
                <p className="text-[var(--text-muted)]">
                  {v.pageCount ? `${v.pageCount} pages · ` : ""}
                  {new Date(v.createdAt).toLocaleString()}
                </p>
              </div>
              <StatusBadge status={v.status} />
            </li>
          ))}
        </ul>
      </section>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6">
            <h3 className="text-lg font-semibold mb-2">Delete permanently?</h3>
            <p className="text-sm text-[var(--text-muted)] mb-4">
              This removes the file, extracted text, chunks, embeddings, and related references.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onDelete()}
                className="rounded-lg bg-[var(--danger)] text-white px-3 py-2 text-sm"
              >
                Delete forever
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
