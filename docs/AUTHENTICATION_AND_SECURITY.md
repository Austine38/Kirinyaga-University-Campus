# Authentication and security

Better Auth handles password sign-in. New accounts can be created only when the submitted name exactly matches an active campus preset and the email matches it case-insensitively. Student and lecturer presets are managed in their directory lists; registry presets are managed in **Registry users**. Each person may register once, and email addresses must be unique.

The single administrator identity is reserved for the exact name `AUSTINE` and email `austine.admin@kyu.ac.ke`. The first account to sign up receives no special privileges; only this reserved identity receives the administrator role. Other accounts receive the role linked to their preset record. Federated sign-up is blocked so it cannot bypass the roster check.

Every campus server function uses auth middleware and resolves institutional roles server-side. Browser role selectors are not authoritative. Direct access is fail-closed unless the server resolves a permitted role.
