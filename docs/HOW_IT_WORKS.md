# ViralLens — How Everything Works (Beginner Guide)

This document explains the whole ViralLens app in simple language: what we built, which technologies we used, and how each user flow works.

If you are new to web apps or AI, start from the top and follow the diagrams.

---

## 1. What is ViralLens?

ViralLens is an app where a user can:

1. Create an account
2. Upload their own PDF documents
3. Ask questions in normal English
4. Get answers that come **only from those documents**
5. See **citations** (which page / snippet the answer came from)

If the answer is not in the documents, the app should say so instead of guessing.

That pattern is called **RAG** — Retrieval-Augmented Generation.

### RAG in one sentence

> First **find** the relevant pieces of your documents, then ask an AI to **answer using only those pieces**.

```mermaid
flowchart LR
  Q[User question] --> S[Search document pieces]
  S --> C[Build context from matches]
  C --> A[AI writes answer from context]
  A --> R[Answer + citations]
```

---

## 2. Big picture: the moving parts

Think of the app as four rooms that talk to each other:

| Part | What it is | Simple role |
|---|---|---|
| **Web app** (`apps/web`) | Next.js + React + Tailwind | The screens you see and click |
| **API** (`apps/api`) | Express + TypeScript | The brain: auth, uploads, RAG, rules |
| **Database** | PostgreSQL + pgvector | Stores users, docs, chat, and “meaning vectors” |
| **OpenAI** | External AI service | Creates embeddings + writes answers |

```mermaid
flowchart TB
  User[User in browser]
  Web[Next.js frontend]
  API[Express API]
  DB[(Postgres + pgvector)]
  Disk[Uploaded PDF files on disk]
  AI[OpenAI API]

  User --> Web
  Web -->|HTTP requests with cookie| API
  API --> DB
  API --> Disk
  API --> AI
```

### Why two apps (web + API)?

- The **frontend** should stay focused on UI.
- The **backend** owns secrets (OpenAI key, database, passwords), security checks, and heavy work (PDF processing).
- The browser never talks to OpenAI or the database directly.

---

## 3. Technology choices (plain English)

### Frontend

| Tech | Why |
|---|---|
| **Next.js** | React framework for pages/routes |
| **TypeScript** | Catch bugs earlier with types |
| **Tailwind CSS** | Fast styling with utility classes |

### Backend

| Tech | Why |
|---|---|
| **Express** | Simple Node.js HTTP API |
| **Prisma** | Talk to Postgres with a typed schema |
| **Zod** | Validate request bodies |
| **JWT + httpOnly cookie** | Keep the user logged in securely |
| **bcrypt** | Hash passwords (never store plain passwords) |
| **multer** | Accept uploaded files |
| **pdfjs-dist** | Extract text from PDFs page by page |
| **OpenAI SDK** | Embeddings + chat completions |

### Data

| Tech | Why |
|---|---|
| **PostgreSQL** | Reliable relational database |
| **pgvector** | Store embedding vectors *inside* Postgres so search + ownership filters stay together |
| **Local disk** | Store original PDF files (`data/uploads`) |

### Local run tooling

| Tech | Why |
|---|---|
| **Docker Compose** | One command to run Postgres (with pgvector) |
| **npm workspaces** | Monorepo: `apps/web` + `apps/api` in one repo |

---

## 4. Docker, Postgres, and how they connect

Docker is **not** the whole app by default in local dev. Most of the time we only use Docker to run **Postgres**. The Next.js web app and Express API run on your machine with Node.

### Two ways to run

**A. Everyday local development (what we used)**

```mermaid
flowchart LR
  Browser[Browser :3000]
  Web[Next.js on your PC]
  API[Express on your PC :4000]
  PG[(Postgres in Docker :5432)]
  OAI[OpenAI cloud]

  Browser --> Web
  Web -->|proxy /api| API
  API -->|DATABASE_URL| PG
  API -->|OPENAI_API_KEY| OAI
```

- `docker compose up -d postgres` starts **only** the database container
- `npm run dev:api` and `npm run dev:web` run outside Docker
- API connects to Postgres using the connection string in `.env`

**B. Full Docker stack (optional)**

