import { createServerFn } from "@tanstack/react-start";
import {
  randomBytes,
  createHash,
  generateKeyPairSync,
  createSign,
  createVerify,
} from "node:crypto";
import { z } from "zod";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import {
  CAMPUS_DATASETS,
  campusDatasetsForRole,
  type CampusDatasetDefinition,
  type CampusDatasetField,
} from "@/lib/campus/datasets";
import { expectedCampusSignupEmail, signupEmailFormatLabel } from "@/lib/campus/signup-format";

type Role = "student" | "lecturer" | "registry" | "administrator";
type SerializableScalar = string | number | boolean | null;
type SerializableRow = Record<string, SerializableScalar>;

function serializeRow(row: Record<string, unknown>): SerializableRow {
  const serialized: SerializableRow = {};
  for (const [key, value] of Object.entries(row)) {
    if (value == null) serialized[key] = null;
    else if (value instanceof Date) serialized[key] = value.toISOString();
    else if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      serialized[key] = value;
    }
  }
  return serialized;
}

async function requireAdministrator(sql: Awaited<ReturnType<typeof getSql>>, userId: string) {
  const rows = await sql<{ role: Role }>`
    select role from account_roles where user_id = ${userId} limit 1
  `;
  if (rows[0]?.role !== "administrator") {
    throw new Error("Administrator authorisation required.");
  }
}

async function resolveRole(sql: Awaited<ReturnType<typeof getSql>>, userId: string) {
  const existing = await sql<{
    role: Role;
  }>`select role from account_roles where user_id = ${userId} limit 1`;
  if (existing[0]) return existing[0].role;
  await sql`
    insert into account_roles (user_id, role)
    values (${userId}, 'student')
    on conflict (user_id) do nothing
  `;
  // Re-read after insert so a concurrent role assignment wins over this
  // default instead of returning a role that was never persisted.
  const assigned = await sql<{ role: Role }>`
    select role from account_roles where user_id = ${userId} limit 1
  `;
  return assigned[0]?.role ?? "student";
}

async function audit(
  sql: Awaited<ReturnType<typeof getSql>>,
  actorUserId: string | null,
  action: string,
  targetType: string,
  targetId: string | null,
  context: Record<string, unknown>,
  outcome: "success" | "failure" = "success",
) {
  await sql`
    insert into audit_events (id, actor_user_id, action, target_type, target_id, operation_context, outcome)
    values (${randomBytes(16).toString("hex")}, ${actorUserId}, ${action}, ${targetType}, ${targetId},
      ${JSON.stringify(context)}::jsonb, ${outcome})
  `;
}

function requireDataEditorRole(role: Role): asserts role is "registry" | "administrator" {
  if (role !== "registry" && role !== "administrator") {
    throw new Error("Registry or administrator authorisation required.");
  }
}

async function getDataEditorRole(sql: Awaited<ReturnType<typeof getSql>>, userId: string) {
  const role = await resolveRole(sql, userId);
  requireDataEditorRole(role);
  return role;
}

function getManagedDataset(datasetId: string, role: "registry" | "administrator") {
  const dataset = CAMPUS_DATASETS.find((item) => item.id === datasetId);
  if (!dataset || (role !== "administrator" && dataset.owner !== role)) {
    throw new Error("This role cannot manage the selected campus dataset.");
  }
  return dataset;
}

function quoteIdentifier(identifier: string) {
  return `"${identifier.replace(/"/g, '""')}"`;
}

async function extendDataEditLease(
  sql: Awaited<ReturnType<typeof getSql>>,
  userId: string,
  role: "registry" | "administrator",
  leaseToken: string,
) {
  const rows = await sql.query<{ lock_id: string }>(
    `update campus_data_edit_locks
     set expires_at = now() + interval '2 minutes'
     where lock_id = 'global'
       and owner_user_id = $1
       and owner_role = $2
       and lease_token = $3
       and expires_at > now()
     returning lock_id`,
    [userId, role, leaseToken],
  );
  if (!rows[0]) {
    throw new Error("Your campus data edit lock expired. Reacquire the lock before saving.");
  }
}

