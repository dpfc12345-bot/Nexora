---
name: Development restart port conflicts
description: Managed restarts can leave older Metro or tsx server processes holding their ports
---

Inspect startup logs after an Expo restart instead of trusting readiness alone.

**Why:** A prior Metro process survived a managed restart and kept the expected port. The new process waited on an interactive “Use another port?” prompt even though the workflow tool reported success. The API's tsx watcher and server child can survive in the same way, leaving a new watcher running after its child fails with EADDRINUSE.

**How to apply:** Inspect process arguments and parent IDs to identify stale processes for the exact service. Terminate only verified stale watcher/server processes, then restart the existing managed workflow once and check fresh startup logs. Do not accept another port, kill unrelated Node processes, or change artifact routing to hide the conflict.
