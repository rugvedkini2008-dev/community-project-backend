export const DB_NAME = "community-project-backend";

export const DEPARTMENT_OPTIONS = [
  { name: "Computer Science", code: "CSE" },
  { name: "Information Technology", code: "IT" },
  { name: "Electronics & Communication", code: "ECE" },
  { name: "Electrical Engineering", code: "EE" },
  { name: "Mechanical Engineering", code: "ME" },
  { name: "Civil Engineering", code: "CE" },
  { name: "Artificial Intelligence & Data Science", code: "AIDS" },
];

export const DEPARTMENT_NAMES = DEPARTMENT_OPTIONS.map((d) => d.name);

export const SEMESTER_OPTIONS = [
  { number: 1, name: "Semester 1" },
  { number: 2, name: "Semester 2" },
  { number: 3, name: "Semester 3" },
  { number: 4, name: "Semester 4" },
  { number: 5, name: "Semester 5" },
  { number: 6, name: "Semester 6" },
  { number: 7, name: "Semester 7" },
  { number: 8, name: "Semester 8" },
];

export const SEMESTER_NAMES = SEMESTER_OPTIONS.map((s) => s.name);

export const SUBJECT_OPTIONS = [
  { name: "Data Structures & Algorithms", code: "CS201" },
  { name: "Database Management Systems", code: "CS202" },
  { name: "Operating Systems", code: "CS301" },
  { name: "Computer Networks", code: "CS302" },
  { name: "Software Engineering", code: "CS303" },
  { name: "Web Development", code: "CS304" },
  { name: "Machine Learning", code: "CS401" },
  { name: "Discrete Mathematics", code: "MA101" },
  { name: "Digital Logic Design", code: "EC201" },
  { name: "Compiler Design", code: "CS402" },
];

export const SUBJECT_NAMES = SUBJECT_OPTIONS.map((s) => s.name);

export const CATEGORY_NAMES = [
  "Lecture Notes",
  "Past Papers",
  "Lab Manuals",
  "Assignments",
  "Reference Books",
  "Study Guides",
  "Project Reports",
];