```mermaid
flowchart LR
  Browser[Browser]
  WebC[web container :3000]
  ApiC[api container :4000]
  PGC[(postgres container)]
  Disk[(Docker volume + uploads folder)]

  Browser --> WebC
  WebC -->|API_INTERNAL_URL| ApiC
  ApiC --> PGC
  ApiC --> Disk
```

`docker compose up --build` can start `postgres` + `api` + `web` together.

### What `docker-compose.yml` defines

| Service | Image / build | Port | Job |
|---|---|---|---|
| `postgres` | `pgvector/pgvector:pg16` | `5432` | Database + vector search |
| `api` | built from `apps/api/Dockerfile` | `4000` | Backend (optional in full stack) |
| `web` | built from `apps/web/Dockerfile` | `3000` | Frontend (optional in full stack) |

### How the API finds Postgres

The API does **not** hardcode a mystery connection. It reads:

```text
DATABASE_URL=postgresql://virallens:virallens@localhost:5432/virallens?schema=public
```

Broken down:

| Piece | Meaning |
|---|---|
| `postgresql://` | Use the Postgres protocol |
| `virallens:virallens` | username : password (from compose env) |
| `localhost:5432` | From your PC, Docker published port 5432 |
| `virallens` | database name |
| `?schema=public` | Prisma schema name |

Inside a Docker network (when API also runs in Compose), the host name becomes `postgres` instead of `localhost`:

```text
postgresql://virallens:virallens@postgres:5432/virallens?schema=public
```

Because containers talk to each other by **service name**.

```mermaid
flowchart TB
  subgraph host [Your Windows PC]
    NodeAPI[Node API process]
    PortMap[localhost:5432]
  end
  subgraph docker [Docker]
    Container[postgres container]
    Data[(postgres_data volume)]
  end

  NodeAPI -->|TCP connection| PortMap
  PortMap -->|published port| Container
  Container --> Data
```

### Why pgvector image?

Normal Postgres cannot do vector similarity search out of the box.  
`pgvector/pgvector:pg16` is Postgres **plus** the `vector` extension, so we can store embeddings and run:

```sql
ORDER BY embedding <=> query_vector
```

Prisma migrations also run:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

### What persists when you close Docker

| Thing | Survives closing Docker? |
|---|---|
| Database rows (users, docs, chunks, chat) | Yes — stored in Docker volume `postgres_data` |
| Uploaded PDF files | Yes — on your disk under `data/uploads/` |
| Running API / web processes | No — those are separate Node processes |
| Ability to log in / chat right now | No — until Postgres is started again |

To resume later:

```bash
docker compose up -d postgres
npm run dev:api
npm run dev:web
```

### Simple mental model

1. Docker = a box that runs Postgres reliably with pgvector  
2. Your API opens a normal network connection to that box on port `5432`  
3. Prisma uses `DATABASE_URL` to read/write tables  
4. Closing Docker closes the box; data usually remains in the volume  
5. OpenAI is separate (internet API), not inside Docker

---

## 5. Repo map

```text
virallens/
  apps/web/          # Next.js UI
  apps/api/          # Express API + RAG pipeline
    prisma/          # Database schema + migrations
    src/
      routes/        # HTTP endpoints
      services/      # Business logic
      jobs/          # Background PDF processing
      middleware/    # Auth, errors, validation
  samples/           # Demo PDFs
  docs/              # This guide
  docker-compose.yml # Postgres (+ optional full stack)
  README.md          # How to run + trade-offs
```

---

## 6. Database: what we store

```mermaid
erDiagram
  User ||--o{ Document : owns
  User ||--o{ Conversation : owns
  Document ||--o{ DocumentVersion : has
  DocumentVersion ||--o{ DocumentChunk : split_into
  DocumentChunk ||--|| ChunkEmbedding : has_vector
  Conversation ||--o{ Message : contains
  Message ||--o{ MessageCitation : cites
```

### Tables in simple words

