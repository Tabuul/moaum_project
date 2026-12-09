"use client";

/**
 * The prototype's shell (proto/part6.html renderBase and navHTML): the
 * navigation with the crest, the "Signed in as" select, the folded groups
 * with their counts, the collapse control and the foot; the topbar with the
 * menu button, the screen's title and the search; and the content area.
 * Same classes, same structure. The menu is the acting office's, exactly as
 * the prototype lays it out for each of the offices (lib/menus); items the
 * portal does not yet serve are the same buttons, and say so when pressed.
 */
import { AccountMenu } from "./AccountMenu";
import { ContactPrompt, type ContactPromptData } from "@/components/ContactPrompt";
import { ContactConfirm, type ContactConfirmData } from "@/components/ContactConfirm";
import { IdleWatch } from "@/components/IdleWatch";
import { SupportViewBanner, useSupportView } from "@/components/support/SupportViewBanner";
import { PolicyPrompt, type PolicyPromptData } from "@/components/PolicyPrompt";
import { BloodGroupPrompt, type BloodGroupPromptData } from "@/components/BloodGroupPrompt";
import { IdentityPanel } from "@/components/IdentityPanel";
import { dashboardPrompts, type StaffIdentityState } from "@/lib/identity";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Btn, Ico } from "./ui";
import { OFFICE_COOKIE, roleLabel, roleUnit } from "@/lib/offices";
import { MENUS, type Menu, type MenuGroup } from "@/lib/menus";
import { TITLES as PROTOTYPE_TITLES } from "@/lib/titles";
import { ShellTitle } from "./ShellTitle";
import { ManualHelp } from "@/components/manual/ManualHelp";
import { UniversityBrand } from "./UniversityBrand";
import { signOut as endSession } from "@/lib/sign-out";
import { screensInFlight, subscribe as onActivity } from "@/lib/activity";

