export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...init?.headers,
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error?.code ?? "ERROR",
      data?.error?.message ?? "Request failed"
    );
  }
  return data as T;
}

export type User = { id: string; email: string };

export type DocumentVersion = {
  id: string;
  versionNumber: number;
  status: string;
  isActive: boolean;
  originalFilename: string;
  pageCount: number | null;
  errorMessage: string | null;
  createdAt: string;
};

export type DocumentItem = {
  id: string;
  title: string;
  status: string;
  activeVersionId: string | null;
  createdAt: string;
  updatedAt: string;
  activeVersion?: DocumentVersion | null;
  versions?: DocumentVersion[];
};

export type Citation = {
  id: string;
  documentId: string;
  versionId: string;
  documentTitle: string;
  pageStart: number;
  pageEnd: number;
  snippet: string;
  score: number;
};

export type Message = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  refusal: boolean;
  createdAt: string;
  citations?: Citation[];
};

export type Conversation = {
  id: string;
  title: string;
  updatedAt: string;
  messages?: Message[];
  documents?: { documentId: string }[];
};

export const api = {
  signup: (email: string, password: string) =>
    request<{ user: User }>("/api/v1/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  login: (email: string, password: string) =>
    request<{ user: User }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request<{ ok: boolean }>("/api/v1/auth/logout", { method: "POST" }),
  me: () => request<{ user: User }>("/api/v1/auth/me"),
  listDocuments: () => request<{ documents: DocumentItem[] }>("/api/v1/documents"),
  getDocument: (id: string) => request<{ document: DocumentItem }>(`/api/v1/documents/${id}`),
  getDocumentStatus: (id: string) =>
    request<{
      id: string;
      status: string;
      latestVersion: { status: string; errorMessage: string | null } | null;
    }>(`/api/v1/documents/${id}/status`),
  uploadDocument: (file: File, title?: string) => {
    const form = new FormData();
    form.append("file", file);
    if (title) form.append("title", title);
    return request<{ document: DocumentItem }>("/api/v1/documents", {
      method: "POST",
      body: form,
    });
  },
  replaceVersion: (id: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ version: DocumentVersion }>(`/api/v1/documents/${id}/versions`, {
      method: "POST",
      body: form,
    });
  },
  deleteDocument: (id: string) =>
    request<{ ok: boolean }>(`/api/v1/documents/${id}`, { method: "DELETE" }),
  listConversations: () =>
    request<{ conversations: Conversation[] }>("/api/v1/conversations"),
  createConversation: (payload?: { title?: string; documentIds?: string[] }) =>
    request<{ conversation: Conversation }>("/api/v1/conversations", {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),
  getConversation: (id: string) =>
    request<{ conversation: Conversation }>(`/api/v1/conversations/${id}`),
  deleteConversation: (id: string) =>
    request<{ ok: boolean }>(`/api/v1/conversations/${id}`, { method: "DELETE" }),
  sendMessage: (id: string, content: string) =>
    request<{ userMessage: Message; assistantMessage: Message }>(
      `/api/v1/conversations/${id}/messages`,
      {
        method: "POST",
        body: JSON.stringify({ content }),
      }
    ),
};