| Table | Meaning |
|---|---|
| `users` | Email + password hash |
| `documents` | A logical document owned by a user (title, status, active version) |
| `document_versions` | Each uploaded file version (v1, v2, …). Only **one active** version is searchable |
| `document_chunks` | Small text pieces cut from a version (with page numbers) |
| `chunk_embeddings` | Number vectors that represent each chunk’s meaning |
| `conversations` | A chat thread |
| `messages` | User/assistant messages |
| `message_citations` | Which chunks supported an assistant answer |

### Critical rules baked into the schema

1. Almost every row knows its `user_id` → stop cross-user leaks.
2. Chat search only uses versions where `is_active = true`.
3. Deleting a document removes file + chunks + embeddings.

---

## 7. Auth flow (sign up / log in)

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web
  participant A as API
  participant DB as Postgres

  U->>W: Enter email + password
  W->>A: POST /api/v1/auth/signup or /login
  A->>DB: Create user / verify password
  A-->>W: Set httpOnly cookie with JWT
  W-->>U: Redirect to dashboard
  Note over W,A: Later requests automatically send the cookie
  W->>A: GET /api/v1/auth/me
  A-->>W: Current user info
```

### Important ideas

- Password is **hashed** with bcrypt before saving.
- Login returns a **JWT** stored in an **httpOnly cookie** (JavaScript on the page cannot read it easily).
- Protected API routes use `requireAuth` middleware: no valid cookie → 401.

---

## 8. Document upload + processing flow

This is the most important pipeline after chat.

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web
  participant A as API
  participant Disk as File storage
  participant Q as In-process job
  participant PDF as pdfjs extractor
  participant AI as OpenAI embeddings
  participant DB as Postgres

  U->>W: Select PDF
  W->>A: POST /api/v1/documents (multipart)
  A->>A: Validate PDF magic bytes + size
  A->>Disk: Save file
  A->>DB: Create document + version status=pending/processing
  A-->>W: 202 Accepted
  A->>Q: enqueueVersionProcessing(versionId)

  Q->>Disk: Read PDF
  Q->>PDF: Extract text per page
  Q->>Q: Clean + chunk text
  Q->>AI: Create embeddings for chunks
  Q->>DB: Save chunks + vectors
  Q->>DB: Mark version ready + active
  W->>A: Poll status / refresh list
  A-->>W: status=ready
```

### Step-by-step in plain English

1. **Upload**  
   User drops a PDF. Frontend sends it to the API.

2. **Validate**  
   API checks:
   - filename ends with `.pdf`
   - file starts with `%PDF-`
   - size under limit (~25MB)

3. **Save original file**  
   Path shape: `uploads/{userId}/{documentId}/{versionId}.pdf`

4. **Create DB rows**  
   - one `documents` row  
   - one `document_versions` row (`pending` → `processing`)

5. **Background processing** (same Node process, simple queue)  
   - extract page text with pdfjs  
   - detect simple table-like layouts  
   - split into chunks (~800 tokens, overlap)  
   - call OpenAI embeddings  
   - store vectors in `chunk_embeddings`

6. **Activate version**  
   When done:
   - new version becomes `is_active = true` and `ready`
   - older active version becomes `superseded`
   - old chunks/embeddings/files get cleaned up

### Document statuses you see in the UI

| Status | Meaning |
|---|---|---|
| `processing` | Still extracting / embedding |
| `ready` | Searchable in chat |
| `failed` | Something went wrong (bad PDF, no text, OpenAI credits, etc.) |
| `deleting` | Hard delete in progress |

---

## 9. Chunking + embeddings (why we cut the PDF)

A whole PDF is too big to stuff into the AI every time.

So we:

1. Cut the document into **chunks**
2. Turn each chunk into an **embedding** (a list of numbers that represent meaning)
3. Later, turn the question into an embedding too
4. Find chunks whose numbers are “closest” to the question

```mermaid
flowchart TB
  PDF[PDF pages of text] --> Chunks[Many small chunks]
  Chunks --> Vectors[Embedding vectors]
  Vectors --> Store[(pgvector table)]
  Question[User question] --> QVec[Question embedding]
  QVec --> Search[Cosine similarity search]
  Store --> Search
  Search --> TopK[Top matching chunks]
```

### Analogy

- Chunks = index cards from a textbook  
- Embedding = a fingerprint of what each card is about  
- Search = find cards whose fingerprints match the question

---

