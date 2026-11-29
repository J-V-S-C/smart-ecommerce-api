# TODO

- [x] Add the `Product.price` getter and pass `product.price` to `Buyer.decreaseBalance`.
- [x] Align product PATCH with domain methods and immutable `sellerId`.
- [x] Adapt the in-memory repositories to the current domain when rewriting tests.
- [x] Fix seller product associations for the required one-to-many relation; prevent orphaning products or taking another seller's products.
- [ ] Parse and validate `PORT` as a number from 1 to 65535; restore the missing port-config module.
- [ ] Rewrite unit tests for the current domain, transaction dependency, mappers and controllers.
- [ ] Update PostgreSQL integration tests for the current schema; cover migrations, rollback, conflict retries and concurrent purchases.
- [ ] Add purchase idempotency: repeated keys return the same order without charging twice; changed payloads return 409.
- [ ] Add authentication and ownership checks for purchases, orders and seller operations.
- [x] Prevent public balance changes through buyer PATCH.
- [ ] Return 400 for malformed JSON and 409 for database uniqueness/reference conflicts.
