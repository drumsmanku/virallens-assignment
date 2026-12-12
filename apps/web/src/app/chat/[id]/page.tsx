"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api, ApiError, type Citation, type Conversation, type Message } from "@/lib/api";

function CitationPanel({ citations }: { citations: Citation[] }) {
  if (!citations.length) return null;
  return (
    <div className="mt-3 space-y-2">
      <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">Sources</p>
      {citations.map((c) => (
        <div
          key={c.id}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-3 text-sm"
        >
          <p className="font-medium">
            {c.documentTitle}{" "}
            <span className="text-[var(--text-muted)] font-normal">
              · p.{c.pageStart}
              {c.pageEnd !== c.pageStart ? `–${c.pageEnd}` : ""}
            </span>
          </p>
          <p className="mt-1 text-[var(--text-muted)] line-clamp-4">{c.snippet}</p>
        </div>
      ))}
    </div>
  );
}

export default function ChatThreadPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { conversation } = await api.getConversation(params.id);
    setConversation(conversation);
    setMessages(conversation.messages ?? []);
  }, [params.id]);

  useEffect(() => {
    void load().catch((err) => {
      setError(err instanceof ApiError ? err.message : "Failed to load");
    });
  }, [load]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!input.trim() || sending) return;
    const content = input.trim();
    setInput("");
    setSending(true);
    setError("");
    try {
      const result = await api.sendMessage(params.id, content);
      setMessages((prev) => [...prev, result.userMessage, result.assistantMessage]);
      setConversation((prev) =>
        prev ? { ...prev, title: prev.title === "New conversation" ? content.slice(0, 80) : prev.title } : prev
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to send");
      setInput(content);
    } finally {
      setSending(false);
    }
  }

  async function onDelete() {
    await api.deleteConversation(params.id);
    router.push("/chat");
  }

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <Link href="/chat" className="text-sm text-[var(--accent)]">
            ← Conversations
          </Link>
          <h1 className="font-[family-name:var(--font-display)] text-2xl mt-1">
            {conversation?.title ?? "Chat"}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void onDelete()}
          className="text-sm text-[var(--text-muted)] hover:text-[var(--danger)]"
        >
          Delete thread
        </button>
      </div>

      <div className="flex-1 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 space-y-4">
        {messages.length === 0 && (
          <p className="text-sm text-[var(--text-muted)] text-center py-12">
            Ask a question about your uploaded documents. Answers without evidence will be refused.
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`max-w-3xl ${m.role === "user" ? "ml-auto" : "mr-auto"}`}
          >
            <div
              className={`rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${
                m.role === "user"
                  ? "bg-[var(--accent-dim)] text-white"
                  : m.refusal
                    ? "bg-[rgba(251,191,36,0.08)] border border-[var(--warning)]/30"
                    : "bg-[var(--bg-muted)]"
              }`}
            >
              {m.content}
              {m.role === "assistant" && !m.refusal && (
                <CitationPanel citations={m.citations ?? []} />
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {error && <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>}

      <form onSubmit={onSubmit} className="mt-4 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your documents…"
          disabled={sending}
          className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 outline-none focus:border-[var(--accent)]"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="rounded-xl bg-[var(--accent)] text-[var(--bg)] px-5 font-semibold disabled:opacity-60"
        >
          {sending ? "…" : "Send"}
        </button>
      </form>
    </div>
  );
}
