---
name: Loopback API workflows
description: Why the private preview API needs a console workflow without a port readiness gate.
---

Keep the preview API bound to loopback and run it as a console workflow without `waitForPort`.

**Why:** Replit's workflow port readiness detection did not recognize the loopback-only listener, even though the server started successfully. Waiting for that port caused a timeout and stopped the healthy API. Exposing the API publicly just to satisfy detection would violate the project's private API constraint.

**How to apply:** Let the web artifact expose its own port, proxy API requests internally, and verify API readiness through an HTTP request instead of the workflow port gate.
