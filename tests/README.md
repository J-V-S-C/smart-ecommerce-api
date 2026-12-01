# Backend test matrix

`tests/unit` contains application-only tests: domain, services, pure search and
in-memory repositories. They import no HTTP, Prisma, generated client or other
infrastructure. External provider calls are replaced with test doubles.
`tests/integration` contains every test involving HTTP or Prisma infrastructure,
including tests that mock those dependencies. Only its PostgreSQL scenarios use a
real database; the remaining cases do not prove database behavior.

Unit tests run before commits. CI adds the application coverage gate. Integration
and backend end-to-end scenarios share the integration suite and release stage.

| Business area    | Verified scenarios                                                                                                                                                         | Tests                                                                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts         | Required identity/profile fields, normalized names/emails, initial balances, invalid money, exact depletion, overflow, insufficient funds                                  | `unit/domain/commerce.spec.ts`                                                                                                                        |
| Credentials      | Minimum length, salted Argon2id hashes, verification, current-password requirement, failed-change immutability                                                             | `unit/domain/commerce.spec.ts`, `unit/services/seller.service.spec.ts`                                                                                |
| Profiles         | Partial updates, missing accounts, duplicate email, preservation of balances, credentials and associations; disappearance during writes                                    | `unit/services`, `integration/product.spec.ts`                                                                                                        |
| Deposits         | Positive integer amounts, cumulative/concurrent increments, missing accounts, overflow and persistence failures                                                            | `unit/services/failure-boundaries.spec.ts`, `integration/product.spec.ts`                                                                             |
| Products         | Required seller, immutable ownership, prices, stock, publication, partial updates, defensive image copies, invalid inputs and missing products                             | `unit/domain/commerce.spec.ts`, `unit/services/product.service.spec.ts`, `integration/http/product.controller.spec.ts`, `integration/product.spec.ts` |
| Search           | Separate fields, accents/case, English connectors, prefixes, whole-word brands, drafts, unrelated accessories, relevance before requested order, ties and limits           | `unit/product-search.spec.ts`, `integration/product-search.repositories.spec.ts`, `integration/product.spec.ts`                                       |
| Orders           | Required IDs/items, duplicate item quantities and ordering, immutable items, missing resources, wrong sellers, drafts, stock, balances, seller overflow and write failures | `unit/domain/commerce.spec.ts`, `unit/services/order.service.spec.ts`, `integration/product.spec.ts`                                                  |
| Transactions     | Real rollback after a later item fails, concurrent last-unit purchases without double charging, three forced serialization conflicts with unchanged stock                  | `integration/product.spec.ts`, `integration/prisma/transactions.spec.ts`                                                                              |
| Persistence      | Duplicate IDs/emails, defensive snapshots, missing updates, typed database errors, non-missing error propagation, association updates, historical migration preservation   | `unit/repositories.spec.ts`, `integration/prisma`, `integration/product.spec.ts`                                                                      |
| HTTP contracts   | Invalid IDs/payloads, create/read/list/update/delete, profile-field restrictions, safe errors, malformed JSON, duplicate emails, referenced record deletion                | `integration/http`, `integration/product.spec.ts`                                                                                                     |
| HTTP wiring      | Real routes and documented examples, documentation assets, publication actions, healthy/unhealthy database responses                                                       | `integration/http`                                                                                                                                    |
| AI boundary      | Validated separate tool fields, competing catalog, invalid/unknown arguments, missing key, wrong tool, provider failure, empty catalog, HTTP presentation                  | `unit/services/ai.service.spec.ts`, `integration/http/health-ai.spec.ts`                                                                              |
| Production image | Startup, health/docs, validation, account creation, publication, native password hashing and completed purchase                                                            | `../scripts/smoke-production.mjs`                                                                                                                     |

`fixtures/search-catalog.ts` creates controlled sample products shared by search
scenarios. It contains no production data and does not mock ranking behavior.

Coverage gates require all four metrics at 100% per included file. Unit coverage
includes `src/application/**/*.ts`. Combined coverage includes `src/**/*.ts`,
excluding generated code and the process/database-client bootstrap. Thresholds
also include source files not imported by tests. No coverage-ignore comments or
business-module exclusions are used. Container startup is verified separately.

The AI provider is simulated in automated tests: these prove tool validation and
execution, not real extraction quality. Real-provider evaluations and human-labeled
relevance evaluation remain tracked in `../TODO.md`. Authentication, purchase
idempotency, payment/webhook flows, frontend browser journeys and internationalization
are unfinished product requirements, not completed coverage. Source coverage cannot
prove requirements that have no implementation yet.
