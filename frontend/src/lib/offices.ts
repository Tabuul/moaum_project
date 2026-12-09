/** The offices of ref.office (db/V001 and every office a later migration added), by code. */
export const OFFICE_LABELS: Record<string, string> = {
  lecturer: "Lecturer",
  hod: "Head of Department",
  siwes: "SIWES Coordinator",
  exams: "Examinations Officer",
  facultyexams: "Faculty Examinations Officer",
  facultyofficer: "Faculty Officer",
  dean: "Dean",
  records: "Exams and Records",
  academic: "Academic Officer",
  dregistrar: "Deputy Registrar (Academic Affairs)",
  registrar: "Registrar",
  dvc: "Deputy Vice-Chancellor (Academic)",
  vc: "Vice-Chancellor",
  bursar: "Bursar",
  studentaccounts: "Students Account Officer",
  dbops: "Database Operator",
  audit: "Director of Internal Audit",
  deputyaudit: "Deputy Director of Audit",
  hrm: "Director of Human Resource Management",
  housing: "Deputy Registrar (Housing, Welfare, Passages)",
  provost: "Provost, College of Health Sciences",
  collegesecretary: "College Secretary",
  mbbscoordinator: "MBBS Coordinator",
  financecontroller: "Finance Controller, College of Health Sciences",
  facultyfinance: "Faculty Financial Controller",
  library: "Librarian",
  security: "Chief Security Officer",
  services: "Support Services",
  ict: "Director of ICT",
  ictagent: "ICT Support Agent",
  helpdeskhead: "Head of ICT Support Desk",
  extexaminer: "External Examiner",
  linkages: "Director, Linkages & Partnerships",
  legal: "University Legal Officer",
  admin: "System Administrator",
  super: "Super Administrator",
  pgschool: "Dean, Postgraduate School",
  pgsecretary: "Secretary, Postgraduate School",
  gst: "Director, General Studies",
  eps: "Director, Entrepreneurship Studies",
  jupeb: "JUPEB Office",
  cce: "Centre for Continuing Education",
  alumni: "Alumni Relations Office",
  prelim: "Preliminary Science Office",
  prelimtech: "Preliminary Vocational and Technical Education Office",
  sandwich: "Sandwich Programme Office",
};

export function officeLabel(code: string | null | undefined): string {
  return code ? (OFFICE_LABELS[code] ?? code) : "No office";
}

/** The cookie the shell's "Signed in as" select writes and the BFF reads. */
export const OFFICE_COOKIE = "moaum_office";

/** The prototype's staff roles (proto/part17.html ROLES): its label for each office, and the unit it sits in. */
export const ROLE_LABELS: Record<string, [string, string]> = {
  lecturer: ["Lecturer", "Computer Science"],
  hod: ["Head of Department", "Mathematics & Computer Science"],
  siwes: ["SIWES Coordinator", "Department"],
  dean: ["Dean", "Faculty of Science"],
  hrm: ["Director of Human Resource Management", "Human Resource Management"],
  housing: ["Deputy Registrar (Housing, Welfare and Passages)", "Registry"],
  audit: ["Director of Internal Audit", "Directorate of Internal Audit"],
  exams: ["Exams Officer (Programme)", "B.Sc. Computer Science"],
  academic: ["Academic Office", "Academic Affairs, Registry"],
  bursar: ["Bursar", "Bursary"],
  studentaccounts: ["Students Account Officer", "Bursary · students' accounts"],
  dbops: ["Database Operator", "Database Operations · the University's student data and reports"],
  library: ["Librarian", "University Library"],
  security: ["Chief Security Officer", "Security Department"],
  facultyexams: ["Faculty Exams Officer", "Faculty of Science"],
  facultyofficer: ["Faculty Officer", "Faculty of Science · Registry"],
  records: ["Exams & Records", "Exams & Records Department"],
  gst: ["Director, General Studies", "General Studies Unit"],
  eps: ["Director, Entrepreneurship Studies", "Entrepreneurship Studies Unit"],
  dregistrar: ["Deputy Registrar (Academic Affairs)", "Registry"],
  dvc: ["DVC (Academic)", "Deputy Vice-Chancellor, Academic"],
  super: ["Super Administrator", "Directorate of ICT"],
  registrar: ["Registrar", "Registry"],
  ict: ["Director of ICT", "Directorate of ICT"],
  ictagent: ["ICT Support Agent", "Directorate of ICT · support desk"],
  helpdeskhead: ["Head of ICT Support Desk", "Directorate of ICT · the support desk across the University"],
  extexaminer: ["External Examiner", "Appointed from another institution"],
  linkages: ["Director, Linkages & Partnerships", "Linkages & Partnerships Office"],
  legal: ["University Legal Officer", "Legal Unit"],
  services: ["Support Services", "Health, library, hostel, procurement"],
  admin: ["System Administrator", "Directorate of ICT · administration"],
  vc: ["Vice-Chancellor", "Office of the Vice-Chancellor"],
  applicant: ["Applicant", "Admissions"],
  student: ["Student", "The register"],
  pgapplicant: ["Postgraduate applicant", "School of Postgraduate Studies"],
  jupebcandidate: ["JUPEB candidate", "JUPEB programme"],
  iutapplicant: ["Transfer applicant", "Inter-university transfer"],
  jupeb: ["JUPEB Office", "JUPEB programme"],
  cce: ["Centre for Continuing Education", "CCE · part-time programmes"],
  alumni: ["Alumni Relations Office", "Final clearance and the alumni register"],
  prelim: ["Preliminary Science Office", "Preliminary Science Programme"],
  prelimtech: ["Preliminary Vocational and Technical Education Office", "Preliminary Technology & Industrial Studies · Adikpo Campus proficiency certificates"],
  sandwich: ["Sandwich Programme Office", "Sandwich programme students"],
  pgschool: ["Dean, Postgraduate School", "School of Postgraduate Studies"],
  pgsecretary: ["Secretary, Postgraduate School", "School of Postgraduate Studies"],
  provost: ["Provost", "College of Health Sciences"],
  collegesecretary: ["College Secretary", "College of Health Sciences"],
  mbbscoordinator: ["MBBS Coordinator", "College of Health Sciences"],
  financecontroller: ["Finance Controller", "College of Health Sciences"],
  facultyfinance: ["Faculty Financial Controller", "Faculty"],
};

/** What the shell calls an office: the prototype's label where it has one, the database's otherwise. */
export function roleLabel(code: string | null | undefined): string {
  return code ? (ROLE_LABELS[code]?.[0] ?? officeLabel(code)) : "No office";
}

export function roleUnit(code: string | null | undefined): string {
  return code ? (ROLE_LABELS[code]?.[1] ?? "") : "";
}
