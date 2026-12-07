---
name: Turbo workflow environment
description: Passing server-only environment variables to API tasks in Replit workflows.
---

Turbo strict mode can filter configured environment variables out of a workflow even when the parent shell has them.

**Why:** The preview API started without its database URL and session secret although both were configured in the workspace shell. Restricting pass-through to API development tasks restored startup without exposing those variables to the client task.

**How to apply:** If an API starts from a shell but fails inside a Replit workflow with missing environment variables, inspect Turbo task environment filtering. Add only the required variables to the API-scoped pass-through instead of echoing values or allowlisting secrets globally.
