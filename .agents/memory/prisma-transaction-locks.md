---
name: Prisma PostgreSQL lock queries
description: Driver-adapter return-type limitation when using transaction advisory locks
---

Prisma's PostgreSQL driver adapter cannot deserialize the `void` result returned directly by `pg_advisory_xact_lock`.

**Why:** A lock statement can acquire successfully in PostgreSQL yet fail as an unsupported native result type in the Prisma adapter, rolling back the transaction. Type checking does not detect this.

**How to apply:** Select a supported scalar from the lock function instead of returning its `void` column. Verify locking/concurrency paths with real Prisma/PostgreSQL integration tests, not only mocks.
