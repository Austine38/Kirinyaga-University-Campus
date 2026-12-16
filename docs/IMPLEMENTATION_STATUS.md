# Ashmere implementation status

The implementation is server-backed for identity, authorization, occupancy, attendance credentials and cryptographic signing.

| Feature | Status | Implementation summary | Verification |
|---|---|---|---|
| Better Auth and protected routes | IMPLEMENTED | Sign-in route, API route and auth middleware enabled | Requires live sign-in verification |
| Institutional database | IMPLEMENTED | Postgres/PGLite migrations cover institutions, academic structure, people, rooms, timetables, attendance, occupancy, signatures and audit | Migration requires runtime verification |
| Server role enforcement | IMPLEMENTED | Roles resolved from account_roles; first account bootstraps as administrator | Authorization tests remain |
| Campus dataset administration | IMPLEMENTED | Administrator manages institutional structure, facilities, rooms and sensor inventory; Registry manages lecturers, students, courses, enrolments and timetable. Authenticated CRUD requires one shared, expiring edit lease; changes are audited and foreign-key dependencies are protected. | Registry add/update/delete verified in preview; administrator flow and cross-role contention require separate role sessions |
| Secure attendance QR | IMPLEMENTED | 32-byte opaque token, SHA-256 storage, 5-minute expiry, consumed/revoked checks and server enrollment verification | Runtime test required |
| Actual occupancy | IMPLEMENTED | Separate manual/sensor/simulation reading table with capacity validation | Unit tests cover calculation |
| EAT campus clock | VERIFIED | Live clock and campus schedule state follow `Africa/Nairobi`; accelerated weekday simulation remains optional | Nairobi timezone unit tests passed; live browser preview confirmed |
| Digital signing | IMPLEMENTED | Server RSA key, content hash, RSA-SHA256 signature, verification and audit | Runtime test required |
| Audit trail | IMPLEMENTED | Important attendance, occupancy and signing operations persist audit events | Runtime test required |
| Dual room dashboard | IN PROGRESS | Scheduled cards preserved; actual readings are surfaced through server snapshot | Final browser verification required |
| Institutional administration | IMPLEMENTED | Role-scoped dataset CRUD, linked-record safeguards, audit events and an exclusive Admin/Registry edit lock | Preview CRUD and lock acquisition/release verified |
| Timetable conflict editing | IN PROGRESS | Dataset create/update checks room, lecturer and cohort overlaps; the Week preview still uses its separate local simulation model | Database conflict checks implemented; Week-to-database integration remains |
| Hardware IoT | NOT STARTED | Sensor registry and reading abstraction are designed in the schema; no external hardware | External device credentials unavailable |
| Validation gates | IN PROGRESS | Project test suite passes; changed-file lint passes. Typecheck still reports existing server snapshot/auth route issues. Production build is running. | 65 tests passed; typecheck/build status pending |

## Remaining limitations

- Real lecturer and student accounts must be linked to institutional lecturer/student rows by an administrator.
- OAuth providers and external sensor credentials require deployment configuration.
- A live database migration, browser sign-in and end-to-end QR workflow remain to be executed in a Node-enabled environment.