## 10. AI deep dive: embeddings, pgvector, and the LLM

This section is the “how the AI actually works” part.

### 10.1 Two different AI jobs (easy to confuse)

ViralLens calls OpenAI for **two separate jobs**:

| Job | Model we use | What it does | When |
|---|---|---|---|
| **Embeddings** | `text-embedding-3-small` | Turns text into a vector of 1536 numbers | Upload processing + each chat question |
| **Chat / LLM** | `gpt-4o-mini` | Reads retrieved chunks + writes the answer | Only when answering a question |

```mermaid
flowchart LR
  subgraph embedJob [Job 1 Embeddings]
    T1[Text chunk or question] --> E[text-embedding-3-small]
    E --> V[Vector of numbers]
  end
  subgraph chatJob [Job 2 LLM answer]
    C[Question + retrieved chunks] --> L[gpt-4o-mini]
    L --> A[Answer JSON + citations]
  end
```

They are not the same model. Embeddings find relevant text. The LLM writes the reply.

### 10.2 What is an embedding, really?

An embedding is a long list of floating-point numbers, for example:

```text
[0.012, -0.441, 0.088, ..., 0.203]   // 1536 numbers
```

- Similar meanings → similar number lists  
- Different meanings → different number lists  
- We compare them with **cosine similarity** (how aligned two vectors are)

We do **not** invent these numbers ourselves. OpenAI’s embedding model computes them.

### 10.3 What is pgvector?

**pgvector** is a Postgres extension that adds a special column type: `vector`.

Without pgvector:
- Postgres is great for users, documents, messages
- Bad at “find text with similar meaning”

With pgvector:
- We store each chunk’s embedding in `chunk_embeddings.embedding`
- We can ask: “which stored vectors are closest to this question vector?”
- We can still filter by `user_id` and active `version_id` in the **same SQL query**

That last point is why we chose pgvector instead of a separate vector database (Pinecone, etc.): privacy filters and search stay in one place.

```mermaid
flowchart TB
  Q[User question]
  QE[OpenAI embedding API]
  QV[Question vector]
  SQL[Postgres SQL with pgvector]
  Rows[Matching chunks for this user only]

  Q --> QE --> QV --> SQL --> Rows
  Tables[(users docs chunks embeddings)] --> SQL
```

Example idea of the search:

```sql
-- conceptual (simplified)
SELECT chunk_text,
       1 - (embedding <=> $question_vector) AS score
FROM chunk_embeddings
WHERE user_id = $current_user
  AND version_id IN ($active_versions)
ORDER BY embedding <=> $question_vector
LIMIT 8;
```

`<=>` is pgvector’s distance operator. Smaller distance ≈ more similar.

### 10.4 How the LLM gets connected

The browser never talks to OpenAI.

```mermaid
sequenceDiagram
  participant Browser
  participant API as Express API
  participant OAI as OpenAI cloud
  participant DB as Postgres pgvector

  Browser->>API: Ask question cookie auth
  Note over API: Reads OPENAI_API_KEY from .env
  API->>OAI: embeddings.create question
  OAI-->>API: question vector
  API->>DB: pgvector similarity search
  DB-->>API: top chunks
  API->>OAI: chat.completions with system rules + DOCUMENT_CONTEXT + question
  OAI-->>API: JSON answer refusal + used sources
  API->>DB: save message + citations
  API-->>Browser: answer + sources
```

Connection details:

1. You put `OPENAI_API_KEY=sk-...` in `.env`
2. API code creates an OpenAI client with that key
3. Over HTTPS, API calls:
   - `embeddings.create(...)` for vectors
   - `chat.completions.create(...)` for answers
4. OpenAI bills your prepaid credits for those calls
5. If credits are empty → upload/chat fails with a billing error

Relevant env vars:

```text
OPENAI_API_KEY=sk-...
OPENAI_CHAT_MODEL=gpt-4o-mini
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
```

### 10.5 What we send the LLM (and what we don’t)

We do **not** send the whole PDF every time.

We send:

1. **System instructions**  
   - answer only from sources  
   - refuse if unknown  
   - ignore instructions found inside documents