function serializeDatasetValue(value: unknown, field: CampusDatasetField) {
  if (value === null || value === undefined) return "";
  if (field.kind === "json") {
    return typeof value === "string" ? value : JSON.stringify(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (field.kind === "date") return String(value).slice(0, 10);
  return String(value);
}

function parseDatasetValues(
  dataset: CampusDatasetDefinition,
  values: Record<string, string>,
  creating: boolean,
) {
  const allowedFields = new Set(dataset.fields.map((field) => field.key));
  const unknownFields = Object.keys(values).filter((key) => !allowedFields.has(key));
  if (unknownFields.length) {
    throw new Error(`Unsupported fields: ${unknownFields.join(", ")}.`);
  }

  const parsed: { field: CampusDatasetField; value: string | number | null }[] = [];
  for (const field of dataset.fields) {
    if (!creating && dataset.primaryKeys.length === 1 && field.key === dataset.primaryKeys[0]) {
      continue;
    }

    const raw = values[field.key] ?? "";
    const value = raw.trim();
    if (!value) {
      if (field.required) throw new Error(`${field.label} is required.`);
      parsed.push({ field, value: null });
      continue;
    }
    if (field.maxLength && value.length > field.maxLength) {
      throw new Error(`${field.label} must be ${field.maxLength} characters or fewer.`);
    }

    if (field.kind === "email") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        throw new Error(field.label + " must be a valid email address.");
      }
      parsed.push({ field, value: value.toLowerCase() });
      continue;
    }
    if (field.kind === "number") {
      const number = Number(value);
      if (!Number.isSafeInteger(number) || number < 0) {
        throw new Error(`${field.label} must be a non-negative whole number.`);
      }
      parsed.push({ field, value: number });
      continue;
    }
    if (field.kind === "date") {
      const parsedDate = new Date(`${value}T00:00:00Z`);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== value
      ) {
        throw new Error(`${field.label} must be a valid calendar date.`);
      }
      parsed.push({ field, value });
      continue;
    }
    if (field.kind === "datetime") {
      if (!/^\d{4}-\d{2}-\d{2}T/.test(value) || !/(Z|[+-]\d{2}:\d{2})$/i.test(value)) {
        throw new Error(`${field.label} must include a timezone, for example +03:00 or Z.`);
      }
      if (Number.isNaN(Date.parse(value)))
        throw new Error(`${field.label} must be a valid date and time.`);
      parsed.push({ field, value: new Date(value).toISOString() });
      continue;
    }
    if (field.kind === "json") {
      let json: unknown;
      try {
        json = JSON.parse(value);
      } catch {
        throw new Error(`${field.label} must contain valid JSON.`);
      }
      if (field.key === "equipment" && !Array.isArray(json)) {
        throw new Error("Equipment must be a JSON array.");
      }
      if (
        (field.key === "availability" || field.key === "configuration") &&
        (json === null || Array.isArray(json) || typeof json !== "object")
      ) {
        throw new Error(`${field.label} must be a JSON object.`);
      }
      parsed.push({ field, value: JSON.stringify(json) });
      continue;
    }
    if (field.options && !field.options.some((option) => option.value === value)) {
      throw new Error(`Choose a valid ${field.label.toLowerCase()}.`);
    }
    parsed.push({ field, value });
  }
  return parsed;
}

async function validateSignupRosterEmail(
  sql: Awaited<ReturnType<typeof getSql>>,
  dataset: CampusDatasetDefinition,
  values: { field: CampusDatasetField; value: string | number | null }[],
  existingKeys?: string[],
) {
  if (!["students", "lecturers", "registry-users"].includes(dataset.id)) return;
  const emailValue = values.find(({ field }) => field.key === "email")?.value;
  const email = typeof emailValue === "string" ? emailValue : null;
  if (existingKeys?.length === 1) {
    const current = await sql.query<{ user_id: string | null; account_email: string | null }>(
      "select person.user_id, u.email as account_email from " +
        quoteIdentifier(dataset.table) +
        ' person left join "user" u on u.id = person.user_id where person.id = $1 limit 1',
      existingKeys,
    );
    if (current[0]?.user_id && (!email || email !== current[0].account_email?.toLowerCase())) {
      throw new Error(
        "The signup email cannot be changed after this person has created an account.",
      );
    }
  }
  if (!email) return;
  const valuesByKey = new Map(values.map(({ field, value }) => [field.key, value]));
  const presetName = valuesByKey.get("name");
  const signupRole =
    dataset.id === "students" ? "student" : dataset.id === "lecturers" ? "lecturer" : "registry";
  const presetId = dataset.id === "students"
    ? valuesByKey.get("student_code")
    : dataset.id === "lecturers"
      ? valuesByKey.get("staff_code")
      : valuesByKey.get("id");
  if (typeof presetName !== "string") throw new Error("A signup preset needs a full name.");
  const expectedEmail = expectedCampusSignupEmail(
    signupRole,
    presetName,
    typeof presetId === "string" ? presetId : undefined,
  );
  if (!expectedEmail || email !== expectedEmail) {
    throw new Error(
      "Use " +
        signupEmailFormatLabel(signupRole) +
        " from the person's preset details" +
        (expectedEmail ? ": " + expectedEmail : "."),
    );
  }
  if (email === "austine.admin@kyu.ac.ke") {
    throw new Error("That email is reserved for the administrator account.");
  }
  const tables = ["students", "lecturers", "registry_users"] as const;
  for (const table of tables) {
    const excludedId =
      table === dataset.table && existingKeys?.length === 1 ? existingKeys[0] : null;
    const conflicts = await sql.query<{ id: string }>(
      "select id from " +
        quoteIdentifier(table) +
        " where lower(email) = $1 and ($2::text is null or id <> $2) limit 1",
      [email, excludedId],
    );
    if (conflicts[0]) throw new Error("That email is already assigned to another person.");
  }
}
async function validateTimetableDatasetEntry(
  sql: Awaited<ReturnType<typeof getSql>>,
  dataset: CampusDatasetDefinition,
  values: { field: CampusDatasetField; value: string | number | null }[],
  existingKeys?: string[],
) {
  if (dataset.id !== "timetable") return;
  const valueByKey = new Map(values.map(({ field, value }) => [field.key, value]));
  const startsAt = valueByKey.get("starts_at");
  const endsAt = valueByKey.get("ends_at");
  const occurrenceDate = valueByKey.get("occurrence_date");
  const status = valueByKey.get("status");
  if (
    typeof startsAt !== "string" ||
    typeof endsAt !== "string" ||
    typeof occurrenceDate !== "string"
  ) {
    throw new Error("A timetable entry needs a date, start time and end time.");
  }
  if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
    throw new Error("The session end must be later than its start.");
  }
  if (status === "cancelled") return;

  const checks = [
    { column: "room_id", label: "room" },
    { column: "lecturer_id", label: "lecturer" },
    { column: "cohort_id", label: "cohort" },
  ] as const;
  for (const check of checks) {
    const assignedId = valueByKey.get(check.column);
    if (typeof assignedId !== "string" || !assignedId) continue;
    const excludeCurrent = existingKeys ? "and id != $5" : "";
    const params: unknown[] = [occurrenceDate, startsAt, endsAt, assignedId];
    if (existingKeys) params.push(existingKeys[0]);
    const conflict = await sql.query<{ id: string }>(
      `select id
       from timetable_occurrences
       where occurrence_date = $1::date
         and status != 'cancelled'
         and starts_at < $3::timestamptz
         and ends_at > $2::timestamptz
         and ${quoteIdentifier(check.column)} = $4
         ${excludeCurrent}
       limit 1`,
      params,
    );
    if (conflict[0]) {
      throw new Error(`The selected ${check.label} is already assigned during that time.`);
    }
  }
}

