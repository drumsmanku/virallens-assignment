"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) router.replace("/dashboard");
  }, [loading, user, router]);

  return (
    <div className="min-h-screen grid place-items-center px-4">
      <div className="max-w-2xl text-center">
        <p className="font-[family-name:var(--font-display)] text-5xl sm:text-6xl tracking-tight mb-4">
          Viral<span className="text-[var(--accent)]">Lens</span>
        </p>
        <h1 className="text-xl sm:text-2xl text-[var(--text-muted)] font-normal mb-8">
          Upload your documents. Ask in plain language. Get answers with sources — or an honest “I don’t know.”
        </h1>
        <div className="flex justify-center gap-3">
          <Link
            href="/signup"
            className="rounded-lg bg-[var(--accent)] text-[var(--bg)] px-5 py-2.5 font-semibold hover:brightness-110"
          >
            Get started
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-[var(--border)] px-5 py-2.5 hover:bg-[var(--bg-muted)]"
          >
            Log in
          </Link>
        </div>
      </div>
    </div>
  );
}
