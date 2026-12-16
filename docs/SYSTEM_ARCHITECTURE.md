# System architecture

- Presentation: React, TanStack Router and role-specific campus surfaces.
- Application: TanStack server functions enforce institutional workflows.
- Domain: scheduling, occupancy and occurrence-based attendance rules.
- Data: Postgres in production and PGLite in preview through `src/lib/db.ts`.
- Integration: QR and sensor abstractions; physical hardware is not claimed as connected.

Attendance is authoritative in the database. Browser state is not used for authorization or attendance verification.
