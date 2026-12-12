"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, type Conversation } from "@/lib/api";

export default function ChatIndexPage() {
  const router = useRouter();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    void api.listConversations().then((r) => setConversations(r.conversations));
  }, []);

  async function startNew() {
    setCreating(true);
    try {
      const { conversation } = await api.createConversation();
      router.push(`/chat/${conversation.id}`);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl mb-2">Chat</h1>
          <p className="text-[var(--text-muted)]">
            Answers are grounded in your ready documents. Missing evidence means a clear refusal.
          </p>
        </div>
        <button
          type="button"
          disabled={creating}
          onClick={() => void startNew()}
          className="rounded-lg bg-[var(--accent)] text-[var(--bg)] px-4 py-2 font-semibold disabled:opacity-60"
        >
          {creating ? "Starting…" : "New conversation"}
        </button>
      </div>

      <div className="rounded-xl border border-[var(--border)] divide-y divide-[var(--border)] bg-[var(--bg-elevated)]">
        {conversations.length === 0 && (
          <p className="p-6 text-sm text-[var(--text-muted)]">No conversations yet.</p>
        )}
        {conversations.map((c) => (
          <Link
            key={c.id}
            href={`/chat/${c.id}`}
            className="flex items-center justify-between gap-3 p-4 hover:bg-[var(--bg-muted)]"
          >
            <span>{c.title}</span>
            <span className="text-xs text-[var(--text-muted)]">
              {new Date(c.updatedAt).toLocaleString()}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
