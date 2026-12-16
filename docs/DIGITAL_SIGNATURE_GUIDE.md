# Digital signatures

The server creates an RSA signing key and stores the private key only in the server database. Signing canonicalises the complete attendance record, hashes it with SHA-256 and creates an RSA-SHA256 signature.

Verification rehashes the current record and verifies the stored signature and public key. Any changed signed content fails integrity verification. QR scanning is not represented as a signature.
