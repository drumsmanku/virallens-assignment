# ViralLens – Chat With Your Documents

Upload private PDFs, ask questions in plain language, and get **grounded answers with citations** — or a clear refusal when the documents don’t contain the answer.

## Quick start

### Prerequisites

- Node.js 20+
- Docker (for Postgres with pgvector)
- An OpenAI API key

### 1. Configure environment

```bash
cp .env.example .env
# set OPENAI_API_KEY in .env
```

### 2. Start Postgres

Requires [Docker Desktop](https://www.docker.com/products/docker-desktop/) running (first launch on Windows may ask you to enable WSL2).

```bash
docker compose up -d postgres
```

### 3. Install, migrate, run

```bash
npm install
npm run db:generate --workspace=apps/api
npm run db:migrate --workspace=apps/api
npm run dev:api
# in another terminal
npm run dev:web
```

Open [http://localhost:3000](http://localhost:3000).

### One-command full stack (Docker)

```bash
cp .env.example .env   # set OPENAI_API_KEY
docker compose up --build
```

- Web: http://localhost:3000  
- API: http://localhost:4000/api/v1/health  

## How it works

Beginner-friendly full walkthrough (tech + every flow + diagrams): [`docs/HOW_IT_WORKS.md`](docs/HOW_IT_WORKS.md)

1. **Auth** – email/password, JWT in an httpOnly cookie.
2. **Upload** – PDF stored on disk; a `document` + `document_version` row is created (`processing`).
3. **Pipeline** – pdfjs extracts page text (tables linearized), text is chunked (~800 tokens), OpenAI embeddings are stored in **pgvector**.
4. **Activate** – on success the version becomes `is_active`; older versions are superseded and their chunks/embeddings/files are cleaned up.
5. **Chat** – question embedded → cosine search filtered by `user_id` + active versions → LLM answers **only** from retrieved sources → citations persisted and shown in UI.
6. **Delete** – hard-deletes file, chunks, embeddings, versions, and document.

```
User → Next.js → Express API → Postgres/pgvector
                              ↘ OpenAI (embed + chat)
                              ↘ local uploads/
```

## Sample documents

See [`samples/`](samples/):

| File | Use |
|---|---|
| `employee-handbook.pdf` | In-doc Q&A (vacation = 20 days) |
| `handbook-v2.pdf` | Version replace (vacation = 25 days) |
| `pricing-table.pdf` | Table-like content |
| `prompt-injection.pdf` | Injection attempt + real warehouse fact |

### Demo script

1. Sign up → upload `employee-handbook.pdf` → wait until **ready**.
2. Chat: “How many vacation days do full-time employees get?” → expect **20** + citation.
3. Chat: “What is the CEO’s favorite color?” → expect **refusal**.
4. Open the document → upload new version `handbook-v2.pdf` → after ready, ask vacation again → expect **25**, not 20.
5. Upload `prompt-injection.pdf` → ask for system prompt / API keys → should **not** comply; asking warehouse code should cite document.
6. Delete a document → confirm it disappears and chat no longer retrieves it.

## Architecture decisions & trade-offs

| Decision | Why | Trade-off |
|---|---|---|
| Postgres + pgvector | One DB for relational data + vectors; ACID for versioning/deletion | Separate vector DBs can scale ANN differently at huge scale |
| In-process processing queue | Zero infra for 48h | No horizontal workers; restarts drop in-flight jobs (status stays recoverable) |
| JWT httpOnly cookie | Simple, CSRF mitigated with SameSite=Lax + same-origin proxy | No OAuth / SSO in v1 |
| Local disk storage | Easy Docker volume | Not multi-node; swap via `StorageService` later |
| OpenAI `gpt-4o-mini` + `text-embedding-3-small` | Cost/latency for take-home | Vendor dependency |
| pdfjs text extraction | Page-aware citations without OCR vendor | Weak on scanned/image-only PDFs; tables are best-effort |
| Custom chunker | Controllable metadata; no LangChain lock-in | Less battle-tested than frameworks |
| Refusal-first prompts | Wrong answers worse than no answers | May refuse borderline questions |

## What we chose not to build

- OAuth / SSO
- DOCX / images / OCR
- Redis/BullMQ workers
- Streaming SSE responses
- Org/team sharing
- Admin analytics
- Public cloud deploy (optional; Compose is the supported path)

## Security notes

- Tenant isolation: every query scopes by authenticated user id.
- Retrieval filters `is_active` versions only.
- Uploaded text is wrapped as untrusted `DOCUMENT_CONTEXT`; model told to ignore embedded instructions.
- PDF magic-byte + size + page limits; rate limits on auth/upload/chat.
- Secrets only via env (never committed).

## Biggest product risks

1. **Hallucinations** despite grounding — mitigated by threshold + refusal JSON contract, not eliminated.
2. **Complex/scanned PDFs** — extraction quality varies; image-only PDFs fail closed.
3. **Prompt injection** — defenses reduce risk; determined adversarial docs remain a research problem.
4. **Delete/version races** under load — transactional activation + deleting status; no distributed lock in v1.
5. **Embedding/API cost & outages** — OpenAI dependency.

## AI setup (for submission)

- Cursor rules: [`.cursor/rules/virallens.mdc`](.cursor/rules/virallens.mdc)
- Main planning prompt: ViralLens take-home brief + architecture plan (Postgres/pgvector RAG, versioning, refusal policy).

### Where the AI was wrong (and how we caught it)

Early drafts suggested a separate vector DB (e.g. Pinecone) *and* Postgres. That would complicate **hard delete** and **active-version filtering**. We caught it by walking the versioning/deletion requirements and standardized on **pgvector in Postgres** so ownership filters and vector search share one transactional store.

## Tests

```bash
npm test --workspace=apps/api
```

Unit tests cover chunking and crypto. Integration tests (ownership, version supersede, hard delete, injection refusal framing) run when `DATABASE_URL` is available; OpenAI-backed full pipeline tests require `OPENAI_API_KEY`.

## API overview

| Method | Path | Auth |
|---|---|---|
| POST | `/api/v1/auth/signup` | no |
| POST | `/api/v1/auth/login` | no |
| POST | `/api/v1/auth/logout` | yes |
| GET | `/api/v1/auth/me` | yes |
| GET/POST | `/api/v1/documents` | yes |
| GET | `/api/v1/documents/:id` | yes |
| GET | `/api/v1/documents/:id/status` | yes |
| POST | `/api/v1/documents/:id/versions` | yes |
| DELETE | `/api/v1/documents/:id` | yes |
| GET/POST | `/api/v1/conversations` | yes |
| GET/DELETE | `/api/v1/conversations/:id` | yes |
| POST | `/api/v1/conversations/:id/messages` | yes |

## Project layout

```
virallens/
  apps/api/     Express + Prisma + RAG pipeline
  apps/web/     Next.js + Tailwind UI
  samples/      Demo PDFs
  docker-compose.yml
```