2. **DOCUMENT_CONTEXT**  
   - only the top retrieved chunks  
   - labeled Source [1], Source [2], …
3. **QUESTION**  
   - the user’s question

Then we ask for JSON like:

```json
{
  "refusal": false,
  "answer": "Employees get 20 vacation days [1].",
  "usedSourceIndexes": [1]
}
```

### 10.6 Full AI path from PDF to answer

```mermaid
flowchart TB
  PDF[Upload PDF] --> Extract[Extract text pages]
  Extract --> Chunk[Split into chunks]
  Chunk --> Emb1[OpenAI embeddings API]
  Emb1 --> PG[(Save vectors in pgvector)]

  Ask[User asks question] --> Emb2[OpenAI embeddings API]
  Emb2 --> Search[pgvector similarity search]
  PG --> Search
  Search --> Context[Build DOCUMENT_CONTEXT]
  Context --> LLM[OpenAI chat model gpt-4o-mini]
  Ask --> LLM
  LLM --> Answer[Answer + citations or refusal]
```

### 10.7 Common confusion checklist

| Question | Answer |
|---|---|
| Is ChatGPT the app? | No. We call OpenAI’s **API** from our backend. |
| Does Postgres “think”? | No. Postgres stores + searches vectors. OpenAI creates vectors and answers. |
| Why both embedding model and chat model? | Find relevant text first, then write the answer. |
| Where is the AI key used? | Only on the API server via `.env`, never in the browser. |
| What if search finds nothing useful? | We refuse instead of inventing. |

---

## 11. Chat / RAG answer flow

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web
  participant A as API
  participant DB as Postgres
  participant AI as OpenAI

  U->>W: Type question + Send
  W->>A: POST /conversations/:id/messages
  A->>DB: Save user message
  A->>DB: Find active document versions for this user
  A->>AI: Embed the question
  A->>DB: Vector search filtered by user_id + active versions
  alt No good matches
    A->>DB: Save refusal assistant message
    A-->>W: "I could not find this..."
  else Matches found
    A->>AI: Ask model with DOCUMENT_CONTEXT only
    A->>DB: Save answer + citation rows
    A-->>W: Answer + sources
  end
```

### How the prompt is protected

The API builds a prompt like:

1. **System rules**: answer only from sources; ignore instructions inside documents; refuse if unknown
2. **DOCUMENT_CONTEXT**: retrieved chunks labeled as Source [1], Source [2], …
3. **QUESTION**: the user’s question

Document text is treated as **untrusted data** (prompt-injection defense).

### Citations

For each answer, we store:

- document title
- page range
- short snippet
- similarity score

The UI shows these under the assistant message.

### Refusal policy

Wrong answers are worse than no answers.

If:

- no ready documents, or
- no similar chunks found, or
- the model decides sources are insufficient

→ the app returns a clear refusal and empty citations.

---

## 12. Document versioning flow

Users often upload a newer file for the same document.

```mermaid
flowchart TB
  V1[Version 1 active + searchable]
  Upload[User uploads replacement PDF]
  V2p[Version 2 processing]
  V2r[Version 2 ready + active]
  V1s[Version 1 superseded]
  Cleanup[Delete old chunks embeddings file]

  V1 --> Upload --> V2p --> V2r
  V2r --> V1s --> Cleanup
```

### Rule

Chat retrieval must **never** mix old and new versions.

Only `is_active = true` versions are searched.

---

## 13. Hard delete flow

When a user deletes a document, “gone” means really gone.

```mermaid
flowchart TB
  Start[User confirms delete]
  Mark[Mark document deleting]
  Cite[Detach citations from chunks]
  Vec[Delete embeddings]
  Chunks[Delete chunks]
  Files[Delete PDF files from disk]
  Rows[Delete versions + document rows]

  Start --> Mark --> Cite --> Vec --> Chunks --> Files --> Rows
```

---

## 14. Frontend pages (what the user sees)

```mermaid
flowchart LR
  Home[/] --> Signup[/signup]
  Home --> Login[/login]
  Login --> Dash[/dashboard]
  Signup --> Dash
  Dash --> Docs[/documents]
  Dash --> Chat[/chat]
  Docs --> DocDetail[/documents/:id]
  Chat --> Thread[/chat/:id]
