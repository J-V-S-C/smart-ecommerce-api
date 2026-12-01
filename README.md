# Commerce Copilot Backend

TypeScript and Express API for managing a product catalog, buyers, sellers, and
orders. PostgreSQL stores application data through Prisma. Gemini converts
natural-language shopping requests into catalog searches.

## Run with Docker

Copy `.env.example` to `.env` and configure `POSTGRES_USER`, `POSTGRES_PASSWORD`,
`POSTGRES_DB`, `DATABASE_URL`, and `PORT`. Use `db` as the database hostname in
`DATABASE_URL` and the same credentials as the `POSTGRES_*` values.

Run these commands from `backend`:

```bash
docker compose up --build -d
docker compose ps
```

Compose starts PostgreSQL, waits for database readiness, applies migrations, and
starts the API at `http://localhost:<PORT>`. `PORT` is required and must be an
integer from 1 to 65535. `GET /health` checks database connectivity.

After code or schema changes, rebuild with `docker compose up --build -d`.
Inspect startup and migration output with `docker compose logs migrate api`.
`docker compose down` stops the services while preserving the database volume.

## Local development

Configure `.env` with a local PostgreSQL `DATABASE_URL` and a valid `PORT`.
For a database running on the host, use `localhost` as the database hostname.

```bash
pnpm install
pnpm db:deploy
pnpm dev
```

`pnpm db:deploy` applies versioned migrations. Use `pnpm db:migrate` to create
migrations during schema development. For the Compose database, run migrations
through Compose because the hostname `db` resolves within its network.

## Architecture

- `src/application/domain`: entities, validation, credentials, and business rules.
- `src/application/services`: application operations and repository coordination.
- `src/application/repositories`: repository contracts and shared search logic.
- `src/infra/prisma`: PostgreSQL repositories, mappers, and transaction handling.
- `src/infra/http`: routes, controllers, response presenters, and OpenAPI schemas.
- `src/infra/composition`: application dependency wiring.

Internal imports use `@/` for `src/`. The production build compiles TypeScript to
`dist` and resolves import aliases with `tsc-alias`. Production runs the compiled
JavaScript with `node dist/server.js`.

Prisma generates its client in `src/generated/prisma`. Run `pnpm db:generate` to
regenerate it without changing the database.

## API

Swagger UI is served at `/docs` and the OpenAPI document at `/openapi.json`.
The UI and its assets are served locally. Its examples use fictional data;
create records to obtain valid IDs for subsequent operations.

| Resource | Path | Required creation fields |
| --- | --- | --- |
| Product | `/products` | `name`, `description`, `category`, `price`, `sellerId` |
| Buyer | `/buyers` | `name`, `email`, `password` |
| Seller | `/sellers` | `name`, `email`, `password` |
| Order | `/orders` | `buyer_id`, `seller_id`, `product_ids` |

All resources support creation, listing, and lookup by ID. Products, buyers, and
sellers also support partial updates and deletion. Orders are immutable.

Creation returns `201` with `{ "id": "..." }`; deletion returns `204`.
Invalid input returns `400`, missing records return `404`, and insufficient
balance returns `409` with code `INSUFFICIENT_BALANCE_ERROR`.
Unhandled internal errors and database reference conflicts return `500`.

### Products

Create a seller before creating products. Each product requires an existing
seller UUID; `sellerId` is immutable. Sellers cannot reassign products through
`product_ids`.

Products are created as drafts (`isPublished: false`). Optional fields include
`brand` (default `""`), `imageURLs` (default `[]`), and `stockQuantity` (default `0`).
Stock is a nonnegative integer up to 2147483647. Update publication through
`PATCH /products/:id` or the `/publish` and `/unpublish` PATCH endpoints.

Search returns published products. Listing and lookup by ID also return drafts
for administration. Orders require published products with sufficient stock.

### Product search

```text
GET /products/search?query=sunglasses
GET /products/search?name=mouse&brand=Logitech&description=wireless&category=peripherals&sortBy=price&limit=5
```

| Parameter | Behavior |
| --- | --- |
| `query` | Search terms across product name, brand, category, and description |
| `name` | Required words or prefixes in the product name |
| `brand` | Required complete words in the brand field |
| `description` | Required words or prefixes in the description |
| `category` | Required words or prefixes in the category |
| `sortBy` | Optional `name` or `price` ordering within equally relevant results |
| `sortOrder` | `asc` (default) or `desc` for the requested secondary ordering |
| `limit` | Optional maximum result count, from 1 to 100 |

