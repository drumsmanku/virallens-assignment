"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/documents", label: "Documents" },
  { href: "/chat", label: "Chat" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, setUser } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center text-[var(--text-muted)]">
        Loading…
      </div>
    );
  }

  if (!user && !pathname.startsWith("/login") && !pathname.startsWith("/signup") && pathname !== "/") {
    if (typeof window !== "undefined") router.replace("/login");
    return null;
  }

  const isAuthPage = pathname === "/login" || pathname === "/signup" || pathname === "/";

  if (isAuthPage) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--border)] bg-[rgba(15,20,25,0.8)] backdrop-blur sticky top-0 z-20">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-4">
          <Link href="/dashboard" className="font-[family-name:var(--font-display)] text-xl tracking-tight">
            Viral<span className="text-[var(--accent)]">Lens</span>
          </Link>
          <nav className="flex items-center gap-1">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`px-3 py-1.5 rounded-md text-sm ${
                  pathname.startsWith(l.href)
                    ? "bg-[var(--bg-muted)] text-white"
                    : "text-[var(--text-muted)] hover:text-white"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden sm:inline text-[var(--text-muted)]">{user?.email}</span>
            <button
              className="rounded-md border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--bg-muted)]"
              onClick={async () => {
                await api.logout();
                setUser(null);
                router.push("/login");
              }}
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
