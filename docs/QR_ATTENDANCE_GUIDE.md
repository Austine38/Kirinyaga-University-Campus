# QR attendance

Lecturers issue a random opaque 32-byte credential through a protected server function. Only a SHA-256 hash is stored. The credential expires after five minutes, is bound to an attendance session and becomes consumed on use.

Student identity is resolved from the authenticated account and institutional student row. Enrolment is verified server-side. Duplicate and replay attempts are rejected.
