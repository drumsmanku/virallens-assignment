"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Conversation, type DocumentItem } from "@/lib/api";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/lib/auth";

export default function DashboardPage() {
  const { user } = useAuth();
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);

  useEffect(() => {
    void Promise.all([api.listDocuments(), api.listConversations()]).then(([d, c]) => {
      setDocs(d.documents.slice(0, 5));
      setConversations(c.conversations.slice(0, 5));
    });
  }, []);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl mb-2">
          Hello{user ? `, ${user.email.split("@")[0]}` : ""}
        </h1>
        <p className="text-[var(--text-muted)]">
          Upload PDFs, wait until they are ready, then ask questions with citations.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/documents"
          className="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5 hover:border-[var(--accent-dim)] transition"
        >
          <h2 className="font-semibold mb-1">Upload documents</h2>
          <p className="text-sm text-[var(--text-muted)]">Add PDFs and track processing status.</p>
        </Link>
        <Link
          href="/chat"
          className="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5 hover:border-[var(--accent-dim)] transition"
        >
          <h2 className="font-semibold mb-1">Start chatting</h2>
          <p className="text-sm text-[var(--text-muted)]">Ask grounded questions about your library.</p>
        </Link>
      </div>

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">Recent documents</h2>
          <Link href="/documents" className="text-sm text-[var(--accent)]">
            View all
          </Link>
        </div>
        <div className="rounded-xl border border-[var(--border)] divide-y divide-[var(--border)] bg-[var(--bg-elevated)]">
          {docs.length === 0 && (
            <p className="p-4 text-sm text-[var(--text-muted)]">No documents yet.</p>
          )}
          {docs.map((d) => (
            <Link
              key={d.id}
              href={`/documents/${d.id}`}
              className="flex items-center justify-between gap-3 p-4 hover:bg-[var(--bg-muted)]"
            >
              <span>{d.title}</span>
              <StatusBadge status={d.status} />
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">Recent conversations</h2>
          <Link href="/chat" className="text-sm text-[var(--accent)]">
            Open chat
          </Link>
        </div>
        <div className="rounded-xl border border-[var(--border)] divide-y divide-[var(--border)] bg-[var(--bg-elevated)]">
          {conversations.length === 0 && (
            <p className="p-4 text-sm text-[var(--text-muted)]">No conversations yet.</p>
          )}
          {conversations.map((c) => (
            <Link
              key={c.id}
              href={`/chat/${c.id}`}
              className="block p-4 hover:bg-[var(--bg-muted)]"
            >
              {c.title}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
