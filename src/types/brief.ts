export type ItemStatus = 'confirmed' | 'unclear' | 'missing';
export type Priority = 'P1' | 'P2' | 'P3';
export type CategoryState = 'covered' | 'partial' | 'missing';

export interface AnalysisItem {
  id: string;
  status: ItemStatus;
  text: string;
  quote?: string;
  quoteStart?: number;
  quoteEnd?: number;
  quoteVerified?: boolean;
  reason?: string;
  priority?: Priority;
  category?: string;
  sourceIndex?: number;
  confidence?: 'explicit' | 'qualified' | 'inferred' | 'user';
  kind?: 'deliverable' | 'feature' | 'timeline' | 'budget' | 'revision' | 'asset' | 'handover' | 'constraint' | 'restriction' | 'conditional' | 'optional' | 'vague' | 'missing' | 'requirement';
  edited?: boolean;
}

export interface ChecklistItem {
  id?: string;
  text: string;
  ref: string;
  done: boolean;
}

export interface ClientQuestion {
  id?: string;
  priority: Priority;
  text: string;
  resolves: string;
  category?: string;
}

export interface CategoryCoverage {
  id: string;
  topic: string;
  priority: Priority;
  state: CategoryState;
  detail: string;
  matchedQuotes: string[];
  question?: string;
}

export interface BriefData {
  source: string;
  items: AnalysisItem[];
  checklist: ChecklistItem[];
  questions: ClientQuestion[];
  coverage?: CategoryCoverage[];
}

export interface AttachedImage {
  name: string;
  data: string;
}

export interface HistoryEntry {
  id: string;
  ts: number;
  title?: string;
  input: string;
  brief: BriefData;
  imgs: AttachedImage[];
}

export interface DraftState {
  input: string;
  brief: BriefData;
  cur: string | null;
  imgs: AttachedImage[];
}

export interface UserProfile {
  name: string;
  key: string;
  created: number;
  email: string | null;
  emailVerified: boolean;
  phone: string | null;
  phoneVerified: boolean;
}

export interface SessionInfo {
  id: string;
  current: boolean;
  created: number;
  lastSeen: number;
  exp: number;
  userAgent: string;
}

export interface OtpProvidersStatus {
  email: {
    configured: boolean;
    provider: 'resend' | 'smtp' | null;
  };
  sms: {
    configured: boolean;
    provider: 'twilio' | null;
  };
}

export interface ShareRecord {
  id: string;
  title: string;
  created: number;
  exp: number;
  brief: BriefData;
  imageCount: number;
}
