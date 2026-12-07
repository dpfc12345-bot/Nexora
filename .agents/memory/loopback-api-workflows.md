---
name: Loopback API workflows
description: Why the private preview API needs a console workflow without a port readiness gate.
---

Keep the preview API bound to loopback and run it as a console workflow without `waitForPort`.

**Why:** Replit's workflow port readiness detection did not recognize the loopback-only listener, even though the server started successfully. Waiting for that port caused a timeout and stopped the healthy API. Exposing the API publicly just to satisfy detection would violate the project's private API constraint.

**How to apply:** Let the web artifact expose its own port, proxy API requests internally, and verify API readiness through an HTTP request instead of the workflow port gate.

Expo's browser preview must use a same-origin `/api` URL, not the web artifact's separate hostname.

**Why:** Credentialed browser requests to the sibling web hostname fail CORS and produce a misleading session-check error even when the API is healthy. Broad CORS allowances are unnecessary and do not solve third-party-cookie restrictions.

**How to apply:** Keep browser requests on the Expo origin with a preview-only loopback proxy. Native devices have no browser origin and use the configured API host. Preserve HttpOnly cookies; never work around this by storing a session token in JavaScript.
