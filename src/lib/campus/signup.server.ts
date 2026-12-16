import { getSql } from "@/lib/db";
import { emailPart, expectedCampusSignupEmail } from "@/lib/campus/signup-format";

export type CampusSignupPreset = {
  name: string;
  email: string;
  role: "student" | "lecturer" | "registry" | "administrator";
  identityId: string | null;
};

const ADMIN_NAME = "AUSTINE";
const ADMIN_EMAIL = "austine.admin@kyu.ac.ke";

function rejectSignup(message = "credential mismatch!"): never {
  throw new Error(message);
}

export async function authorizeCampusSignup(payload: unknown): Promise<CampusSignupPreset> {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) rejectSignup();
  const input = payload as Record<string, unknown>;
  if (
    typeof input.name !== "string" ||
    typeof input.email !== "string" ||
    typeof input.role !== "string" ||
    typeof input.presetId !== "string"
  ) rejectSignup();
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const presetId = input.presetId.trim();
  const role = input.role;
  if (!name || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    rejectSignup();

  const sql = await getSql();
  const existingUser = await sql.query<{ id: string }>(
    'select id from "user" where lower("email") = $1 limit 1',
    [email],
  );
  if (existingUser[0]) rejectSignup("An account already exists for this email.");

  if (email === ADMIN_EMAIL) {
    if (name !== ADMIN_NAME) rejectSignup();
    const administrators = await sql.query<{ id: string }>(
      "select user_id as id from account_roles where role = 'administrator' limit 1",
    );
    if (administrators[0]) rejectSignup("The administrator account has already been created.");
    return { name: ADMIN_NAME, email: ADMIN_EMAIL, role: "administrator", identityId: null };
  }

  if (!["student", "lecturer", "registry"].includes(role) || !presetId) rejectSignup();
  const presetTable = role === "student" ? "students" : role === "lecturer" ? "lecturers" : "registry_users";
  const presetIdField = role === "student" ? "student_code" : role === "lecturer" ? "staff_code" : "id";
  const presetRows = await sql.query<{
    id: string;
    name: string;
    email: string | null;
    status: string;
    user_id: string | null;
    student_code?: string;
    staff_code?: string;
  }>(`select id, name, email, status, user_id, ${presetIdField} from ${presetTable} where lower(${presetIdField}) = $1 limit 1`, [presetId.toLowerCase()]);
  const preset = presetRows[0];
  if (!preset) rejectSignup("That preset ID was not found in the campus directory.");
  const signupRole = role as "student" | "lecturer" | "registry";
  const matchedId = signupRole === "student" ? preset.student_code : signupRole === "lecturer" ? preset.staff_code : preset.id;
  if (emailPart(presetId) !== emailPart(matchedId ?? "")) rejectSignup();
  const expectedEmail = expectedCampusSignupEmail(signupRole, preset.name, matchedId);
  if (preset.name !== name || preset.status !== "active" || email !== expectedEmail) rejectSignup();
  if (preset.email?.trim().toLowerCase() !== email) {
    rejectSignup("The campus directory email does not match this ID. Ask the administrator to update the preset.");
  }
  if (preset.user_id) rejectSignup("An account already exists for this preset person.");
  const emailOwner = await sql.query<{ id: string }>(
    'select id from "user" where lower("email") = $1 limit 1',
    [email],
  );
  if (emailOwner[0]) rejectSignup("An account already exists for this email.");
  const duplicatePresetEmails = await sql.query<{ id: string }>(
    "select id from " + presetTable + " where lower(email) = $1 and id <> $2 limit 1",
    [email, preset.id],
  );
  if (duplicatePresetEmails[0]) rejectSignup("That email is assigned to another preset person.");
  return { name: preset.name, email, role: signupRole, identityId: preset.id };

}

export async function provisionCampusSignup(preset: CampusSignupPreset): Promise<void> {
  const sql = await getSql();
  const users = await sql.query<{ id: string }>(
    'select id from "user" where lower("email") = $1 limit 1',
    [preset.email],
  );
  const userId = users[0]?.id;
  if (!userId) throw new Error("The new account could not be found for provisioning.");

  if (preset.role === "administrator") {
    const inserted = await sql.query<{ user_id: string }>(
      "insert into account_roles (user_id, role, institution_id) " +
        "select $1, 'administrator', id from institutions where id = 'inst-kyu' " +
        "and not exists (select 1 from account_roles where role = 'administrator' and user_id <> $1) " +
        "on conflict (user_id) do update set role = excluded.role, institution_id = excluded.institution_id, " +
        "identity_id = null, updated_at = now() returning user_id",
      [userId],
    );
    if (!inserted[0]) throw new Error("The reserved administrator role is already assigned.");
    return;
  }

  if (!preset.identityId) throw new Error("The signup preset has no linked identity.");
  const table = {
    student: "students",
    lecturer: "lecturers",
    registry: "registry_users",
  }[preset.role];
  const linked = await sql.query<{ user_id: string }>(
    "with linked as (update " +
      table +
      " set user_id = $1 where id = $2 and lower(email) = $3 and status = 'active' and user_id is null " +
      "returning id, institution_id) " +
      "insert into account_roles (user_id, role, institution_id, identity_id) " +
      "select $1, $4, institution_id, id from linked " +
      "on conflict (user_id) do update set role = excluded.role, institution_id = excluded.institution_id, " +
      "identity_id = excluded.identity_id, updated_at = now() returning user_id",
    [userId, preset.identityId, preset.email, preset.role],
  );
  if (!linked[0]) throw new Error("The signup preset was already linked to another account.");
}
