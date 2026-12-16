export type RosterSignupRole = "student" | "lecturer" | "registry";

export function emailPart(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function lastName(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  return emailPart(words.at(-1) ?? "");
}

export function expectedCampusSignupEmail(
  role: RosterSignupRole,
  fullName: string,
  presetId?: string,
): string | null {
  const surname = lastName(fullName);
  if (!surname) return null;
  if (role === "student") {
    const admissionPart = presetId ? emailPart(presetId) : "";
    return admissionPart ? `${surname}.${admissionPart}@students.kyu.ac.ke` : null;
  }
  const idPart = presetId ? emailPart(presetId) : "";
  if (!idPart) return null;
  return role === "lecturer"
    ? `${surname}.${idPart}@lec.kyu.ac.ke`
    : `${surname}.${idPart}@registry.kyu.ac.ke`;
}

export function signupEmailFormatLabel(role: RosterSignupRole): string {
  if (role === "student") return "surname.admissionnumber@students.kyu.ac.ke";
  if (role === "lecturer") return "surname.ID@Lec.kyu.ac.ke";
  return "surname.ID@registry.kyu.ac.ke";
}