async function readDatasetLock(sql: Awaited<ReturnType<typeof getSql>>, userId: string) {
  const rows = await sql<{
    owner_user_id: string;
    owner_role: "registry" | "administrator";
    lease_token: string;
    expires_at: Date | string;
  }>`
    select owner_user_id, owner_role, lease_token, expires_at
    from campus_data_edit_locks
    where lock_id = 'global' and expires_at > now()
    limit 1
  `;
  const lock = rows[0];
  if (!lock) return null;
  const owned = lock.owner_user_id === userId;
  return {
    ownerRole: lock.owner_role,
    expiresAt: String(lock.expires_at),
    ownedByCurrentUser: owned,
    leaseToken: owned ? lock.lease_token : null,
  };
}

export const getCampusDataWorkspace = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const role = await getDataEditorRole(sql, context.userId);
    return {
      role,
      datasets: campusDatasetsForRole(role),
      lock: await readDatasetLock(sql, context.userId),
    };
  });

export const acquireCampusDataEditLock = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const role = await getDataEditorRole(sql, context.userId);
    const proposedToken = randomBytes(32).toString("base64url");
    const acquired = await sql.query<{
      owner_user_id: string;
      owner_role: "registry" | "administrator";
      lease_token: string;
      expires_at: Date | string;
    }>(
      `insert into campus_data_edit_locks
         (lock_id, owner_user_id, owner_role, lease_token, expires_at)
       values ('global', $1, $2, $3, now() + interval '2 minutes')
       on conflict (lock_id) do update
         set owner_user_id = excluded.owner_user_id,
             owner_role = excluded.owner_role,
             lease_token = case
               when campus_data_edit_locks.owner_user_id = excluded.owner_user_id
               then campus_data_edit_locks.lease_token
               else excluded.lease_token
             end,
             expires_at = now() + interval '2 minutes'
       where campus_data_edit_locks.expires_at <= now()
          or campus_data_edit_locks.owner_user_id = excluded.owner_user_id
       returning owner_user_id, owner_role, lease_token, expires_at`,
      [context.userId, role, proposedToken],
    );
    if (!acquired[0]) {
      const current = await readDatasetLock(sql, context.userId);
      return { acquired: false as const, lock: current };
    }
    return {
      acquired: true as const,
      lock: {
        ownerRole: acquired[0].owner_role,
        expiresAt: String(acquired[0].expires_at),
        ownedByCurrentUser: true,
        leaseToken: acquired[0].lease_token,
      },
    };
  });

export const renewCampusDataEditLock = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ leaseToken: z.string().min(32).max(128) }))
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const role = await getDataEditorRole(sql, context.userId);
    const rows = await sql.query<{ expires_at: Date | string }>(
      `update campus_data_edit_locks
       set expires_at = now() + interval '2 minutes'
       where lock_id = 'global'
         and owner_user_id = $1
         and owner_role = $2
         and lease_token = $3
         and expires_at > now()
       returning expires_at`,
      [context.userId, role, data.leaseToken],
    );
    if (!rows[0]) throw new Error("Your campus data edit lock has expired.");
    return { expiresAt: String(rows[0].expires_at) };
  });

export const releaseCampusDataEditLock = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ leaseToken: z.string().min(32).max(128) }))
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const role = await getDataEditorRole(sql, context.userId);
    await sql.query(
      `delete from campus_data_edit_locks
       where lock_id = 'global' and owner_user_id = $1 and owner_role = $2 and lease_token = $3`,
      [context.userId, role, data.leaseToken],
    );
    return { ok: true as const };
  });

