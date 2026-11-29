/** GET /api/v1/student/students/{id}/figures: the three figures an office's student page shows beside the record — the session's
 *  school fees (absent for an office that does not read them), the CGPA and the standing; the same figures as the student's own
 *  dashboard, read without it. */
export interface StudentFigures {
  session: string;
  fees?: { session: string; due: number; paid: number; balance: number; hasArrears: boolean };
  cgpa?: number | null;
  standing?: string | null;
}