/* where the portal serves each screen; every other item is still the prototype's */
export const ROUTES: Record<string, string> = {
  "t/search": "/search",
  "r/academic": "/",
  "t/records": "/records",
  "t/students": "/students",
  "t/studentedit": "/students/edit",   // V642
  "t/cohorts": "/cohorts",
  "t/programmeswap": "/programme-swap",
  "t/transferbulk": "/transfers/bulk",
  "t/transferclearance": "/transfer-clearance",
  "t/carryreconcile": "/carry-over-reconciliation",
  "t/transferfees": "/transfers/fees",   // V727
  "t/oldtransfers": "/transfers/old-portal",   // V727
  "t/iut": "/transfers/inter-university",
  "t/iutform": "/transfers/inter-university/form",   // V763
  /* V766: the online inter-university transfer applications — the Registry's desk, the department's, the Bursary's payments, and the
     applicant's own portal */
  "t/iutapps": "/transfers/inter-university/applications",
  "t/iutapp": "/transfers/inter-university/applications",
  "t/iuthod": "/hod/transfer-applications",
  "t/iuthodapp": "/hod/transfer-applications",
  "t/iutpayments": "/finance/transfer-application-payments",
  "iut/portal": "/transfer/portal",
  "iut/password": "/transfer/portal/password",
  "t/student": "/students",
  "t/biochange": "/students/biodata-changes",
  "r/classlist": "/registration/class-list",
  "r/allocate": "/allocate",
  "r/siwes": "/siwes",
  "r/mysiwes": "/me/siwes",
  "s/siwes": "/student/siwes",
  "t/siwesreg": "/siwes/registration",
  "t/siwespayments": "/finance/siwes-payments",
  "t/deptcourses": "/catalogue",
  "t/structure": "/catalogue/structure",
  "t/allcourses": "/catalogue/all",
  "t/coursereview": "/catalogue/review",
  "t/coursechanges": "/catalogue/changes",   // V713
  "t/programmecodechanges": "/catalogue/programme-changes",   // V716
  "t/structurecheck": "/catalogue/structure/checks",
  "t/regapproval": "/registration/approval",
  "t/regoptions": "/registration/options",   // V504
  "t/overloads": "/registration/overloads",   // V508
  "t/latereg": "/registration/late",   // V516
  "t/regcorrection": "/registration/corrections",
  "t/regsettings": "/registration/settings",
  "t/allocationtemplates": "/allocation/templates",
  "t/structureprogrammes": "/catalogue/structure/programmes",
  "t/courseupload": "/catalogue/upload",
  "t/facultyupload": "/structure/faculties",
  "t/programmeupload": "/structure/programmes",
  "t/departmentupload": "/structure/departments",
  "t/eligibility": "/eligibility",
  "t/overview": "/overview",
  "r/admin": "/admin",
  "t/refunds": "/finance/refunds",
  "t/overpaid": "/finance/overpaid",   // V781
  "t/paymentswaps": "/finance/payment-swaps",
  "t/paymentrealloc": "/finance/payment-reallocations",
  "t/paymentarchive": "/finance/payment-archive",
  "t/historicalfees": "/finance/historical",   // V654
  "t/pv": "/vouchers",
  "t/prepayment": "/vouchers",
  "t/budget": "/finance/budget",
  "t/tenders": "/finance/tenders",
  "t/audit": "/audit",
  "t/exportlog": "/audit/exports",
  "t/recordviews": "/audit/record-views",
  "t/recordcheck": "/records/check",
  "t/programmemerge": "/records/programme-merge",
  "t/notify": "/notices",
  "t/channels": "/notices",
  "t/templates": "/notices/templates",
  "t/campaigns": "/notices/campaigns",
  "t/compliance": "/biodata/compliance",
  "t/identitycompletion": "/identity/completion",
  "t/api": "/api-keys",
  "t/migration": "/migrations",
  "t/dobfromfile": "/records/dates-of-birth",   // V721
  "t/admissions": "/admissions",
  "t/admissionsetup": "/admissions/settings",
  "t/admeligibility": "/admissions/eligibility",
  "t/programmechanges": "/admissions/programme-changes",
  "t/screeningreview": "/admissions/screening-review",
  "t/capsintake": "/admissions/caps",
  "t/applicants": "/admissions/applicants",
  "t/paidapplicants": "/admissions/paid-applicants",
  "t/acceptancefees": "/admissions/acceptance-fees",   // V724
  "t/intakefees": "/finance/intake-fees",   // V724
  "t/merit": "/admissions/merit",
  "t/offers": "/admissions/offers",
  "t/de-screening": "/admissions/de-screening",
  "t/pgadmissions": "/admissions/postgraduate",
  "t/pgmigration": "/admissions/postgraduate/migration",
  "t/pgcourses": "/admissions/postgraduate/courses",
  "t/pgcalendar": "/admissions/postgraduate/calendar",
  "t/pgstudents": "/admissions/postgraduate/students",
  "t/pgscores": "/admissions/postgraduate/results",
  "t/pgexams": "/admissions/postgraduate/examinations",
  "t/pgregistration": "/admissions/postgraduate/registration",
  "t/pgsenate": "/admissions/postgraduate/senate",
  "t/pgboard": "/admissions/postgraduate/board",
  "t/pgexaminers": "/admissions/postgraduate/examiners",
  "t/pgresearch": "/admissions/postgraduate/research",
  "t/pgstages": "/admissions/postgraduate/stages",   // V651
  "t/pgrecords": "/admissions/postgraduate/records",   // V715
  "t/pgapplicantedit": "/admissions/postgraduate/records?kind=APPLICANT",
  "t/pgstudentedit": "/admissions/postgraduate/records?kind=STUDENT",
  "t/pgedithistory": "/admissions/postgraduate/records/history",
  "t/pgprogrammechanges": "/admissions/postgraduate/programme-changes",   // V721
  "t/pgsupervision": "/admissions/postgraduate/research?stage=REGISTERED",
  "t/pgproposals": "/admissions/postgraduate/research?stage=PROPOSAL_SUBMITTED",
  "t/pgseminars": "/admissions/postgraduate/research?stage=PROPOSAL_APPROVED",
  "t/pgpanels": "/admissions/postgraduate/research?stage=DRAFT_SUBMITTED",
  "t/pgtheses": "/admissions/postgraduate/research",
  "t/pgclearance": "/admissions/postgraduate/clearance",
  "t/postutme": "/admissions/computed-screening",
  "t/screening": "/admissions/screening",
  "t/putme-cbt": "/admissions/putme",
  "t/putme": "/admissions/scores",
  "t/putmecbt": "/ict/cbt",
  "t/putmebank": "/ict/question-bank",
  "t/putmescores": "/ict/putme-scores",
  "t/putmefiles": "/admissions/putme-scores",
  "t/manual": "/manual",
  "t/manualadmin": "/manual/admin",
  "t/candidatedata": "/admissions/candidate-data",
  "t/migrate": "/admissions/migrate",
  "t/readiness": "/readiness",
  "t/teaching": "/me/teaching",
  "t/sheethistory": "/results/sheets/history",
  "t/coursehistory": "/me/courses",
  "r/notices": "/me/notices",
  "t/myprofile": "/me/profile",
  "t/myidentity": "/me/identity",
  "t/deptstaff": "/hod/staff",
  "t/matriculation": "/matriculation",
  "t/matriculation-config": "/matriculation/config",
  "t/matriculation-manage": "/matriculation/manage",
  "t/matriccorrection": "/matriculation/corrections",
  "t/reports": "/reports",
  "t/studentstats": "/stats",
  "t/studentquery": "/student-query",
  // V640: the Database Operations office
  "t/examreadiness": "/reports/exam-readiness",
  "t/masterreport": "/reports/master",
  // V652: the course registration report and examination attendance
  "t/courseregreport": "/reports/course-registrations",
  "t/examattendance": "/exams/attendance",
  "t/dbquery": "/dbops/query",
  "t/dataquality": "/dbops/data-quality",
  // V700: the Director of ICT's result monitoring
  "t/resultviewer": "/results/monitor",
  "t/resultexceptions": "/results/monitor/exceptions",
  "t/resultuploads": "/results/monitor/uploads",
  "t/resultcorrections": "/results/monitor/corrections",
  // V702: duplicate results resolved (V730: the held students' fees went with the department-change hold)
  "t/resultduplicates": "/results/monitor/duplicates",
  "t/classification": "/student-query/classification",
  "t/finanalytics": "/finance/analytics",
  "t/feereport": "/finance/fee-report",
  "t/spillover": "/finance/spillover",
  "t/unpaidreg": "/finance/unpaid-registrations",
  "t/fintransactions": "/finance/analytics/transactions",
  "t/regstudents": "/reports/students",
  "t/regstaff": "/reports/staff",
  "t/college": "/college",
  "t/postings": "/college/postings",
  "t/supervision": "/college/supervision",
  "t/collegeexams": "/college/examinations",
  "t/collegecalendar": "/college/calendar",
  "t/collegerules": "/college/rules",
  "t/portalwindows": "/ict/windows",
  "t/admissionchecking": "/ict/admission-checking",
  "t/biodatagate": "/biodata/compliance",
  "t/biodatastudents": "/biodata/compliance",
  "t/applicationwindows": "/ict/applications",
  "t/collegesheets": "/college/scoresheets",
  "r/mbbscoordinator": "/college/coordinator",
  "r/college": "/college/dashboard",
  "t/collegepayments": "/college/payments",
  "t/session": "/calendar",
  "t/examcards": "/registration/exam-cards",   // V505
  "t/examsession": "/examinations/sessions",
  "t/clearance": "/clearance",
  "t/clearancemanage": "/clearance/manage",
  "t/clearanceunits": "/clearance/units",
  "t/readytograduate": "/clearance/ready",   // V668
  "t/transcripts": "/credentials/transcripts",
  "t/documents": "/credentials/documents",
  "t/documents-requests": "/credentials/documents/requests",
  "t/documents-register": "/credentials/documents/register",
  "t/documents-settings": "/credentials/documents/settings",
  "t/certificates": "/credentials/certificates",
  "t/graduation": "/graduation",
  "t/graduationmanage": "/graduation/manage",
  "t/approvals": "/results/approvals",
  "t/chain": "/results/chain",
  "r/self": "/me",
  "t/users": "/people",
  "t/lecturers": "/people/lecturers",
  "t/staffupload": "/people/staff",
  "a/password": "/account/password",
  /* the student's side (proto/part3, part4, part29) */
  "s/dashboard": "/student",
  "s/college": "/college/student",
  "s/register": "/student/register",
  "s/form": "/student/form",
  "s/results": "/student/results",
  "s/research": "/student/research",
  "s/pgcourses": "/student/pg-courses",
  "s/pgprogress": "/student/pg-progress",
  "s/broadsheet": "/student/broadsheet",
  "s/slip": "/student/results",
  "s/fees": "/student/fees",
  "s/gst": "/student/gst",
  "s/pay": "/student/fees",
  "s/receipt": "/student/fees",
  "s/profile": "/student/profile",
  "s/password": "/student/password",
  "s/notifications": "/student/notifications",
  "s/query": "/student/query",
  "s/carryover": "/student/carryover",
  "s/addcarry": "/student/register?carry=1",
  "s/reghistory": "/student/registration-history",
  "s/transcript": "/student/transcript",
  "s/documents": "/student/documents",
  "s/clearance": "/student/clearance",
  "s/exams": "/student/exams",
  "s/gstpermit": "/student/exams/gst-eps-permit",
  "s/timetable": "/student/timetable",
  "s/attendance": "/student/attendance",
  "s/idcard": "/student/idcard",
  "s/graduation": "/student/graduation",
  "s/hostel": "/student/hostel",
  "t/hostel": "/hostel",
  "t/hostel-window": "/hostel/window",
  "t/hostel-inventory": "/hostel/inventory",
  "t/hostel-applications": "/hostel/applications",
  "t/hostel-occupancy": "/hostel/occupancy",
  "t/hostel-clearance": "/hostel/clearance",
  "t/hostel-special": "/hostel/special",
  "t/hostel-accountability": "/hostel/accountability",
  "t/hostel-import": "/hostel/import",
  "t/hostel-finance": "/hostel/finance",
  "t/hostel-discipline": "/hostel/discipline",
  "s/library": "/student/library",
  "t/circulation": "/library/circulation",
  "s/health": "/student/health",
  "t/clinic": "/clinic",
  "s/wallet": "/student/wallet",
  "t/nelfund": "/finance/nelfund",
  "t/fundsources": "/finance/sources",
  "t/legacyfees": "/finance/legacy-fees",
  "t/legacygst": "/finance/legacy-gst",
  "t/nelmatch": "/finance/nelfund?tab=match",
  "t/nelstatus": "/finance/nelfund?tab=status",
  "t/nellegacy": "/finance/nelfund?tab=legacy",
  "t/legacywallet": "/finance/legacy-wallet",
  "t/legacyrecon": "/finance/legacy-reconciliation",
  "t/feehistoryrecon": "/finance/fee-history-reconciliation",   // V647
  "t/partnerships": "/partnerships",   // V658
  "s/courses": "/student/courses",
  "t/lms": "/lms",
  "r/upload": "/lms?tab=upload",
  "s/support": "/student/support",
  "s/biodata": "/student/biodata",
  "t/support": "/support",
  /* ICT support tickets (V251): the requester's side, the desk, the Director's reports and settings */
  "s/tickets": "/tickets",
  "r/tickets": "/tickets",
  "t/helpdesk": "/helpdesk",
  "t/helpdeskreports": "/helpdesk/reports",
  "t/helpdesksettings": "/helpdesk/settings",
  "t/helpdeskagents": "/helpdesk/agents",
  "t/supportstudents": "/helpdesk/students",
  "t/supportreach": "/helpdesk/reach",
  "t/supportsignin": "/helpdesk/sign-in-contacts",
  "t/contactupload": "/student-contacts",
  "t/supportpassword": "/helpdesk/password-reset",
  "t/supportpwbulk": "/helpdesk/password-reset/bulk",
  "t/supportpwtickets": "/helpdesk/password-reset/tickets",
  "t/supportpwhistory": "/helpdesk/password-reset/history",
  "t/supportlevels": "/helpdesk/levels",
  "t/supportlevelhistory": "/helpdesk/levels/history",
  "t/supportpayments": "/helpdesk/payments",
  "t/supportaudit": "/helpdesk/audit",
  "t/allocation": "/allocation",
  "t/supportjupeb": "/helpdesk/jupeb",
  "t/helpdeskoffice": "/helpdesk/office",
  /* external examiners (V254): the examiner's workspace, and the desk */
  "x/dashboard": "/examiner",
  "x/projects": "/examiner/projects",
  "x/pending": "/examiner/projects?filter=pending",
  "x/submitted": "/examiner/projects?filter=submitted",
  "x/profile": "/examiner/profile",
  "t/extexaminers": "/examiners",
  "t/extappointments": "/examiners/appointments",
  "t/extassignments": "/examiners/projects",
  "t/extassessments": "/examiners/assignments",
  "t/extreports": "/examiners/reports",
  "t/gateways": "/finance/gateways",
  "t/mail": "/platform/mail",
  "t/institution": "/platform/institution",
  "t/sms": "/platform/sms",
  "t/ledger": "/finance/ledger",
  "t/accounts": "/finance/accounting",
  "t/payments": "/finance/payments",
  "t/payenquiry": "/finance/enquiry",
  "t/payoutstanding": "/finance/enquiry/outstanding",
  "t/incomereport": "/finance/income",
  "t/incomesettings": "/finance/income/settings",
  "t/paymenthistory": "/finance/payments-history",
  "t/studentpaymenthistory": "/finance/student-payment-history",
  "t/hanging": "/finance/hanging",
  "t/heldscripts": "/finance/held-scripts",
  "t/reconcile": "/finance/reconcile",
  "t/payroll": "/payroll",
  "t/auditpayroll": "/payroll/variance",
  "t/staff": "/staff",
  "t/appoint": "/hr/appointments",   // V510
  "t/transfers": "/transfers",
  "t/studysessions": "/college/study-sessions",
  "t/mbbscohorts": "/college/cohorts",
  "t/mbbscohort": "/college/cohorts",
  "t/deferments": "/deferments",
  "s/deferment": "/student/deferment",
  "s/transfer": "/student/transfer",
  "s/summer": "/student/summer",        // V735
  "t/summer": "/summer",
  "t/summerfees": "/finance/summer-fees",
  "t/matlist": "/matriculation",
  "t/alumni": "/alumni",
  "t/leave": "/hr/leave",
  "t/movement": "/hr/movements",
  "t/recruit": "/hr/recruitment",
  "t/appraisal": "/hr/appraisal",
  "t/governance": "/governance",
  "t/privacy": "/platform/privacy",
  "t/security": "/security",
  "t/slowstatements": "/platform/slow-statements",
  "t/dr": "/disaster-recovery",
  "t/cloud": "/cloud",
  "t/release": "/release",
  "t/ethics": "/ethics",
  "t/requisitions": "/finance/requisitions",
  "t/stores": "/stores",
  "t/projects": "/research/projects",
  "t/auditassets": "/audit/assets",
  "t/cbtbank": "/exams/question-bank",
  "t/unicbt": "/exams/cbt",
  "t/cbtcourses": "/exams/cbt-courses",
  "t/invigilate": "/cbt/invigilate",
  "t/moderation": "/cbt/moderation",
  "t/exams": "/examinations/sessions",
  "t/idlost": "/credentials/idcards",
  "t/auditrevenue": "/audit/revenue",
  "t/auditstaff": "/audit/staff",
  "t/exception": "/finance/exceptions",
  "t/cashdesk": "/finance/exceptions",
  "t/feesched": "/finance/fees",
  "t/feesetup": "/finance/fees",
  "r/gst": "/gst/dashboard",
  "t/gststudents": "/gst/students",
  "t/gstunpaid": "/gst/unpaid",
  "t/gstcourses": "/gst/courses",
  "r/eps": "/eps/dashboard",
  "t/epsstudents": "/eps/students",
  "t/gstpermits": "/gst/permits",
  "t/epspermits": "/eps/permits",
  "t/epscourses": "/eps/courses",
  "t/gstbank": "/gst/question-bank",
  "t/gstcbt": "/gst/cbt",
  "t/epsbank": "/eps/question-bank",
  "t/epscbt": "/eps/cbt",
  "s/cbt": "/student/cbt",
  "t/scores": "/results/sheets",
  "t/sheet": "/results/sheets",
  "t/bulk": "/results/sheets",
  "t/resultdesk": "/results/desk",
  "t/review": "/results/chain",
  "t/pipeline": "/results/pipeline",
  "t/legacy": "/records/migration",
  "t/legacyuploads": "/records/migration/uploads",
  "t/broadsheet": "/results/broadsheet",
  "t/senate": "/results/senate",
  "t/publish": "/results/publish",
  "t/idcards": "/credentials/idcards",
  "t/idcardreport": "/credentials/idcards/report",
  "t/staffidcards": "/credentials/idcards/staff",   // V698
  "t/queries": "/results/queries",
  /* the applicant's journey (proto/part13.html) */
  "a/dashboard": "/applicant",
  "a/apply": "/applicant/apply",
  "a/fee": "/applicant/fee",
  "a/mypassword": "/applicant/password",   // V687
  "t/applicantpw": "/admissions/applicant-passwords",   // V687
  "t/pgapplicantpw": "/admissions/postgraduate/applicant-passwords",   // V706
  "t/pgofferletter": "/admissions/postgraduate/offer-letter",   // V800
  "a/screening": "/applicant/screening",
  "a/score": "/applicant/score",
  "a/status": "/applicant/status",
  "a/accept": "/applicant/accept",
  "a/clearance": "/applicant/clearance",
  "a/admission": "/applicant/admission",
  "a/matric": "/applicant/matric",
  /* V379: the CCE applicant's application, and the CCE desk of the Academic Office and the Centre for Continuing Education */
  "a/cce": "/applicant/cce",
  /* V446: the Preliminary Science Programme */
  "a/preliminary": "/applicant/preliminary",
  "prelim/dashboard": "/preliminary",
  "prelim/config": "/preliminary/config",
  "prelim/reports": "/preliminary/reports",
  /* V737: old-portal preliminary applicants migrated, their fees held for the Bursary, the programme corrected by ICT */
  "t/prelimmigration": "/admissions/preliminary/migration",
  "cce/dashboard": "/cce",
  "cce/upload": "/cce/upload",
  "cce/imports": "/cce/imports",
  "cce/candidates": "/cce/candidates",
  "cce/applications": "/cce/applications",
  "cce/processing": "/cce/processing",
  "cce/admission-list": "/cce/admission-list",
  "cce/students": "/cce/students",
  "cce/programmes": "/cce/programmes",
  "cce/session": "/cce/session",
  "cce/reports": "/cce/reports",
  "cce/history": "/cce/history",
  "cce/fees": "/cce/fees",
  "cce/calendar": "/cce/calendar",
  "cce/classes": "/cce/classes",
  "cce/timetable": "/cce/timetable",
  "cce/registrations": "/cce/registrations",
  "cce/attendance": "/cce/attendance",
  "cce/school-fees": "/cce/school-fees",
  "cce/exams": "/cce/exams",
  "cce/progression": "/cce/progression",
  "cce/teaching": "/cce/teaching",
  /* the postgraduate applicant's own portal (pg/portal, pg/apply) */
  "pg/portal": "/pg/portal",
  "pg/apply": "/pg/apply",
  "pg/summary": "/pg/summary/pdf",
  "pg/password": "/pg/portal/password",   // V706
  /* V339: the JUPEB programme — the candidate's own portal, the JUPEB Office's desk, the Bursary's fees */
  "jupeb/portal": "/jupeb/portal",
  "jupeb/portal/profile": "/jupeb/portal?tab=profile",
  "jupeb/portal/admission": "/jupeb/portal?tab=admission",
  "jupeb/portal/payments": "/jupeb/portal?tab=payments",
  "jupeb/portal/subjects": "/jupeb/portal?tab=subjects",
  "jupeb/portal/announcements": "/jupeb/portal?tab=announcements",
  "jupeb/portal/idcard": "/jupeb/portal?tab=idcard",
  "jupeb/portal/timetable": "/jupeb/portal?tab=timetable",
  "jupeb/portal/practice": "/jupeb/portal?tab=practice",
  "jupeb/portal/cbt": "/jupeb/portal?tab=cbt",
  "jupeb/portal/attendance": "/jupeb/portal?tab=attendance",
  "jupeb/portal/exams": "/jupeb/portal?tab=exams",
  "jupeb/portal/results": "/jupeb/portal?tab=results",
  "jupeb/portal/documents": "/jupeb/portal?tab=documents",
  "jupeb/portal/requests": "/jupeb/portal?tab=requests",
  "jupeb/portal/password": "/jupeb/portal?tab=password",
  "jupeb/portal/support": "/jupeb/portal?tab=support",
  "jupeb/dashboard": "/jupeb",
  "jupeb/applications": "/jupeb/applications",
  "jupeb/catalogue": "/jupeb/catalogue",
  "jupeb/examination": "/jupeb/examination",
  "jupeb/ca": "/jupeb/ca",
  "jupeb/results": "/jupeb/results",
  "jupeb/classes": "/jupeb/classes",
  "jupeb/settings": "/jupeb/settings",
  "jupeb/payments": "/jupeb/payments",
  "jupeb/attendance": "/jupeb/attendance",
  "jupeb/requests": "/jupeb/requests",
  "jupeb/import": "/jupeb/import",
  "jupeb/oldpayments": "/jupeb/import/payments",
  "jupeb/timetable": "/jupeb/timetable",
  "jupeb/practice": "/jupeb/practice",
  "jupeb/cbt": "/jupeb/cbt",
  "jupeb/bank": "/jupeb/question-bank",
  "jupeb/reports": "/jupeb/reports",
  "jupeb/announcements": "/jupeb/announcements",
  "jupeb/idcards": "/jupeb/idcards",
  "jupeb/passwords": "/jupeb/passwords",
  "jupeb/calendar": "/jupeb/calendar",
  "jupeb/teaching": "/jupeb/teaching",
  "f/jupebfees": "/finance/jupeb-fees",
};