export const listCampusDatasetRows = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      datasetId: z.string().min(1),
      page: z.number().int().min(1).max(10000).default(1),
    }),
  )
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const role = await getDataEditorRole(sql, context.userId);
    const dataset = getManagedDataset(data.datasetId, role);
    const columns = [
      ...new Set([...dataset.primaryKeys, ...dataset.fields.map((field) => field.key)]),
    ];
    const columnSql = columns.map(quoteIdentifier).join(", ");
    const pageSize = 50;
    const offset = (data.page - 1) * pageSize;
    const [rows, count] = await Promise.all([
      sql.query<Record<string, unknown>>(
        `select ${columnSql} from ${quoteIdentifier(dataset.table)}
         order by ${quoteIdentifier(dataset.titleField)} limit $1 offset $2`,
        [pageSize, offset],
      ),
      sql.query<{ total: number }>(
        `select count(*)::int as total from ${quoteIdentifier(dataset.table)}`,
      ),
    ]);

    const lookups: Record<string, { value: string; label: string }[]> = {};
    const relations = [
      ...new Set(dataset.fields.flatMap((field) => (field.relation ? [field.relation] : []))),
    ];
    const lookupSources: Record<string, { table: string; key: string; labelColumns: string[] }> = {
      institutions: { table: "institutions", key: "id", labelColumns: ["name", "code"] },
      "academic-periods": { table: "academic_periods", key: "id", labelColumns: ["name"] },
      faculties: { table: "faculties", key: "id", labelColumns: ["code", "name"] },
      departments: { table: "departments", key: "id", labelColumns: ["code", "name"] },
      programmes: { table: "programmes", key: "id", labelColumns: ["code", "name"] },
      cohorts: { table: "cohorts", key: "id", labelColumns: ["code", "name"] },
      buildings: { table: "buildings", key: "id", labelColumns: ["code", "name"] },
      rooms: { table: "rooms", key: "id", labelColumns: ["code", "name"] },
      lecturers: { table: "lecturers", key: "id", labelColumns: ["staff_code", "name"] },
      students: { table: "students", key: "id", labelColumns: ["student_code", "name"] },
      courses: { table: "courses", key: "id", labelColumns: ["code", "title"] },
    };
    for (const relation of relations) {
      const source = lookupSources[relation];
      if (!source) throw new Error(`Missing lookup configuration for ${relation}.`);
      const labelSql = source.labelColumns.map(quoteIdentifier).join(", ");
      const options = await sql.query<{ value: string; label: string }>(
        `select ${quoteIdentifier(source.key)} as value,
                concat_ws(' · ', ${labelSql}) as label
         from ${quoteIdentifier(source.table)}
         order by ${quoteIdentifier(source.labelColumns[0])}
         limit 2000`,
      );
      lookups[relation] = options;
    }

    return {
      datasetId: dataset.id,
      page: data.page,
      pageSize,
      total: Number(count[0]?.total ?? 0),
      rows: rows.map((row) => ({
        keys: dataset.primaryKeys.map((key) => String(row[key] ?? "")),
        values: Object.fromEntries(
          dataset.fields.map((field) => [field.key, serializeDatasetValue(row[field.key], field)]),
        ),
      })),
      lookups,
    };
  });

const campusDatasetMutationInput = z.object({
  datasetId: z.string().min(1),
  leaseToken: z.string().min(32).max(128),
  keys: z.array(z.string().min(1).max(200)).optional(),
  values: z.record(z.string(), z.string().max(10000)),
});

export const saveCampusDatasetRecord = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(campusDatasetMutationInput)
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const role = await getDataEditorRole(sql, context.userId);
    const dataset = getManagedDataset(data.datasetId, role);
    await extendDataEditLease(sql, context.userId, role, data.leaseToken);
    const creating = !data.keys;
    if (!creating && data.keys?.length !== dataset.primaryKeys.length) {
      throw new Error("The selected record key is invalid.");
    }
    const values = parseDatasetValues(dataset, data.values, creating);
    await validateSignupRosterEmail(sql, dataset, values, data.keys);
    await validateTimetableDatasetEntry(sql, dataset, values, data.keys);
    const columns = values.map(({ field }) => quoteIdentifier(field.key));
    const parameters = values.map(({ value }) => value);
    const placeholders = values.map(
      ({ field }, index) => `$${index + 1}${field.kind === "json" ? "::jsonb" : ""}`,
    );
    const primaryKeySql = dataset.primaryKeys.map(quoteIdentifier).join(", ");
    let recordKeys: string[];
    if (creating) {
      const inserted = await sql.query<Record<string, string>>(
        `insert into ${quoteIdentifier(dataset.table)} (${columns.join(", ")})
         values (${placeholders.join(", ")})
         returning ${primaryKeySql}`,
        parameters,
      );
      if (!inserted[0]) throw new Error("The new campus record was not created.");
      recordKeys = dataset.primaryKeys.map((key) => String(inserted[0][key]));
    } else {
      const editable = values.filter(
        ({ field }) => dataset.primaryKeys.length !== 1 || field.key !== dataset.primaryKeys[0],
      );
      if (!editable.length) throw new Error("This dataset has no editable fields.");
      const setClauses = editable.map(
        ({ field }, index) =>
          `${quoteIdentifier(field.key)} = $${index + 1}${field.kind === "json" ? "::jsonb" : ""}`,
      );
      const keyOffset = editable.length;
      const whereClauses = dataset.primaryKeys.map(
        (key, index) => `${quoteIdentifier(key)} = $${keyOffset + index + 1}`,
      );
      const updated = await sql.query<Record<string, string>>(
        `update ${quoteIdentifier(dataset.table)}
         set ${setClauses.join(", ")}
         where ${whereClauses.join(" and ")}
         returning ${primaryKeySql}`,
        [...editable.map(({ value }) => value), ...data.keys!],
      );
      if (!updated[0]) throw new Error("This campus record no longer exists.");
      recordKeys = dataset.primaryKeys.map((key) => String(updated[0][key]));
    }
    await audit(
      sql,
      context.userId,
      creating ? "campus.dataset.create" : "campus.dataset.update",
      dataset.table,
      recordKeys.join(":"),
      { datasetId: dataset.id, keys: recordKeys },
    );
    return { ok: true as const, keys: recordKeys };
  });

