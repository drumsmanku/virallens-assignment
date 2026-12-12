"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type DocumentItem } from "@/lib/api";
import { StatusBadge } from "@/components/StatusBadge";

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const { documents } = await api.listDocuments();
      setDocuments(documents);
      setError("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load documents");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll processing docs
  useEffect(() => {
    const processing = documents.some((d) => d.status === "processing");
    if (!processing) return;
    const id = setInterval(() => void load(), 2500);
    return () => clearInterval(id);
  }, [documents, load]);

  async function uploadFiles(files: FileList | File[]) {
    setError("");
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (!file.name.toLowerCase().endsWith(".pdf")) {
          setError("Only PDF files are supported");
          continue;
        }
        await api.uploadDocument(file);
      }
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl mb-2">Documents</h1>
        <p className="text-[var(--text-muted)]">
          Upload PDFs. Processing extracts text, chunks content, and builds embeddings.
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) void uploadFiles(e.dataTransfer.files);
        }}
        className={`rounded-2xl border-2 border-dashed p-10 text-center transition ${
          dragOver
            ? "border-[var(--accent)] bg-[rgba(45,212,191,0.08)]"
            : "border-[var(--border)] bg-[var(--bg-elevated)]"
        }`}
      >
        <p className="mb-3 text-[var(--text-muted)]">
          {uploading ? "Uploading…" : "Drag & drop PDFs here, or choose files"}
        </p>
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="rounded-lg bg-[var(--accent)] text-[var(--bg)] px-4 py-2 font-semibold disabled:opacity-60"
        >
          Select PDF
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void uploadFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

      <div className="rounded-xl border border-[var(--border)] overflow-hidden bg-[var(--bg-elevated)]">
        <table className="w-full text-sm">
          <thead className="bg-[var(--bg-muted)] text-left text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium hidden sm:table-cell">Pages</th>
              <th className="px-4 py-3 font-medium hidden md:table-cell">Updated</th>
            </tr>
          </thead>
          <tbody>
            {documents.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-[var(--text-muted)]">
                  No documents uploaded yet.
                </td>
              </tr>
            )}
            {documents.map((d) => (
              <tr key={d.id} className="border-t border-[var(--border)] hover:bg-[var(--bg-muted)]">
                <td className="px-4 py-3">
                  <Link href={`/documents/${d.id}`} className="hover:text-[var(--accent)]">
                    {d.title}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={d.status} />
                </td>
                <td className="px-4 py-3 hidden sm:table-cell text-[var(--text-muted)]">
                  {d.activeVersion?.pageCount ?? "—"}
                </td>
                <td className="px-4 py-3 hidden md:table-cell text-[var(--text-muted)]">
                  {new Date(d.updatedAt).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