/* the portal's own titles for the routes the prototype did not draw, or drew under another name */
const OVERRIDES: Record<string, string> = {
  "s/dashboard": "Dashboard",
  "s/college": "College (MBBS)",
  "s/fees": "Fees & payments",
  "s/gst": "GST & EPS",
  "r/gst": "GST Office dashboard",
  "r/eps": "EPS Office dashboard",
  "t/legacygst": "Old GST payments",
  "t/gstbank": "GST question bank",
  "t/gstcbt": "GST CBT examinations",
  "t/putmecbt": "Post-UTME CBT examinations",
  "t/putmebank": "Post-UTME question bank",
  "t/putmescores": "Post-UTME CBT scores",
  "t/putmefiles": "Post-UTME score files",
  "t/manual": "Quick Operational Manual",
  "t/manualadmin": "Manual Management",
  "t/epsbank": "EPS question bank",
  "t/unicbt": "CBT examinations",
  "t/cbtcourses": "CBT courses",
  "t/invigilate": "Invigilation",
  "t/moderation": "Question moderation",
  "t/epscbt": "EPS CBT examinations",
  "s/cbt": "CBT examinations",
  "s/slip": "Semester result",
  "s/courses": "My courses",
  "t/student": "Student record",
  "t/studentedit": "Student edit",
  "t/admissions": "Admissions",
  "t/admissionsetup": "Admission settings",
  "t/matriculation": "Matriculation",
  "t/examsession": "Examination sessions",
  "t/certificates": "Certificates",
  "t/approvals": "Results to Senate",
  "t/chain": "Approval chain",
  "a/password": "Your password",
  "s/graduation": "Graduation",
  "s/pgprogress": "Academic progress",
  "t/support": "Help & requests",
  "t/staffupload": "Non-academic staff",
  "s/tickets": "My support tickets",
  "r/tickets": "My support tickets",
  "t/helpdesk": "ICT support desk",
  "t/helpdeskreports": "ICT support reports",
  "t/helpdesksettings": "ICT support settings",
  "t/helpdeskagents": "Support agents, queues & routing",
  "t/cohorts": "Student cohorts",
  "t/graduationmanage": "Graduation management",
  "t/programmeswap": "Programme swap",
  "t/transferbulk": "Bulk inter-departmental transfer",
  "t/transferfees": "Transfer fees",
  "t/oldtransfers": "Old-portal transfers",
  "t/iut": "Inter-university transfer",
  "t/iutform": "Inter-university transfer form",
  "t/regcorrection": "Course registration correction",
  "t/legacyuploads": "Old portal uploads",
  "t/iutapps": "Transfer applications",
  "t/iutapp": "Transfer application",
  "t/iuthod": "Transfer applicants",
  "t/iuthodapp": "Transfer application",
  "t/iutpayments": "Transfer application payments",
  "iut/portal": "My transfer application",
  "iut/password": "Change password",
  "t/legacywallet": "Old e-wallet balances",
  "t/legacyrecon": "Legacy financial reconciliation",
  "t/feehistoryrecon": "School fees history reconciliation",
  "t/helpdeskoffice": "Support escalations",
  "t/supportstudents": "Student support",
  "t/supportreach": "Students we cannot reach",
  "t/supportsignin": "Sign-in help contacts",
  "t/contactupload": "Student contacts upload",
  "t/supportpassword": "Student password reset",
  "t/supportpwbulk": "Bulk password reset",
  "t/supportpwtickets": "Password resets from tickets",
  "t/supportpwhistory": "Password reset history",
  "t/supportpayments": "Payment support",
  "t/supportjupeb": "JUPEB student support",
  "t/supportaudit": "Support action history",
  "t/allocation": "Course allocation",
  "t/structurecheck": "Programme structure checks",
  "t/allocationtemplates": "Course allocation templates",
  "t/structureprogrammes": "Programmes and their structures",
  "x/dashboard": "Examiner workspace",
  "x/projects": "My assigned projects",
  "x/pending": "Pending reviews",
  "x/submitted": "Submitted reviews",
  "x/profile": "My profile",
  "t/extexaminers": "External examiners",
  "t/extappointments": "Examiner appointments",
  "t/extassignments": "Project assignments",
  "t/extassessments": "Assessments",
  "t/extreports": "Examiner reports",
  "t/reports": "Reports & returns",
  "t/deferments": "Deferments",
  "s/deferment": "Deferment",
  "t/studentstats": "Student statistics",
  "t/studentquery": "Student query",
  "t/examreadiness": "Examination readiness",
  "t/masterreport": "Master university report",
  "t/courseregreport": "Course registration report",
  "t/examattendance": "Examination attendance",
  "t/dbquery": "Database query",
  "t/dataquality": "Data quality",
  "t/resultviewer": "Result viewer",
  "t/resultexceptions": "Result exceptions",
  "t/resultuploads": "Result upload history",
  "t/resultcorrections": "Result corrections",
  "t/resultduplicates": "Duplicate results",
  "r/dbops": "Database Operations",
  "t/paidapplicants": "Paid Post-UTME applicants",
  "t/acceptancefees": "Acceptance fee monitor",
  "t/intakefees": "School fees readiness",
  "t/classification": "Student classification",
  "t/finanalytics": "Financial analytics",
  "t/feereport": "School fees report",
  "t/spillover": "Spillover students",
  "t/studentpaymenthistory": "Payment history",
  "t/fintransactions": "Payment transactions",
  "t/payenquiry": "Payment enquiry",
  "t/payoutstanding": "Outstanding payments",
  "t/incomereport": "Income per line item",
  "t/incomesettings": "Income report settings",
  "t/regstudents": "Student register",
  "t/regstaff": "Staff register",
  "t/sms": "SMS gateway",
  "r/lecturer": "Lecturer dashboard",
  "t/sheethistory": "Score sheet history",
  "t/coursehistory": "Course history",
  "r/notices": "Notifications",
  "t/templates": "Notification templates",
  "t/campaigns": "Campaigns and announcements",
  "t/compliance": "Biodata compliance",
  "t/myprofile": "My profile",
  "r/hod": "Head of Department",
  "t/institution": "Institution profile",
  "r/pgschool": "School of Postgraduate Studies",
  "t/pgregistration": "Registration & matriculation",
  "t/pgexams": "Course examinations",
  "t/pgclearance": "Thesis clearance",
  "t/pgsenate": "Results to Senate",
  "r/college": "College of Health Sciences",
  "t/collegepayments": "Student payment report",
  "r/mbbscoordinator": "MBBS Coordinator",
  "t/mbbscohorts": "MBBS cohorts",
  "t/mbbscohort": "MBBS cohort",
  "t/pgcalendar": "Postgraduate calendar",
  "pg/portal": "Your postgraduate application",
  "pg/apply": "Apply for a postgraduate programme",
  "jupeb/portal": "Your JUPEB record",
  "jupeb/portal/profile": "My profile",
  "jupeb/portal/admission": "Admission",
  "jupeb/portal/payments": "Payments",
  "jupeb/portal/subjects": "Subjects",
  "jupeb/portal/announcements": "Announcements",
  "jupeb/portal/idcard": "ID card",
  "jupeb/portal/timetable": "Timetable",
  "jupeb/portal/practice": "Practice tests",
  "jupeb/portal/attendance": "Attendance",
  "jupeb/portal/exams": "Examination",
  "jupeb/portal/results": "Results",
  "jupeb/portal/documents": "Documents",
  "jupeb/portal/requests": "Change requests",
  "jupeb/portal/password": "Change password",
  "jupeb/portal/support": "Help & support",
  "jupeb/dashboard": "JUPEB Office",
  "jupeb/applications": "JUPEB applications",
  "jupeb/catalogue": "JUPEB subjects and combinations",
  "jupeb/examination": "JUPEB Board & examination",
  "jupeb/ca": "JUPEB continuous assessment",
  "jupeb/results": "JUPEB results",
  "jupeb/classes": "JUPEB classes",
  "jupeb/settings": "JUPEB settings",
  "jupeb/payments": "JUPEB payments",
  "jupeb/attendance": "JUPEB attendance",
  "jupeb/calendar": "JUPEB calendar",
  "jupeb/teaching": "JUPEB teaching",
  "jupeb/requests": "JUPEB change requests",
  "jupeb/import": "Upload students from the old portal",
  "jupeb/oldpayments": "Old-portal payments",
  "jupeb/timetable": "JUPEB timetable",
  "jupeb/cbt": "JUPEB CBT examinations",
  "jupeb/bank": "JUPEB question bank",
  "jupeb/practice": "JUPEB practice tests",
  "jupeb/reports": "JUPEB reports",
  "jupeb/announcements": "JUPEB announcements",
  "jupeb/idcards": "JUPEB identity cards",
  "jupeb/passwords": "JUPEB password reset",
  "f/jupebfees": "JUPEB fees",
  "t/unpaidreg": "Registrations without fees cleared",
  /* V379: the Centre for Continuing Education */
  "a/cce": "CCE application",
  "a/preliminary": "Your application",
  "prelim/dashboard": "Preliminary and proficiency programmes",
  "prelim/config": "Preliminary and proficiency settings",
  "prelim/reports": "Preliminary and proficiency reports",
  "cce/dashboard": "CCE overview",
  "cce/upload": "CCE candidate list upload",
  "cce/imports": "CCE import history",
  "cce/candidates": "CCE candidate list",
  "cce/applications": "CCE applications",
  "cce/processing": "CCE admission processing",
  "cce/admission-list": "CCE admission list",
  "cce/students": "CCE students",
  "cce/programmes": "CCE programmes",
  "cce/session": "CCE session mapping",
  "cce/reports": "CCE reports",
  "cce/history": "CCE audit history",
  "cce/fees": "CCE applicant fees",
  "cce/calendar": "CCE calendar",
  "cce/classes": "CCE classes",
  "cce/timetable": "CCE evening timetable",
  "cce/registrations": "CCE course registration",
  "cce/attendance": "CCE attendance",
  "cce/school-fees": "CCE school fees",
  "cce/exams": "CCE examinations",
  "cce/progression": "CCE progression",
  "cce/teaching": "CCE evening classes",
};

