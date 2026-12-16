# Database schema

`migrations/0001_auth.sql` contains the Better Auth identity and session tables. `migrations/0002_ashmere.sql` contains institutions, academic periods, faculties, departments, programmes, cohorts, students, lecturers, enrolments, buildings, rooms, timetable occurrences, attendance sessions and records, QR credentials, occupancy readings, sensors, signing keys, signatures and audit events.

Repeated attendance is unique by `(occurrence_id, student_id)`, which distinguishes repeated weekly occurrences.