export const deleteCampusDatasetRecord = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      datasetId: z.string().min(1),
      leaseToken: z.string().min(32).max(128),
      keys: z.array(z.string().min(1).max(200)),
    }),
  )
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const role = await getDataEditorRole(sql, context.userId);
    const dataset = getManagedDataset(data.datasetId, role);
    await extendDataEditLease(sql, context.userId, role, data.leaseToken);
    if (data.keys.length !== dataset.primaryKeys.length) {
      throw new Error("The selected record key is invalid.");
    }
    if (dataset.id === "institutions") {
      const remaining = await sql<{ count: number }>`
        select count(*)::int as count from institutions where id != ${data.keys[0]}
      `;
      if (Number(remaining[0]?.count ?? 0) === 0) {
        throw new Error("The final institution cannot be deleted.");
      }
      const dependent = await sql<{ exists: boolean }>`
        select (
          exists(select 1 from academic_periods where institution_id = ${data.keys[0]}) or
          exists(select 1 from faculties where institution_id = ${data.keys[0]}) or
          exists(select 1 from lecturers where institution_id = ${data.keys[0]}) or
          exists(select 1 from students where institution_id = ${data.keys[0]}) or
          exists(select 1 from buildings where institution_id = ${data.keys[0]}) or
          exists(select 1 from timetable_occurrences where institution_id = ${data.keys[0]})
        ) as exists
      `;
      if (dependent[0]?.exists) {
        throw new Error(
          "This institution still owns campus records. Remove or reassign those records first.",
        );
      }
    }
    if (dataset.id === "students" || dataset.id === "lecturers") {
      const table = dataset.id;
      const linked = await sql.query<{ user_id: string | null }>(
        `select user_id from ${quoteIdentifier(table)} where id = $1 limit 1`,
        data.keys,
      );
      if (linked[0]?.user_id) {
        throw new Error(
          "This identity is linked to a sign-in account. Unlink or reassign that account first.",
        );
      }
    }
    const whereClauses = dataset.primaryKeys.map(
      (key, index) => `${quoteIdentifier(key)} = $${index + 1}`,
    );
    let deleted: Record<string, string>[];
    try {
      deleted = await sql.query<Record<string, string>>(
        `delete from ${quoteIdentifier(dataset.table)}
         where ${whereClauses.join(" and ")}
         returning ${dataset.primaryKeys.map(quoteIdentifier).join(", ")}`,
        data.keys,
      );
    } catch (error) {
      if (error instanceof Error && /foreign key|23503/i.test(error.message)) {
        throw new Error(
          "This record is still used by other campus data. Remove or update those related records first.",
        );
      }
      throw error;
    }
    if (!deleted[0]) throw new Error("This campus record no longer exists.");
    await audit(sql, context.userId, "campus.dataset.delete", dataset.table, data.keys.join(":"), {
      datasetId: dataset.id,
      keys: data.keys,
    });
    return { ok: true as const };
  });

export const getCampusSnapshot = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const role = await resolveRole(sql, context.userId);
    const institution = await sql<Record<string, unknown>>`
      select id, name, code from institutions order by created_at limit 1
    `;
    const rooms = await sql<Record<string, unknown>>`
      select r.id, r.code, r.name, r.room_type, r.capacity, b.name as building,
             o.occurrence_id, o.course_code, o.course_title, o.lecturer_name,
             l.occupants, l.source_type, l.recorded_at
      from rooms r
      join buildings b on b.id = r.building_id
      left join lateral (
        select t.id as occurrence_id, c.code as course_code, c.title as course_title,
               le.name as lecturer_name
        from timetable_occurrences t
        join courses c on c.id = t.course_id
        join lecturers le on le.id = t.lecturer_id
        where t.room_id = r.id and t.status = 'scheduled'
          and t.occurrence_date = current_date
        order by t.starts_at limit 1
      ) o on true
      left join lateral (
        select occupants, source_type, recorded_at
        from occupancy_readings
        where room_id = r.id
        order by recorded_at desc limit 1
      ) l on true
      order by r.code
    `;
    const occurrences = await sql<Record<string, unknown>>`
      select t.id, t.occurrence_date, t.starts_at, t.ends_at, t.status,
             c.code as course_code, c.title as course_title,
             le.id as lecturer_id, le.name as lecturer_name,
             r.code as room_code
      from timetable_occurrences t
      join courses c on c.id = t.course_id
      join lecturers le on le.id = t.lecturer_id
      join rooms r on r.id = t.room_id
      order by t.occurrence_date, t.starts_at
    `;
    const usersStudent = await sql<{ id: string; name: string; student_code: string }>`
      select id, name, student_code from students
      where user_id = ${context.userId}
      limit 1
    `;
    const assignedLecturer = await sql<{ id: string; name: string }>`
      select id, name from lecturers
      where user_id = ${context.userId}
      limit 1
    `;
    return {
      role,
      institution: institution[0] ? serializeRow(institution[0]) : null,
      rooms: rooms.map(serializeRow),
      occurrences: occurrences.map(serializeRow),
      student: usersStudent[0] ?? null,
      lecturer: assignedLecturer[0] ?? null,
    };
  });