export const TITLES: Record<string, string> = { ...PROTOTYPE_TITLES, ...OVERRIDES };

/* an office the prototype drew no menu for still signs in */
const FALLBACK: Menu = {
  label: "Office",
  home: "r/academic",
  groups: [
    { name: "Records", items: [{ id: "t/search", icon: "user", label: "Search" }, { id: "r/academic", icon: "home", label: "Dashboard" }] },
    { name: "Me", items: [{ id: "r/self", icon: "user", label: "Leave & Payslip" }] },
  ],
};

export interface Me {
  actorId: string;
  activeOffice: string | null;
  offices: string[];
  name?: string | null;
  staffNumber?: string | null;
  sessionId?: string | null;
  /** an optional sub-line for the nav foot (e.g. a student's programme); falls back to the role's unit */
  unit?: string | null;
  /** what waits in each queue, by menu item id: the count, or "!" where an act is needed (iam/me) */
  waiting?: Record<string, string> | null;
  /** a menu other than the office's own — a postgraduate signs in as a student but reads the School's sidebar */
  menu?: string | null;
  /** V606: what the person is, for the menu items that say when they show (an MBBS student: "college") */
  flags?: string[] | null;
  /** V430: "how do we reach you" — ASK while the portal holds no usable e-mail or phone for the person (iam/me) */
  contactPrompt?: ContactPromptData | null;
  /** V575: a student's contact a department uploaded and the student has not confirmed (iam/me) */
  contactConfirm?: ContactConfirmData | null;
  /** V441: a legal document (the Privacy Policy) published since the person last accepted one — asked once per version (iam/me) */
  privacyPrompt?: PolicyPromptData | null;
  /** V749: a student whose blood group is missing or not confirmed — asked on the student's dashboard until saved (iam/me) */
  bloodGroupPrompt?: BloodGroupPromptData | null;
  /** V749: a member of staff whose identity information (photograph, e-mail, blood group) is not complete — on the dashboard (iam/me) */
  identityPrompt?: StaffIdentityState | null;
}

