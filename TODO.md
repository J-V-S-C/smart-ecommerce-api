# TODO

- [x] Add the `Product.price` getter and pass `product.price` to `Buyer.decreaseBalance`.
- [x] Align product PATCH with domain methods and immutable `sellerId`.
- [x] Adapt the in-memory repositories to the current domain when rewriting tests.
- [x] Fix seller product associations for the required one-to-many relation; prevent orphaning products or taking another seller's products.
- [x] Parse and validate `PORT` as a number from 1 to 65535; restore the missing port-config module.
- [x] Cover current domain/services, transaction dependency, mappers and controllers with unit tests.
- [x] Complete unit-suite validation after restoring port configuration and running HTTP socket tests in a permitted environment.
- [x] Verify current-schema PostgreSQL tests for migrations, structured search, transaction rollback, and concurrent purchases against a disposable test database.
- [ ] Add deterministic PostgreSQL tests for retry exhaustion after repeated serialization conflicts; unit tests already cover simulated retry behavior.
- [ ] Add purchase idempotency: repeated keys return the same order without charging twice; changed payloads return 409.
- [ ] Add authentication and ownership checks for purchases, orders and seller operations.
- [x] Prevent public balance changes through buyer PATCH.
- [ ] Return 400 for malformed JSON and 409 for database uniqueness/reference conflicts.

## Catalog search and AI

- [x] Verify structured search fields (`name`, `brand`, `description`, `category`) independently and in combination through the shared schema, HTTP controller, and AI tool execution; keep broad `query` separate.
- [x] Verify relevance is always primary, price/name only order equally relevant products, and limits apply after filtering and ranking; include cheap misleading accessories, other brands, drafts, missing features, prefixes, and connector words.
- [x] Verify shopping scenarios through both repository adapters and actual PostgreSQL/API integration tests.
- [ ] Evaluate real model extraction using a labeled set of English and non-English shopping requests. Required brands, features, categories, ordering, and limits must be preserved as English structured arguments without translating brand/model identifiers. Mocked responses do not satisfy this item.
- [ ] Evaluate relevance on a held-out catalog/query set with human-labeled expected and unrelated results. Agree on top-result precision and recall acceptance thresholds, then tune field weights and any exclusion threshold against those results.
- [ ] Add storefront search controls, reset behavior, and empty-result recovery for US-007; verify them through the UI before marking the whole story complete.
- [ ] Move search filtering/ranking/limits into indexed PostgreSQL queries when addressing catalog scale. Preserve the repository behavior scenarios and measure query latency and memory with a representative catalog; the current adapter loads published products into memory.

## Internationalization

- [ ] Implement presentation internationalization with locale selection, translated UI strings, and English fallback. Keep catalog source content in English and brand/model identifiers unchanged; test locale switching and missing translations.
- [ ] Define localized catalog content and its translation workflow separately from UI strings. Test translated product presentation against the canonical English records and ensure search continues to use English terms.

## Validation infrastructure

- [x] Separate staged pre-commit checks from CI quality/security checks and release validation. Keep PostgreSQL, image builds, and container scans out of pre-commit and ordinary development PRs.
- [x] Verify staged snapshot isolation and restoration, syntax rejection, synthetic-secret rejection, and deleted-module rejection in a temporary Git fixture. The measured valid hook run took 11.62 seconds on the current machine.
- [x] Run CI quality and security independently; use immutable action/image references and repeat mandatory checks server-side.
- [x] Add source scanning and verify it rejects a synthetic command-injection example. The initial managed pack missed this case; a pinned upstream rule covers it. No hand-written detection rules were introduced.
- [ ] Publish and execute the workflows on GitHub, confirm reported check names, and activate the reviewed main-protection policy. Main currently has no effective protection rules; the policy file is a proposal, not active enforcement.

## Security follow-up

- [ ] Resolve or formally disposition high/critical Trivy findings in the official Node base and shipped dependency inventory. The refreshed Node 24/Debian 12 image still fails the release policy; no findings were waived or hidden. Review vendor applicability and reachability before proposing exceptions, and require an approver and expiry. Debian's [CVE-2023-45853 notes](https://security-tracker.debian.org/tracker/CVE-2023-45853) distinguish the unbuilt MiniZip code from the shipped zlib binary; this evidence needs explicit triage rather than a blanket ignore-unfixed flag.
- [ ] Resolve the two moderate `glob` and `minimatch` advisories in OpenTelemetry's GCP detector dependency chain through compatible upstream upgrades. The dependency audit blocks high/critical findings and continues to report these moderate findings.
- [ ] Remove the scoped `@prisma/config>effect` override when Prisma supplies a patched version directly; require dependency, Prisma, and release validation to pass after removal.

Current evidence: 148 unit tests and 9 PostgreSQL tests passed. Source scanning
reported no project findings and blocked the injection probe. Hook failure and
work-restoration scenarios passed. Release validation failed at the mandatory
container scan, before unsafe image startup, smoke tests, or artifact export.
This is not a production-ready release; scanner findings remain unresolved.

## Continuous delivery

- [x] Make release validation a dependent main-PR/merge-queue gate instead of repeating the full CI workload in a manual packaging workflow.
- [ ] Re-verify successful artifact export after the container policy passes, then verify GitHub-hosted upload/download. Existing export code preserves the exact tested image IDs and checksums.
- [ ] Choose the deployment target and registry before implementing deployment. Define required architectures, environment approval, secrets, immutable artifact promotion, migration sequencing/recovery, host verification, health checks, and rollback.
