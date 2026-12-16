export type CampusDatasetRole = "registry" | "administrator";
export type CampusDatasetFieldKind =
  "text" | "email" | "number" | "date" | "datetime" | "json" | "select" | "relation";

export type CampusDatasetField = {
  key: string;
  label: string;
  kind: CampusDatasetFieldKind;
  required?: boolean;
  maxLength?: number;
  placeholder?: string;
  defaultValue?: string;
  relation?: string;
  options?: readonly { value: string; label: string }[];
};

export type CampusDatasetDefinition = {
  id: string;
  label: string;
  description: string;
  owner: CampusDatasetRole;
  table: string;
  primaryKeys: readonly string[];
  titleField: string;
  subtitleField?: string;
  fields: readonly CampusDatasetField[];
};

const activeStatus = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
] as const;

export const CAMPUS_DATASETS: readonly CampusDatasetDefinition[] = [
  {
    id: "institutions",
    label: "Institutions",
    description: "Institution identity and configuration.",
    owner: "administrator",
    table: "institutions",
    primaryKeys: ["id"],
    titleField: "name",
    subtitleField: "code",
    fields: [
      { key: "id", label: "Institution ID", kind: "text", required: true, maxLength: 120 },
      { key: "name", label: "Institution name", kind: "text", required: true, maxLength: 200 },
      { key: "code", label: "Institution code", kind: "text", required: true, maxLength: 40 },
      {
        key: "configuration",
        label: "Configuration (JSON)",
        kind: "json",
        required: true,
        defaultValue: "{}",
        placeholder: "{}",
      },
    ],
  },
  {
    id: "academic-periods",
    label: "Academic periods",
    description: "Terms and academic-year date ranges.",
    owner: "administrator",
    table: "academic_periods",
    primaryKeys: ["id"],
    titleField: "name",
    subtitleField: "status",
    fields: [
      { key: "id", label: "Period ID", kind: "text", required: true, maxLength: 120 },
      {
        key: "institution_id",
        label: "Institution",
        kind: "relation",
        required: true,
        relation: "institutions",
      },
      { key: "name", label: "Period name", kind: "text", required: true, maxLength: 160 },
      { key: "starts_on", label: "Starts on", kind: "date", required: true },
      { key: "ends_on", label: "Ends on", kind: "date", required: true },
      {
        key: "status",
        label: "Status",
        kind: "select",
        required: true,
        defaultValue: "active",
        options: [
          { value: "planned", label: "Planned" },
          { value: "active", label: "Active" },
          { value: "closed", label: "Closed" },
        ],
      },
    ],
  },
  {
    id: "faculties",
    label: "Faculties",
    description: "Faculty-level academic structure.",
    owner: "administrator",
    table: "faculties",
    primaryKeys: ["id"],
    titleField: "name",
    subtitleField: "code",
    fields: [
      { key: "id", label: "Faculty ID", kind: "text", required: true, maxLength: 120 },
      {
        key: "institution_id",
        label: "Institution",
        kind: "relation",
        required: true,
        relation: "institutions",
      },
      { key: "name", label: "Faculty name", kind: "text", required: true, maxLength: 200 },
      { key: "code", label: "Faculty code", kind: "text", required: true, maxLength: 40 },
    ],
  },
  {
    id: "departments",
    label: "Departments",
    description: "Departments linked to faculties.",
    owner: "administrator",
    table: "departments",
    primaryKeys: ["id"],
    titleField: "name",
    subtitleField: "code",
    fields: [
      { key: "id", label: "Department ID", kind: "text", required: true, maxLength: 120 },
      {
        key: "faculty_id",
        label: "Faculty",
        kind: "relation",
        required: true,
        relation: "faculties",
      },
      { key: "name", label: "Department name", kind: "text", required: true, maxLength: 200 },
      { key: "code", label: "Department code", kind: "text", required: true, maxLength: 40 },
    ],
  },
  {
    id: "programmes",
    label: "Programmes",
    description: "Programmes owned by a department.",
    owner: "administrator",
    table: "programmes",
    primaryKeys: ["id"],
    titleField: "name",
    subtitleField: "code",
    fields: [
      { key: "id", label: "Programme ID", kind: "text", required: true, maxLength: 120 },
      {
        key: "department_id",
        label: "Department",
        kind: "relation",
        required: true,
        relation: "departments",
      },
      { key: "name", label: "Programme name", kind: "text", required: true, maxLength: 200 },
      { key: "code", label: "Programme code", kind: "text", required: true, maxLength: 40 },
    ],
  },
  {
    id: "cohorts",
    label: "Cohorts",
    description: "Student groups within programmes.",
    owner: "administrator",
    table: "cohorts",
    primaryKeys: ["id"],
    titleField: "name",
    subtitleField: "code",
    fields: [
      { key: "id", label: "Cohort ID", kind: "text", required: true, maxLength: 120 },
      {
        key: "programme_id",
        label: "Programme",
        kind: "relation",
        required: true,
        relation: "programmes",
      },
      { key: "name", label: "Cohort name", kind: "text", required: true, maxLength: 200 },
      { key: "code", label: "Cohort code", kind: "text", required: true, maxLength: 40 },
    ],
  },
  {
    id: "buildings",
    label: "Buildings",
    description: "Campus buildings and location codes.",
    owner: "administrator",
    table: "buildings",
    primaryKeys: ["id"],
    titleField: "name",
    subtitleField: "code",
    fields: [
      { key: "id", label: "Building ID", kind: "text", required: true, maxLength: 120 },
      {
        key: "institution_id",
        label: "Institution",
        kind: "relation",
        required: true,
        relation: "institutions",
      },
      { key: "name", label: "Building name", kind: "text", required: true, maxLength: 200 },
      { key: "code", label: "Building code", kind: "text", required: true, maxLength: 40 },
    ],
  },
  {
    id: "rooms",
    label: "Rooms",
    description: "Teaching spaces, capacity and equipment.",
    owner: "administrator",
    table: "rooms",
    primaryKeys: ["id"],
    titleField: "code",
    subtitleField: "name",
    fields: [
      { key: "id", label: "Room ID", kind: "text", required: true, maxLength: 120 },
      {
        key: "building_id",
        label: "Building",
        kind: "relation",
        required: true,
        relation: "buildings",
      },
      { key: "name", label: "Room name", kind: "text", required: true, maxLength: 200 },
      { key: "code", label: "Room code", kind: "text", required: true, maxLength: 40 },
      {
        key: "room_type",
        label: "Room type",
        kind: "text",
        required: true,
        maxLength: 80,
        placeholder: "lecture_hall",
      },
      { key: "capacity", label: "Capacity", kind: "number", required: true, defaultValue: "0" },
      {
        key: "equipment",
        label: "Equipment (JSON array)",
        kind: "json",
        required: true,
        defaultValue: "[]",
        placeholder: '["projector"]',
      },
      {
        key: "availability",
        label: "Availability (JSON)",
        kind: "json",
        required: true,
        defaultValue: "{}",
        placeholder: "{}",
      },
    ],
  },
  {
    id: "sensors",
    label: "Sensors",
    description: "Sensor inventory and room assignment. Device credentials remain protected.",
    owner: "administrator",
    table: "sensors",
    primaryKeys: ["id"],
    titleField: "external_device_id",
    subtitleField: "status",
    fields: [
      { key: "id", label: "Sensor ID", kind: "text", required: true, maxLength: 120 },
      { key: "room_id", label: "Assigned room", kind: "relation", relation: "rooms" },
      {
        key: "external_device_id",
        label: "External device ID",
        kind: "text",
        required: true,
        maxLength: 200,
      },
      {
        key: "status",
        label: "Status",
        kind: "select",
        required: true,
        defaultValue: "offline",
        options: [
          { value: "offline", label: "Offline" },
          { value: "online", label: "Online" },
          { value: "maintenance", label: "Maintenance" },
        ],
      },
    ],
  },
  {
    id: "lecturers",
    label: "Lecturers",
    description:
      "Staff identities and departmental assignment. Signup email includes the preset surname and staff code.",
    owner: "registry",
    table: "lecturers",
    primaryKeys: ["id"],
    titleField: "name",
    subtitleField: "staff_code",
    fields: [
      { key: "id", label: "Lecturer ID", kind: "text", required: true, maxLength: 120 },
      {
        key: "institution_id",
        label: "Institution",
        kind: "relation",
        required: true,
        relation: "institutions",
      },
      { key: "department_id", label: "Department", kind: "relation", relation: "departments" },
      { key: "name", label: "Full name", kind: "text", required: true, maxLength: 200 },
      {
        key: "email",
        label: "Signup email",
        kind: "email",
        maxLength: 254,
        placeholder: "surname.ID@Lec.kyu.ac.ke",
      },
      { key: "staff_code", label: "Staff code", kind: "text", required: true, maxLength: 80 },
      {
        key: "status",
        label: "Status",
        kind: "select",
        required: true,
        defaultValue: "active",
        options: activeStatus,
      },
    ],
  },
  {
    id: "registry-users",
    label: "Registry users",
    description:
      "Pre-approved registry staff. Signup email includes the preset surname and registry record ID.",
    owner: "administrator",
    table: "registry_users",
    primaryKeys: ["id"],
    titleField: "name",
    subtitleField: "email",
    fields: [
      { key: "id", label: "Record ID", kind: "text", required: true, maxLength: 120 },
      {
        key: "institution_id",
        label: "Institution",
        kind: "relation",
        required: true,
        relation: "institutions",
      },
      { key: "name", label: "Full name", kind: "text", required: true, maxLength: 200 },
      {
        key: "email",
        label: "Signup email",
        kind: "email",
        required: true,
        maxLength: 254,
        placeholder: "surname.ID@registry.kyu.ac.ke",
      },
      {
        key: "status",
        label: "Status",
        kind: "select",
        required: true,
        defaultValue: "active",
        options: activeStatus,
      },
    ],
  },
  {
    id: "students",
    label: "Students",
    description:
      "Student identities, admission numbers and cohort membership. Signup email must be surname.admissionnumber@students.kyu.ac.ke.",
    owner: "registry",
    table: "students",
    primaryKeys: ["id"],
    titleField: "name",
    subtitleField: "student_code",
    fields: [
      { key: "id", label: "Student ID", kind: "text", required: true, maxLength: 120 },
      {
        key: "institution_id",
        label: "Institution",
        kind: "relation",
        required: true,
        relation: "institutions",
      },
      { key: "cohort_id", label: "Cohort", kind: "relation", relation: "cohorts" },
      { key: "name", label: "Full name", kind: "text", required: true, maxLength: 200 },
      {
        key: "email",
        label: "Signup email",
        kind: "email",
        maxLength: 254,
        placeholder: "surname.admissionnumber@students.kyu.ac.ke",
      },
      {
        key: "student_code",
        label: "Admission number",
        kind: "text",
        required: true,
        maxLength: 80,
      },
      {
        key: "status",
        label: "Status",
        kind: "select",
        required: true,
        defaultValue: "active",
        options: [
          { value: "active", label: "Active" },
          { value: "inactive", label: "Inactive" },
          { value: "graduated", label: "Graduated" },
        ],
      },
    ],
  },
  {
    id: "courses",
    label: "Courses",
    description: "Course catalogue and academic assignments.",
    owner: "registry",
    table: "courses",
    primaryKeys: ["id"],
    titleField: "code",
    subtitleField: "title",
    fields: [
      { key: "id", label: "Course ID", kind: "text", required: true, maxLength: 120 },
      {
        key: "department_id",
        label: "Department",
        kind: "relation",
        required: true,
        relation: "departments",
      },
      { key: "code", label: "Course code", kind: "text", required: true, maxLength: 40 },
      { key: "title", label: "Course title", kind: "text", required: true, maxLength: 200 },
      {
        key: "academic_period_id",
        label: "Academic period",
        kind: "relation",
        relation: "academic-periods",
      },
      { key: "lecturer_id", label: "Lecturer", kind: "relation", relation: "lecturers" },
    ],
  },
  {
    id: "enrolments",
    label: "Enrolments",
    description: "Student-to-course registrations.",
    owner: "registry",
    table: "enrolments",
    primaryKeys: ["student_id", "course_id"],
    titleField: "student_id",
    subtitleField: "course_id",
    fields: [
      {
        key: "student_id",
        label: "Student",
        kind: "relation",
        required: true,
        relation: "students",
      },
      { key: "course_id", label: "Course", kind: "relation", required: true, relation: "courses" },
      { key: "enrolled_on", label: "Enrolled on", kind: "date", required: true },
    ],
  },
  {
    id: "timetable",
    label: "Timetable",
    description: "Scheduled class occurrences and room assignments.",
    owner: "registry",
    table: "timetable_occurrences",
    primaryKeys: ["id"],
    titleField: "course_id",
    subtitleField: "occurrence_date",
    fields: [
      { key: "id", label: "Occurrence ID", kind: "text", required: true, maxLength: 120 },
      {
        key: "institution_id",
        label: "Institution",
        kind: "relation",
        required: true,
        relation: "institutions",
      },
      { key: "course_id", label: "Course", kind: "relation", required: true, relation: "courses" },
      { key: "cohort_id", label: "Cohort", kind: "relation", relation: "cohorts" },
      { key: "lecturer_id", label: "Lecturer", kind: "relation", relation: "lecturers" },
      { key: "room_id", label: "Room", kind: "relation", relation: "rooms" },
      { key: "occurrence_date", label: "Date", kind: "date", required: true },
      {
        key: "starts_at",
        label: "Starts at (ISO 8601)",
        kind: "datetime",
        required: true,
        placeholder: "2026-12-08T09:00:00+03:00",
      },
      {
        key: "ends_at",
        label: "Ends at (ISO 8601)",
        kind: "datetime",
        required: true,
        placeholder: "2026-12-08T10:30:00+03:00",
      },
      {
        key: "status",
        label: "Status",
        kind: "select",
        required: true,
        defaultValue: "scheduled",
        options: [
          { value: "scheduled", label: "Scheduled" },
          { value: "cancelled", label: "Cancelled" },
          { value: "completed", label: "Completed" },
        ],
      },
      { key: "recurrence_rule", label: "Recurrence rule", kind: "text", maxLength: 200 },
    ],
  },
];

export function campusDatasetsForRole(role: CampusDatasetRole) {
  return CAMPUS_DATASETS.filter((dataset) => role === "administrator" || dataset.owner === role);
}
