export interface CandidateProfile {
  candidate_id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  location: string;
  linkedin?: string | null;
  github?: string | null;
  portfolio_url?: string | null;
}

export interface FillStep {
  id: string;
  label: string;
  status: "pending" | "filled" | "needs_review" | "skipped";
}

export interface AutofillReport {
  url: string;
  progress: number;
  steps: FillStep[];
}


export interface PendingHandoff {
  applicationId: string;
  jobTitle: string;
  company: string;
  applyUrl: string;
  pdfUrl: string;
  resumeFilename: string;
  profile: CandidateProfile;
  answers?: Record<string, string>;
  createdAt: number;
}