Search ignores case, accents, and English connecting words such as `of`, `the`,
and `with`. Any meaningful query term can qualify a product; additional matches
increase its score. Exact words receive the full field weight, and prefixes of
at least three characters receive half. For example, `sung` matches `Sunglasses`.
Interior substrings do not match. Each distinct query term contributes its
strongest field match:

| Field | Weight |
| --- | --- |
| Name | 8 |
| Brand | 4 |
| Category | 3 |
| Description | 1 |

Every supplied name, brand, description, and category constraint must match its
own field. All meaningful terms in each constraint are required. Brand matching
uses complete words; the other fields also support prefixes. A brand mentioned
only in a description does not satisfy a brand constraint. Empty fields are
ignored; nonempty fields containing only punctuation or connecting words match
nothing. Unknown search parameters return `400`.

Relevance is always the primary ordering. Field constraints contribute their
weighted word matches; each broad query term contributes its strongest field
match. Requested price or name sorting orders products with equal relevance.
For example, a cheap receiver mentioning a mouse in its description ranks below
a mouse whose name matches, even with `sortBy=price`. This preserves product
relevance when requesting the cheapest result. Ties then use name ascending and
ID. Without search text, results use the requested ordering or name ascending.
Limits apply after eligibility and ordering; omitting `limit` returns all matches.

Catalog names, descriptions, and categories use English. Brand names and model
identifiers retain their original spelling. Direct search accepts English terms.
The AI search tool is instructed to interpret requests in other languages and
produce English query terms and categories.

### AI search

`POST /ai` accepts `{ "input": "..." }` and requires `GEMINI_API_KEY`.
The model calls `searchProducts` with separate `name`, `brand`, `description`,
and `category` constraints, optional broad `query` terms, and requested ordering
or limits. The same relevance rules apply to
AI and direct searches.

The response contains product names and formatted prices, for example
`[{ "name": "Mouse", "price": "$ 0.30" }]`. No matches return `[]`.

### Buyers, sellers, and orders

Emails are unique and passwords contain at least eight characters. Passwords are
stored as Argon2id hashes and excluded from responses. New accounts start with
zero balance. Buyer responses contain `id`, `name`, and `balance`.

Buyer updates accept `name` and `email`. Seller password changes require
`password` and `oldPassword`; the current password is verified before changes
are persisted. Routes do not enforce authentication or authorization.

Prices and balances are integer cents: `1000` represents 10.00. Prices must be
positive and balances nonnegative, with a maximum of 2147483647 cents.

Orders accept a nonempty array of product UUIDs in `product_ids`, preserving
order and repeated IDs. Creation transfers the total from buyer to seller and
reduces stock in one transaction. Records referenced by orders cannot be deleted.

## Database migrations

Apply migrations before starting a new build. Migrations preserve historical
orders and require valid seller references and account credentials. Existing
records must satisfy those prerequisites before the corresponding migrations
can complete. Monetary migrations preserve integer amounts as cents and reject
fractions or values outside the supported range.

Database reset commands erase data. Use them only with an explicitly disposable
database. Client generation does not apply migrations or reset data.

## Validation stages

Use Node.js 24, pnpm 10.33.0, and Docker with Compose 2.24.4 or newer. Run
`pnpm install --frozen-lockfile` to install dependencies and the Husky hook.

| Stage | Checks | Entry point |
| --- | --- | --- |
| Pre-commit | Staged formatting/lint, staged secrets, unit tests | `pnpm precommit` |
| CI quality | Full lint/format, workflow/shell lint, types, unit tests with coverage, compilation | `pnpm validate:ci` |
| CI security | Dependency audit, Semgrep source analysis, full-history secrets | `pnpm validate:security` |
| Release | PostgreSQL migrations/security/concurrency tests, production configuration/build, Trivy, compiled-image smoke test | `pnpm validate:release` |

`pnpm validate` runs the CI checks locally. `pnpm validate:full` adds release
validation. Run the relevant gates before delivery; release failures are not
cleared by passing unit tests. `pnpm format` applies formatting deliberately.

### Pre-commit

Husky runs lint-staged with `--hide-all`. Checks read the staged snapshot while
unstaged and untracked work is temporarily hidden and restored. They do not
format files, compile the application, start PostgreSQL, build images, query the
audit registry, or scan all Git history. Unit tests exercise only the application
layer and do not require Prisma client generation.