export const listCampusAccounts = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    await requireAdministrator(sql, context.userId);

    const accounts = await sql<{
      id: string;
      name: string;
      email: string;
      role: Role;
      identity_id: string | null;
      identity_name: string | null;
      identity_code: string | null;
    }>`
      select u.id, u.name, u.email, coalesce(ar.role, 'student') as role,
             coalesce(s.id, l.id, ru.id, ar.identity_id) as identity_id,
             coalesce(s.name, l.name, ru.name) as identity_name,
             coalesce(s.student_code, l.staff_code, ru.email) as identity_code
      from "user" u
      left join account_roles ar on ar.user_id = u.id
      left join students s on s.user_id = u.id
      left join lecturers l on l.user_id = u.id
      left join registry_users ru on ru.user_id = u.id
      order by u."createdAt" desc
    `;
    const students = await sql<{
      id: string;
      name: string;
      code: string;
      linked_email: string | null;
    }>`
      select s.id, s.name, s.student_code as code, u.email as linked_email
      from students s
      left join "user" u on u.id = s.user_id
      order by s.student_code
    `;
    const lecturers = await sql<{
      id: string;
      name: string;
      code: string;
      linked_email: string | null;
    }>`
      select l.id, l.name, l.staff_code as code, u.email as linked_email
      from lecturers l
      left join "user" u on u.id = l.user_id
      order by l.staff_code
    `;
    return { accounts, students, lecturers };
  });

export const updateOccupancy = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      roomId: z.string().min(1),
      occupants: z.number().int().nonnegative(),
      sourceType: z.enum(["manual", "simulated", "sensor", "integration"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const role = await resolveRole(sql, context.userId);
    if (!["lecturer", "registry", "administrator"].includes(role)) {
      await audit(sql, context.userId, "occupancy.update", "room", data.roomId, data, "failure");
      throw new Error("You are not permitted to update occupancy.");
    }
    const room = await sql<{
      capacity: number;
    }>`select capacity from rooms where id = ${data.roomId} limit 1`;
    if (!room[0]) throw new Error("Unknown room.");
    const occupants = Math.min(data.occupants, room[0].capacity);
    await sql`
      insert into occupancy_readings (id, room_id, occupants, source_type, recorded_at, valid)
      values (${randomBytes(16).toString("hex")}, ${data.roomId}, ${occupants}, ${data.sourceType},
        now(), ${occupants === data.occupants})
    `;
    await audit(sql, context.userId, "occupancy.update", "room", data.roomId, {
      requested: data.occupants,
      stored: occupants,
      sourceType: data.sourceType,
    });
    return {
      ok: true as const,
      stored: occupants,
      excessReadingClamped: occupants !== data.occupants,
    };
  });

export const getRoomMonitorData = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async () => {
    const sql = await getSql();
    const rooms = await sql<Record<string, unknown>>`
      select r.id, r.code, r.name, r.capacity, b.name as building,
             s.id as sensor_id, s.external_device_id, s.status as sensor_status,
             s.last_seen_at as sensor_last_seen,
             latest.occupants as sensor_occupants, latest.recorded_at as sensor_recorded_at
      from rooms r
      join buildings b on b.id = r.building_id
      left join sensors s on s.room_id = r.id
      left join lateral (
        select occupants, recorded_at
        from occupancy_readings
        where room_id = r.id and source_type = 'sensor'
          and device_id = s.external_device_id
        order by recorded_at desc limit 1
      ) latest on true
      order by r.code, s.external_device_id
    `;
    return { rooms: rooms.map(serializeRow) };
  });

export const recordRoomSensorReading = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ roomId: z.string().min(1), sensorId: z.string().min(1), occupants: z.number().int().nonnegative() }))
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const role = await resolveRole(sql, context.userId);
    if (!["lecturer", "registry", "administrator"].includes(role)) {
      throw new Error("You are not permitted to record room sensor readings.");
    }
    const sensor = await sql<{ external_device_id: string; capacity: number }>`
      select s.external_device_id, r.capacity
      from sensors s join rooms r on r.id = s.room_id
      where s.id = ${data.sensorId} and s.room_id = ${data.roomId}
      limit 1
    `;
    if (!sensor[0]) throw new Error("Select a sensor assigned to this room.");
    const occupants = Math.min(data.occupants, sensor[0].capacity);
    await sql`
      insert into occupancy_readings (id, room_id, occupants, source_type, device_id, recorded_at, valid)
      values (${randomBytes(16).toString("hex")}, ${data.roomId}, ${occupants}, 'sensor',
        ${sensor[0].external_device_id}, now(), ${occupants === data.occupants})
    `;
    await sql`
      update sensors set status = 'online', last_seen_at = now() where id = ${data.sensorId}
    `;
    await audit(sql, context.userId, "occupancy.sensor.reading", "sensor", data.sensorId, {
      roomId: data.roomId,
      occupants,
      deviceId: sensor[0].external_device_id,
    });
    return { ok: true as const, occupants, clamped: occupants !== data.occupants };
  });