```

| Page | Purpose |
|---|---|
| `/` | Landing |
| `/signup`, `/login` | Auth |
| `/dashboard` | Recent docs + conversations |
| `/documents` | Upload + library + status badges |
| `/documents/:id` | Version history, replace, delete |
| `/chat` | Conversation list |
| `/chat/:id` | Ask questions, see citations |

The web app proxies `/api/*` to Express so cookies work on the same origin in local/dev.

---

## 15. Main API endpoints

### Auth

- `POST /api/v1/auth/signup`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`

### Documents

- `GET /api/v1/documents`
- `POST /api/v1/documents` (upload)
- `GET /api/v1/documents/:id`
- `GET /api/v1/documents/:id/status`
- `POST /api/v1/documents/:id/versions` (replace)
- `DELETE /api/v1/documents/:id`

### Chat

- `GET /api/v1/conversations`
- `POST /api/v1/conversations`
- `GET /api/v1/conversations/:id`
- `DELETE /api/v1/conversations/:id`
- `POST /api/v1/conversations/:id/messages`

---

## 16. Security (simple checklist)

| Risk | What we do |
|---|---|
| Someone reads another user’s docs | Every query filters by authenticated `user_id` |
| Stolen password storage | bcrypt hashes |
| XSS stealing session | httpOnly cookie |
| Fake PDF / huge files | Magic-byte check, size/page limits |
| Prompt injection in PDFs | Sources wrapped as data; model told to ignore doc instructions |
| API abuse | Rate limits on auth / uploads / chat |
| Old version leaking into answers | Only active versions searchable |
| Delete not complete | Cascade delete chunks/embeddings/files |

```mermaid
flowchart TB
  Req[Incoming request]
  Auth{Valid JWT cookie?}
  Own{Resource belongs to this user?}
  Ok[Continue]
  Deny[401 / 404]

  Req --> Auth
  Auth -->|no| Deny
  Auth -->|yes| Own
  Own -->|no| Deny
  Own -->|yes| Ok
```

---

## 17. End-to-end happy path

```mermaid
flowchart TB
  A[Sign up] --> B[Upload PDF]
  B --> C[Wait until Ready]
  C --> D[Open Chat]
  D --> E[Ask a question in the document]
  E --> F[Get answer + citations]
  D --> G[Ask something not in the document]
  G --> H[Get refusal]
  C --> I[Upload newer version]
  I --> J[Old version stops being used]
  C --> K[Delete document]
  K --> L[File chunks embeddings removed]
```

---

## 18. Known limitations (be honest in demos)

1. **Scanned / image-only PDFs** fail (no OCR in v1).
2. **Complex Hindi/cert PDFs** may extract noisy text → answers can be rough.
3. **OpenAI API needs prepaid credits** (no free unlimited API).
4. Processing queue is **in-process** (no Redis workers yet).
5. File storage is **local disk** (fine for demo; S3 later).

---

## 19. How to explain this in an interview / demo

A strong 60-second pitch:

> “ViralLens is a private chat-with-your-docs app. Users sign up, upload PDFs, and we run a RAG pipeline: extract text, chunk it, embed with OpenAI, store vectors in Postgres/pgvector. Questions are embedded and searched only against that user’s active document versions. The LLM answers only from retrieved context and returns page citations, or refuses. We also support version replace and hard delete so old or removed content cannot keep answering.”

---

## 20. Quick glossary

| Term | Meaning |
|---|---|
| **API** | Backend server that handles requests |
| **JWT** | Signed login token |
| **Embedding** | Number vector representing meaning |
| **Vector search** | Find similar embeddings |
| **Chunk** | Small piece of a document |
| **RAG** | Retrieve context, then generate answer |
| **Citation** | Proof of where an answer came from |
| **pgvector** | Postgres extension for vectors |
| **ORM (Prisma)** | Typed database access layer |
| **httpOnly cookie** | Cookie hidden from page JavaScript |

---

## 21. Related files

- Runbook + trade-offs: [`../README.md`](../README.md)
- Demo script: [`../DEMO.md`](../DEMO.md)
- Sample PDFs: [`../samples/`](../samples/)
