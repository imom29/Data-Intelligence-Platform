# Apicem Technical Documentation

## 1. Overview

Apicem is an AI-assisted analytics application that lets users upload CSV datasets and query them in natural language. The system translates user intent into SQL, validates it, executes it on DuckDB, and returns both tabular results and concise textual insights.

The implementation follows a full-stack architecture:

- Frontend: React + TypeScript (Vite)
- Backend: FastAPI (Python)
- Query execution: DuckDB
- Metadata and logging: SQLite
- AI layer: OpenAI chat completions for SQL generation and insight text
- SQL safety/validation: `sqlglot`

The project is designed to optimize for rapid prototyping, strong user feedback loops, and practical guardrails against invalid AI-generated SQL.

---

## 2. Design Decisions

### 2.1 Backend-first API contract

The backend exposes explicit endpoints for upload, querying, retrieval, and logs (`/api/upload`, `/api/query`, `/api/query/{id}`, `/api/datasets`, `/api/logs`).

**Why this choice:**
- Keeps frontend implementation thin and deterministic.
- Provides reusable interfaces for other clients (CLI/mobile) in the future.
- Allows operational control (validation, retries, logging) to remain server-side.

### 2.2 SQL generation through constrained prompting

The AI service is instructed to return exactly one of:
1. A valid `SELECT` statement
2. `CLARIFY: <question>`
3. `CANNOT_ANSWER: <reason>`

**Why this choice:**
- Reduces ambiguity and parsing complexity.
- Gives product-level UX branches for unclear requests.
- Creates a predictable contract between LLM output and API behavior.

### 2.3 Multi-step safety path before execution

Before any query is run:
- SQL is checked for `SELECT`-only semantics.
- SQL is validated against known dataset schema references.
- Invalid SQL triggers correction retry (up to configured attempts).

**Why this choice:**
- AI output can hallucinate columns/tables.
- Safety checks are non-negotiable in any model-driven query system.
- Retry logic improves user success rate without immediate failure.

### 2.4 Dual-store data strategy (DuckDB + SQLite)

- DuckDB is used for analytical execution and CSV-backed table ingestion.
- SQLite stores dataset registry and query log metadata.

**Why this choice:**
- DuckDB is excellent for local analytical workloads and columnar scans.
- SQLite is lightweight and sufficient for metadata durability.
- Separation keeps operational records independent from analytical tables.

### 2.5 Frontend component decomposition

The UI is split into focused components such as `FileUpload`, `DatasetPicker`, `ChatInput`, `ResultCard`, `DataTable`, and `ChartPanel`.

**Why this choice:**
- Enhances readability and independent iteration speed.
- Reduces coupling between ingestion, querying, and visualization concerns.
- Keeps testability manageable as features expand.

---

## 3. Data Flow and Integration Points

### 3.1 Upload flow

1. User uploads CSV from the frontend.
2. Backend stores file temporarily and validates size/extension.
3. Backend ingests file into DuckDB table.
4. Backend extracts schema/sample rows and stores metadata in SQLite.
5. Frontend receives dataset identity + schema preview.

### 3.2 Query flow

1. User submits natural language question for a selected dataset.
2. Backend fetches schema + sample rows.
3. Backend calls LLM to generate SQL.
4. SQL is validated and potentially corrected.
5. DuckDB executes query.
6. Backend calls LLM for short insight generation from result rows.
7. Chart config is inferred and response returned to frontend.
8. Query event is persisted in SQLite logs.

### 3.3 Core integration points

- Frontend ⇄ Backend: REST JSON over HTTP.
- Backend ⇄ OpenAI: chat completion API.
- Backend ⇄ DuckDB: in-process SQL execution.
- Backend ⇄ SQLite: dataset/query metadata and traceability.

---

## 4. Trade-offs

### 4.1 Local embedded databases vs managed external DB

**Current choice:** DuckDB + SQLite in local process.

**Benefits:**
- Fast setup and low operational burden.
- Great for demos, local testing, and small team workflows.
- Minimal infrastructure dependencies.