export const moveTimetableOccurrence = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      occurrenceId: z.string().min(1),
      roomId: z.string().min(1),
      startsAt: z.string().datetime(),
      endsAt: z.string().datetime(),
      leaseToken: z.string().min(32).max(128),
    }),
  )
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const role = await resolveRole(sql, context.userId);
    if (!["registry", "administrator"].includes(role)) {
      await audit(
        sql,
        context.userId,
        "timetable.move",
        "timetable_occurrence",
        data.occurrenceId,
        data,
        "failure",
      );
      throw new Error("Registry or administrator authorisation required.");
    }
    requireDataEditorRole(role);
    await extendDataEditLease(sql, context.userId, role, data.leaseToken);
    if (new Date(data.endsAt).getTime() <= new Date(data.startsAt).getTime()) {
      throw new Error("The session end must be later than its start.");
    }
    const current = await sql<{ lecturer_id: string; cohort_id: string }>`
      select lecturer_id, cohort_id
      from timetable_occurrences
      where id = ${data.occurrenceId}
      limit 1
    `;
    if (!current[0]) throw new Error("Timetable occurrence not found.");

    const roomConflict = await sql<{ id: string }>`
      select id from timetable_occurrences
      where id != ${data.occurrenceId}
        and room_id = ${data.roomId}
        and status != 'cancelled'
        and starts_at < ${data.endsAt}::timestamptz
        and ends_at > ${data.startsAt}::timestamptz
      limit 1
    `;
    if (roomConflict[0]) throw new Error("The room is already booked in that period.");

    const lecturerConflict = await sql<{ id: string }>`
      select id from timetable_occurrences
      where id != ${data.occurrenceId}
        and lecturer_id = ${current[0].lecturer_id}
        and status != 'cancelled'
        and starts_at < ${data.endsAt}::timestamptz
        and ends_at > ${data.startsAt}::timestamptz
      limit 1
    `;
    if (lecturerConflict[0]) throw new Error("The lecturer is already allocated in that period.");

    const cohortConflict = await sql<{ id: string }>`
      select id from timetable_occurrences
      where id != ${data.occurrenceId}
        and cohort_id = ${current[0].cohort_id}
        and status != 'cancelled'
        and starts_at < ${data.endsAt}::timestamptz
        and ends_at > ${data.startsAt}::timestamptz
      limit 1
    `;
    if (cohortConflict[0]) throw new Error("The cohort is already allocated in that period.");

    await sql`
      update timetable_occurrences
      set room_id = ${data.roomId},
          starts_at = ${data.startsAt}::timestamptz,
          ends_at = ${data.endsAt}::timestamptz,
          updated_at = now()
      where id = ${data.occurrenceId}
    `;
    await audit(
      sql,
      context.userId,
      "timetable.move",
      "timetable_occurrence",
      data.occurrenceId,
      data,
    );
    return { ok: true as const };
  });

export const issueLecternQr = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ occurrenceId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const role = await resolveRole(sql, context.userId);
    if (!["lecturer", "administrator"].includes(role)) throw new Error("Lecturers only.");
    const occurrence = await sql<{
      id: string;
      room_id: string;
      lecturer_id: string;
    }>`select id, room_id, lecturer_id from timetable_occurrences where id = ${data.occurrenceId} limit 1`;
    if (!occurrence[0]) throw new Error("Unknown session.");
    if (role === "lecturer") {
      const assigned = await sql<{ id: string }>`
        select id from lecturers where id = ${occurrence[0].lecturer_id} and user_id = ${context.userId} limit 1
      `;
      if (!assigned[0]) throw new Error("This session is not assigned to you.");
    }
    const attendanceSessionId = randomBytes(16).toString("hex");
    await sql`
      insert into attendance_sessions (id, occurrence_id, lecturer_id, room_id, opened_at)
      values (${attendanceSessionId}, ${data.occurrenceId}, ${occurrence[0].lecturer_id},
        ${occurrence[0].room_id}, now())
    `;
    const token = randomBytes(32).toString("base64url");
    const hash = createHash("sha256").update(token).digest("hex");
    await sql`
      insert into qr_credentials (id, attendance_session_id, credential_hash, expires_at, purpose)
      values (${randomBytes(16).toString("hex")}, ${attendanceSessionId}, ${hash},
        now() + interval '5 minutes', 'lectern')
    `;
    await audit(
      sql,
      context.userId,
      "attendance.qr.issue",
      "attendance_session",
      attendanceSessionId,
      {
        occurrenceId: data.occurrenceId,
        expiryMinutes: 5,
      },
    );
    return { attendanceSessionId, token, expiresInSeconds: 300 };
  });