The secret check uses one cached, pinned Gitleaks container, so Docker must be
running. Its image is downloaded on first use. All unit tests run; HTTP and database integration tests
are reserved for release validation. CI repeats the mandatory checks because Git
hooks can be bypassed.

### Continuous integration

`.github/workflows/ci.yml` runs on PR updates, pushes to `development`/`main`, and
merge-queue candidates. Quality and source-security jobs run independently in
parallel. Superseded runs are cancelled. The quality job caches pnpm dependencies;
the security job audits the lockfile without installing application dependencies.

External actions use commit SHAs, and scanner/base images use digest references.
Semgrep uses the managed Node.js pack and a pinned upstream command-injection
rule. Scanner errors and findings fail the security job. The dependency policy
blocks high/critical advisories and reports lower severities.

### Release validation

For PRs targeting `main` and `main` merge-queue candidates, CI calls
`.github/workflows/cd.yml` only after both CI jobs pass. It validates the checked-out
merge candidate. Ordinary development PRs do not build release containers or run
PostgreSQL tests.

Release validation reuses production Compose with an isolated override, temporary
PostgreSQL storage, random localhost ports, and test-only configuration. Migration
and service tests run first. Images are built once and scanned with Trivy before
startup. Both runtime and migration images must pass; high/critical findings,
including unfixed findings, block progression. No image-vulnerability waivers are
configured. Any exception requires a scoped justification, approval, and expiry.

Smoke tests exercise the compiled image's health, docs, search validation, account
creation, publication, and purchase flow. Only after success are those same images
exported with metadata, revision, and SHA-256 checksums. GitHub retains release
artifacts for seven days. Test resources are removed on exit. Validation currently
covers Linux/amd64; another deployment architecture requires its own validation.

After downloading and extracting a successful release artifact:

```bash
sha256sum --check SHA256SUMS
docker image load --input images.tar.gz
```

Local release validation exports archives only when `RELEASE_DIR` is set.
Registry publishing and production deployment remain deferred until a target is
chosen; migration recovery, host verification, health checks, and rollback must
be defined for that target. No live Gemini calls are made during validation.

### Merge enforcement

Workflow files alone do not protect a branch. The proposed initial policy in
`.github/main-protection.json` requires `quality`, `security`, and
`release / release-validation` on `main`, with an up-to-date branch and enforcement
for administrators. Publish the workflows, confirm the check names in GitHub, and
apply the reviewed policy. Do not replace a stronger existing policy with this
initial template.

For an independently managed test database, set `TEST_DATABASE_URL` and run
`pnpm test:integration`. This command fails if no database is provided. Tests use
a private temporary schema; application databases and real environment files are
not used by release validation.

## Test suites and coverage

- `tests/unit`: application domain rules, services, in-memory repositories and
  pure search. Dependencies outside the application are replaced by test doubles;
  these tests import no HTTP or Prisma infrastructure and need no generated client,
  HTTP listener or PostgreSQL.
- `tests/integration/http`: controllers, presenters, middleware, configuration,
  real Express routing, documentation, health and AI response handling.
- `tests/integration/prisma`: Prisma mappers, repository errors and transaction
  adapters, including tests that substitute the database client with test doubles.
- `tests/integration/product-search.repositories.spec.ts`: search behavior shared
  by the in-memory and Prisma adapters, with a simulated Prisma client.
- `tests/integration/product.spec.ts`: real HTTP, Prisma, PostgreSQL, migrations,
  rollback, retry exhaustion, concurrent purchases and deposits.
- `tests/fixtures`: reusable sample data. The search catalog deliberately includes
  competing products and accessories so ranking assertions test realistic choices.
- `scripts/smoke-production.mjs`: essential purchase flow against the compiled image.

`pnpm test:coverage:unit` requires 100% statements, branches, functions and lines
per file in `src/application`. CI runs this gate. With an explicitly disposable
`TEST_DATABASE_URL`, `pnpm test:coverage` runs both suites and requires the same
coverage per file across backend source; release validation runs this combined gate
before building images. JSON and browsable HTML reports are written to `coverage/`.
The generated Prisma client, process entry point (`src/server.ts`) and environment
client bootstrap (`src/infra/prisma/client.ts`) are excluded. The production smoke
test validates startup separately. Missing database configuration fails the full
coverage command instead of skipping database tests.

See [the test matrix](tests/README.md) for business scenarios and remaining product
requirements. Coverage measures executed code; it does not establish completeness
of future requirements or real model accuracy.