**Trade-off:**
- Horizontal scalability is limited compared to cloud-native distributed stores.
- Requires additional architecture for high-concurrency production loads.

### 4.2 Tight prompt contract vs broader AI flexibility

**Current choice:** strict output formats (`SELECT`/`CLARIFY`/`CANNOT_ANSWER`).

**Benefits:**
- Predictable control flow.
- Easier failure handling and user messaging.
- Simplifies backend parsing logic.

**Trade-off:**
- Less expressive AI behavior in edge conversational scenarios.
- May need additional prompt templates for advanced analytics tasks.

### 4.3 Synchronous request model vs asynchronous jobs

**Current choice:** query requests processed synchronously.

**Benefits:**
- Straightforward user interaction.
- Easy to reason about end-to-end latency.

**Trade-off:**
- Long-running queries and LLM latency spikes can degrade UX.
- Future background job queues may be needed for larger datasets.

### 4.4 Chart auto-inference vs explicit visualization grammar

**Current choice:** inferred chart type from result shape.

**Benefits:**
- Fast path from answer to visualization.
- Minimal user configuration.

**Trade-off:**
- Automatic selection may not match user analytical intent every time.
- Manual chart controls are a likely next-step enhancement.

---

## 5. Scalability Considerations

### 5.1 Workload scaling strategy

For production-scale usage, a staged evolution is recommended:

1. **Stateless API scaling:** run multiple backend instances behind a load balancer.
2. **Externalized storage:** move metadata to managed Postgres; move file storage to object storage.
3. **Query isolation:** consider per-tenant DuckDB files or migration to warehouse engines for heavy concurrent workloads.
4. **Job queue introduction:** offload expensive query/insight paths to async workers.
5. **Response caching:** cache repeated NL query + dataset combinations.

### 5.2 AI cost and latency control

- Prompt minimization (schema subset and bounded sample rows).
- Deterministic settings to reduce retries.
- Timeout and graceful fallback messages.
- Potential model tiering (cheap model first, escalate only when needed).

### 5.3 Observability and operational readiness

Current query logs are sufficient for debugging and product iteration. For scale, add:
- Structured distributed tracing.
- Metrics dashboards (P50/P90/P99 latency, retry rate, failure rate).
- Alerting on AI timeout thresholds and SQL validation failure spikes.

---

## 6. Robustness and Failure Handling

The system already addresses major edge/failure classes:

- Invalid uploads are rejected early (file type and size checks).
- Empty queries are blocked with user-facing validation errors.
- Missing datasets return explicit `404` responses.
- LLM failures return `503` with graceful message.
- Validation failures prevent unsafe execution.
- Query execution errors are sanitized before user exposure.
- Uploaded files are cleaned up asynchronously using TTL-based deletion.

This provides a practical baseline for reliability without over-engineering the MVP.

---

## 7. Known Limitations

1. **No authentication/authorization:** suitable for controlled environments only.
2. **Single-process assumptions:** current architecture is optimized for local or low-scale deployments.
3. **CSV-only ingestion:** no connectors for Parquet, databases, or data lakes yet.
4. **Potential LLM inconsistency:** despite validation, semantic mismatches can still occur.
5. **Limited governance features:** no row-level security, no audit policy layer, no role model.
6. **No persistent caching layer:** repeated expensive queries may incur unnecessary AI/runtime cost.
7. **Chart inference limits:** auto-generated visualizations may need manual override for analyst-grade storytelling.

---

## 8. Conclusion

Apicem demonstrates a feasible real-world pattern for AI-powered analytics:
- A clear separation of concerns across UI, orchestration, validation, execution, and storage.
- A robust guardrail strategy around LLM-generated SQL.
- A codebase that is understandable, extensible, and aligned with iterative product development.

For an MVP submission, this architecture is strong on practicality and explainability. The next phase should prioritize multi-user security, production observability, and asynchronous scalability patterns.