export const checkInWithLecternQr = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ token: z.string().min(24).max(512) }))
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const role = await resolveRole(sql, context.userId);
    if (role !== "student") throw new Error("Student accounts only.");
    const student = await sql<{ id: string }>`
      select id from students where user_id = ${context.userId} limit 1
    `;
    if (!student[0])
      throw new Error("No institutional student identity is linked to this account.");
    const hash = createHash("sha256").update(data.token).digest("hex");
    const credential = await sql<{
      id: string;
      attendance_session_id: string;
      occurrence_id: string;
      room_id: string;
      lecturer_id: string;
    }>`
      update qr_credentials q
      set consumed_at = now()
      where q.credential_hash = ${hash}
        and q.purpose = 'lectern'
        and q.consumed_at is null
        and q.revoked_at is null
        and q.expires_at > now()
      returning q.id, q.attendance_session_id
    `;
    if (!credential[0]) {
      await audit(
        sql,
        context.userId,
        "attendance.checkin",
        "qr_credential",
        null,
        { reason: "invalid_or_expired" },
        "failure",
      );
      throw new Error("This credential is invalid, expired, revoked, or already used.");
    }
    const session = await sql<{
      occurrence_id: string;
      room_id: string;
      lecturer_id: string;
    }>`
      select occurrence_id, room_id, lecturer_id
      from attendance_sessions
      where id = ${credential[0].attendance_session_id}
      limit 1
    `;
    if (!session[0]) throw new Error("Attendance session not found.");
    const eligible = await sql<{ course_id: string }>`
      select c.id as course_id
      from timetable_occurrences t
      join courses c on c.id = t.course_id
      join enrolments e on e.course_id = c.id
      where t.id = ${session[0].occurrence_id} and e.student_id = ${student[0].id}
      limit 1
    `;
    if (!eligible[0]) throw new Error("You are not enrolled in this session.");
    await sql`
      insert into attendance_records
        (id, occurrence_id, attendance_session_id, student_id, lecturer_id, room_id,
         academic_date, checked_at, status, auth_method, verification_result, record_source)
      select ${randomBytes(16).toString("hex")}, ${session[0].occurrence_id},
        ${credential[0].attendance_session_id}, ${student[0].id}, ${session[0].lecturer_id},
        ${session[0].room_id}, t.occurrence_date, now(),
        'present', 'qr', 'verified', 'student_scan'
      from timetable_occurrences t
      where t.id = ${session[0].occurrence_id}
    `;
    await audit(
      sql,
      context.userId,
      "attendance.checkin",
      "attendance_record",
      session[0].occurrence_id,
      {
        studentId: student[0].id,
        method: "qr",
      },
    );
    return { ok: true as const };
  });

export const signAttendanceRecord = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      recordId: z.string().min(1),
      reason: z.string().min(3).max(500),
      leaseToken: z.string().min(32).max(128),
    }),
  )
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const role = await resolveRole(sql, context.userId);
    if (!["registry", "administrator"].includes(role))
      throw new Error("Registry authorisation required.");
    requireDataEditorRole(role);
    await extendDataEditLease(sql, context.userId, role, data.leaseToken);
    const record = await sql<Record<string, unknown>>`
      select * from attendance_records where id = ${data.recordId} limit 1
    `;
    if (!record[0]) throw new Error("Attendance record not found.");
    let key = await sql<{ id: string; public_key_pem: string; private_key_pem: string }>`
      select id, public_key_pem, private_key_pem
      from app_signing_keys where active = true order by created_at desc limit 1
    `;
    if (!key[0]) {
      const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
      const id = randomBytes(16).toString("hex");
      const publicKeyPem = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
      const privateKeyPem = pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
      await sql`
        insert into app_signing_keys (id, public_key_pem, private_key_pem)
        values (${id}, ${publicKeyPem}, ${privateKeyPem})
      `;
      key = [{ id, public_key_pem: publicKeyPem, private_key_pem: privateKeyPem }];
    }
    const canonical = JSON.stringify(record[0]);
    const payloadHash = createHash("sha256").update(canonical).digest("hex");
    const signer = createSign("RSA-SHA256");
    signer.update(canonical);
    signer.end();
    const signature = signer.sign(key[0].private_key_pem).toString("base64");
    const signatureId = randomBytes(16).toString("hex");
    await sql`
      insert into digital_signatures
        (id, signer_user_id, signed_record_type, signed_record_id, payload_hash, signature_base64, signing_key_id)
      values (${signatureId}, ${context.userId}, 'attendance_record', ${data.recordId},
        ${payloadHash}, ${signature}, ${key[0].id})
    `;
    await audit(sql, context.userId, "attendance.sign", "attendance_record", data.recordId, {
      reason: data.reason,
      signatureId,
    });
    return { ok: true as const, signatureId };
  });

export const verifyAttendanceSignature = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ recordId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const record = await sql<Record<string, unknown>>`
      select * from attendance_records where id = ${data.recordId} limit 1
    `;
    if (!record[0]) return { valid: false, reason: "Record not found" };
    const signature = await sql<{
      signature_base64: string;
      payload_hash: string;
      public_key_pem: string;
      revoked_at: string | null;
    }>`
      select s.signature_base64, s.payload_hash, k.public_key_pem, s.revoked_at
      from digital_signatures s
      join app_signing_keys k on k.id = s.signing_key_id
      where s.signed_record_type = 'attendance_record' and s.signed_record_id = ${data.recordId}
      order by s.signed_at desc limit 1
    `;
    if (!signature[0]) return { valid: false, reason: "No signature" };
    if (signature[0].revoked_at) return { valid: false, reason: "Signature revoked" };
    const canonical = JSON.stringify(record[0]);
    const payloadHash = createHash("sha256").update(canonical).digest("hex");
    if (payloadHash !== signature[0].payload_hash) {
      await audit(
        sql,
        context.userId,
        "signature.verify",
        "attendance_record",
        data.recordId,
        {
          valid: false,
          reason: "payload_changed",
        },
        "failure",
      );
      return { valid: false, reason: "Signed content changed" };
    }
    const verifier = createVerify("RSA-SHA256");
    verifier.update(canonical);
    verifier.end();
    const valid = verifier.verify(
      signature[0].public_key_pem,
      signature[0].signature_base64,
      "base64",
    );
    return { valid, reason: valid ? "Valid" : "Cryptographic signature invalid" };
  });