/* the prototype drew its counts as fixtures; the portal draws what the API says is waiting, and nothing else */
function navWaiting(g: MenuGroup, waiting: Record<string, string>): number {
  let n = 0;
  for (const it of g.items) {
    const badge = waiting[it.id];
    if (!badge) continue;
    n += /^\d+$/.test(badge) ? parseInt(badge, 10) : 1;
  }
  return n;
}

function initials(label: string): string {
  const w = label.replace(/[()]/g, "").split(/[\s,]+/).filter(Boolean);
  return ((w[0]?.[0] ?? "") + (w[1]?.[0] ?? "")).toUpperCase() || "MP";
}

export function Shell({ route, me, children, sub, title }: { route: string; me: Me | null; children: ReactNode; sub?: string; title?: string }) {
  const viewing = useSupportView() !== null;
  const router = useRouter();
  const pathname = usePathname();
  // V749: the blood group and the staff identity information, asked on the acting office's dashboard only (lib/home-routes)
  const prompts = dashboardPrompts(me, pathname);
  // the next screen on its way (lib/activity): the one shown is stale until it arrives
  const staleScreen = useSyncExternalStore(onActivity, () => screensInFlight() > 0, () => false);
  // the drawer on a phone or tablet: a body class the CSS reads, mirrored here so the menu button can say whether it is open
  const [drawer, setDrawer] = useState(false);
  const openDrawer = () => { document.body.classList.add("nav-open"); setDrawer(true); };
  const closeDrawer = () => { document.body.classList.remove("nav-open"); setDrawer(false); };
  // it closes on every navigation — the Shell remounts per page, the body does not
  // the phone's University bar gives back a little height once the page scrolls, and takes it again at the top
  const [compactBar, setCompactBar] = useState(false);
  useEffect(() => {
    let compact = false;
    const onScroll = () => {
      const y = window.scrollY;
      const next = compact ? y > 8 : y > 48; // a band between, so the bar does not flicker as its own height changes the scroll
      if (next !== compact) { compact = next; setCompactBar(next); }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => { document.body.classList.remove("nav-open"); }, [pathname]);
  // open, it takes the focus to its close button and gives it back to the menu button; Escape closes it
  useEffect(() => {
    if (!drawer) return;
    document.querySelector<HTMLButtonElement>(".nav__close")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      document.body.classList.remove("nav-open");
      setDrawer(false);
      document.querySelector<HTMLButtonElement>(".menu-btn")?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);
  // the collapsed state lives on the body too; the button's label follows it after mount
  const [navSlim, setNavSlim] = useState(() => typeof document !== "undefined" && document.body.classList.contains("nav-slim"));
  const [navg, setNavg] = useState<Record<string, boolean>>({});
  const [said, setSaid] = useState<string | null>(null);
  const office = me?.activeOffice ?? null;
  const whole = (me?.menu && MENUS[me.menu]) || (office && MENUS[office]) || FALLBACK;
  // V606: an item that says when it shows is shown only to the person it is for
  const menu = { ...whole, groups: whole.groups.map((g) => ({ ...g, items: g.items.filter((it) => !it.when || (me?.flags ?? []).includes(it.when)) })) };
  const waiting = me?.waiting ?? {};
  const current = route === "r/academic" ? menu.home : route;
  const t0def = TITLES[current] ?? TITLES[route] ?? "";
  // a page may pass a live title (the sheet's own course, the lecturer's real name) and a live subtitle (the session, the record)
  const t0 = title && title.trim() ? title : t0def;
  const t1 = sub && sub.trim() ? sub : "";
  const label = me?.menu && MENUS[me.menu] ? MENUS[me.menu].label : roleLabel(office);
  const who = me?.name ?? label;
  const whoSub = me ? (me.unit || (me.name ? label : roleUnit(office) || `${me.offices.length} office${me.offices.length === 1 ? "" : "s"} held`)) : "Not signed in";
  // what waits across the whole menu, for the menu button on a phone: the counts summed, an act needed counted once
  const waitingAll = menu.groups.reduce((n, g) => n + navWaiting(g, waiting), 0);

  const isOpen = (g: MenuGroup) => {
    if (Object.prototype.hasOwnProperty.call(navg, g.name)) return !!navg[g.name];
    return !!g.open || g.items.some((it) => it.id === current);
  };
  // the crumb above the title: the menu group the page sits in, and the page as the menu names it
  const crumbGroup = menu.groups.find((g) => g.items.some((it) => it.id === current));
  const crumbItem = crumbGroup?.items.find((it) => it.id === current);
  // "/" opens the search the hint in the top bar promises — never while typing in a field
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      router.push("/search");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  function chooseOffice(code: string) {
    document.cookie = `${OFFICE_COOKIE}=${encodeURIComponent(code)}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }

  // sign out, from the top bar or the menu's foot (lib/sign-out, the one sign-out): it reads "Signing out…" from the
  // click until the sign-in page replaces this one, and a second click does nothing
  const [signingOut, setSigningOut] = useState(false);
  const leaving = useRef(false);
  async function signOut() {
    if (leaving.current) return;
    leaving.current = true;
    setSigningOut(true);
    await endSession();
  }
  const outIcon = (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 8l-4 4 4 4M6 12h9" />
    </svg>
  );

  const href = (id: string) => (id === menu.home ? "/" : ROUTES[id]);

  const slimBtn = (
    <div style={{ padding: "6px 10px 0" }}>
      <button
        className="nav__slim"
        suppressHydrationWarning
        aria-label={navSlim ? "Expand the menu" : "Collapse the menu"}
        title={navSlim ? "Expand the menu" : "Collapse the menu"}
        onClick={() => {
          setNavSlim(!navSlim);
          document.body.classList.toggle("nav-slim", !navSlim);
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 6l-6 6 6 6" />
        </svg>
      </button>
    </div>
  );

  return (
    <>
      <div className="scrim" onClick={closeDrawer} />
      <div className="shell">
        <nav className="nav" id="main-nav" aria-label="Main">
          <div className="nav__top">
            <UniversityBrand sub={label} />
            <button className="nav__close" aria-label="Close the menu" onClick={() => { closeDrawer(); document.querySelector<HTMLButtonElement>(".menu-btn")?.focus(); }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          {/* who is signed in, at the top of the drawer on a phone (the foot carries it on a desktop) */}
          <div className="nav__id">
            <div className="avatar">{initials(who)}</div>
            <div className="nav__me">
              <div className="nav__who">{who}</div>
              <div className="nav__sub">{whoSub}</div>
            </div>
          </div>

          <div className="ws">
            <label htmlFor="office">Signed in as</label>
            <select id="office" className="ws__select" value={office ?? ""} onChange={(e) => chooseOffice(e.target.value)}>
              {(me?.offices ?? []).map((o) => (
                <option key={o} value={o}>
                  {roleLabel(o)}
                </option>
              ))}
              {!office && <option value="">No office</option>}
            </select>
          </div>

          <div className="nav__list nav__list--all">
            {menu.groups.map((g) => {
              const open = isOpen(g);
              const folded = navWaiting(g, waiting);
              return (
                <div key={g.name}>
                  <button className="nav__gh" aria-expanded={open ? "true" : "false"} onClick={() => setNavg({ ...navg, [g.name]: !open })}>
                    <span className="gname">{g.name}</span>
                    {!open && folded ? <span className="gcount">{folded}</span> : null}
                    <svg className="gchev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 9l7 7 7-7" />
                    </svg>
                  </button>
                  {open && (
                    <div className="nav__list">
                      {g.items.map((it) => {
                        const inner = (
                          <>
                            <Ico name={it.icon} size={17} />
                            <span>{it.label}</span>
                            {waiting[it.id] ? <span className="nav__badge">{waiting[it.id]}</span> : null}
                          </>
                        );
                        const isCurrent = current === it.id ? "page" : undefined;
                        const to = href(it.id);
                        return to ? (
                          <Link key={it.id} href={to} className={it.tone === "urgent" ? "nav__item nav__item--urgent" : "nav__item"} aria-current={isCurrent}>
                            {inner}
                          </Link>
                        ) : (
                          <button key={it.id} className="nav__item" aria-current={isCurrent} onClick={() => setSaid(it.label)} title="Still the prototype's screen">
                            {inner}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {slimBtn}
          <div className="nav__foot">
            <div className="avatar">{initials(who)}</div>
            <div className="nav__me">
              <div className="nav__who">{who}</div>
              <div className="nav__sub">{whoSub}</div>
            </div>
            <button className="nav__out" title="Sign out" aria-label={signingOut ? "Signing out, please wait" : "Sign out"}
              aria-busy={signingOut || undefined} disabled={signingOut} onClick={() => void signOut()}>
              {outIcon}
              <span className="nav__outlbl" aria-hidden="true">{signingOut ? "Signing out…" : "Sign out"}</span>
            </button>
          </div>
          {/* V441: the one authoritative Privacy Policy, a click away on every signed-in screen; the slim rail has no room for it */}
          {!navSlim ? <div style={{ padding: "0 14px 10px", fontSize: 11, opacity: 0.75 }}><a href="/privacy-policy" target="_blank" rel="noopener" style={{ color: "inherit" }}>Privacy policy</a></div> : null}
        </nav>

        <div className="main">
          {/* on a phone or tablet, where the side navigation folds into a drawer: the University's bar, as its website heads
              every page — the crest and the name, the search, and the menu — held at the top while the page scrolls */}
          <header className={`mbar${compactBar ? " mbar--compact" : ""}`}>
            <UniversityBrand variant="bar" href={href(menu.home) ?? "/"} />
            <button className="mbar__btn" aria-label="Search" title="Search records" onClick={() => router.push("/search")}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
            </button>
            <button className="mbar__btn menu-btn" aria-controls="main-nav" aria-expanded={drawer}
              aria-label={waitingAll ? `Open the menu: ${waitingAll} waiting` : "Open the menu"} onClick={openDrawer}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
              {waitingAll ? <span className="menu-btn__badge" aria-hidden="true">{waitingAll > 99 ? "99+" : waitingAll}</span> : null}
            </button>
          </header>
          <header className="topbar">
            <div className="topbar__t">
              {crumbGroup && crumbItem && crumbItem.label !== t0 ? (
                <nav className="crumb" aria-label="Breadcrumb"><span>{crumbGroup.name}</span><span className="crumb__s" aria-hidden="true">›</span><span>{crumbItem.label}</span></nav>
              ) : crumbGroup ? (
                <nav className="crumb" aria-label="Breadcrumb"><span>{crumbGroup.name}</span></nav>
              ) : null}
              <h1>{t0}</h1>
              {t1 ? <div className="sub">{t1}</div> : null}
            </div>
            {me ? <ManualHelp route={route} menu={me.menu ?? null} /> : null}
            <button className="topsrch" aria-label="Search" title="Search records (/)" onClick={() => router.push("/search")}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <span>Search records</span>
              <kbd>/</kbd>
            </button>
            {/* the person signed in, then sign out: always at the top right of a signed-in screen, on a phone as on a desktop
                (a phone shows the sign-out alone; who is signed in heads its menu) */}
            {me ? <AccountMenu who={who} label={label} initials={initials(who)} /> : null}
            {me ? (
              <Btn kind="ghost" className="topout" onClick={signOut} busy={signingOut} busyLabel="Signing out…" title="Sign out of the portal">
                {outIcon}
                <span className="topout__l">Sign out</span>
              </Btn>
            ) : null}
          </header>
          {/* the shown screen dimmed and aria-busy while the next one is on its way (a filter, a page, a link) */}
          <div className="content" aria-busy={staleScreen || undefined} data-stale={staleScreen ? "" : undefined}>
            {said && (
              <div className="notice notice--info">
                <Ico name="alert" size={18} stroke="var(--chrome)" w={2} />
                <div>
                  <div className="notice__t">{said} is still the prototype&rsquo;s screen</div>
                  <p>
                    The portal is built screen by screen against the API and the database. Until this one arrives,
                    it is the prototype&rsquo;s, exactly as designed.
                  </p>
                  <div className="notice__a">
                    <button className="btn btn--ghost btn--sm" onClick={() => setSaid(null)}>
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}
            {/* V521: ICT Support viewing the student's portal: said on every screen; the student's own prompts are the student's to answer */}
            <SupportViewBanner />
            {/* V749: what the staff identity card still needs, at the top of the dashboard until it is done; the blood group asked in a
                dialog on each visit to the dashboard until it is saved (beneath the privacy policy's, which is answered first) */}
            {!viewing && prompts.missing.length ? <IdentityPanel missing={prompts.missing} /> : null}
            {!viewing && me?.contactPrompt && me.contactPrompt.state === "ASK" ? <ContactPrompt p={me.contactPrompt} /> : null}
            {!viewing && me?.contactConfirm ? <ContactConfirm c={me.contactConfirm} /> : null}
            {!viewing && prompts.blood ? <BloodGroupPrompt kind={prompts.blood.kind} current={prompts.blood.current} /> : null}
            {!viewing && me?.privacyPrompt && me.privacyPrompt.documents.length ? <PolicyPrompt p={me.privacyPrompt} /> : null}
            <IdleWatch />
            <ShellTitle.Provider value={t0}>{children}</ShellTitle.Provider>
          </div>
        </div>
      </div>
    </>
  );
}
