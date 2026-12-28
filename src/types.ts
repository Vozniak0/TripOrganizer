export type ViewId =
  | 'dashboard'
  | 'music'
  | 'expenses'
  | 'notes'
  | 'tables'
  | 'schedule'
  | 'polls'
  | 'packing'
  | 'crew';

export interface TripMeta {
  id: number;
  title: string;
  location: string;
  start_date: string;
  end_date: string;
  description: string;
  accent_label: string;
  updated_at: string;
}

export interface Participant {
  id: number;
  name: string;
  role: string;
  color: string;
  note: string;
  blik?: string;
  created_at: string;
}

export type TrackPlatform = 'youtube' | 'spotify' | 'other' | 'none';
export type TrackStatus = 'playing' | 'queued' | 'history';

export interface Track {
  id: number;
  title: string;
  artist: string;
  url: string;
  platform: TrackPlatform;
  embed_url: string | null;
  added_by: string;
  tags: string[];
  votes: number;
  status: TrackStatus;
  position: number;
  played_at: string | null;
  created_at: string;
  myVote: -1 | 0 | 1;
}

export interface Expense {
  id: number;
  title: string;
  amount_grosz: number;
  category: string;
  date: string;
  paid_by: string;
  participants: string[];
  note: string;
  created_at: string;
}

export interface SettlementMark {
  id: number;
  from_name: string;
  to_name: string;
  amount_grosz: number;
  note: string;
  settled_at: string;
}

export interface PersonBalance {
  name: string;
  paidGrosz: number;
  shareGrosz: number;
  settledSentGrosz: number;
  settledReceivedGrosz: number;
  rawNetGrosz: number;
  netGrosz: number;
}

export interface Transfer {
  fromName: string;
  toName: string;
  amountGrosz: number;
}

export interface SettlementSummary {
  totalGrosz: number;
  balances: PersonBalance[];
  transfers: Transfer[];
}

export type NoteColor = 'neutral' | 'lime' | 'sky' | 'amber' | 'violet' | 'rose';

export interface Note {
  id: number;
  title: string;
  content: string;
  color: NoteColor;
  pinned: boolean;
  author: string;
  created_at: string;
  updated_at: string;
}

export type ColumnType = 'text' | 'number' | 'currency' | 'checkbox' | 'status' | 'date' | 'person';

export interface TableColumn {
  id: string;
  label: string;
  type: ColumnType;
  options?: string[];
}

export type TableRowData = Record<string, string | number | boolean | null | undefined> & { id: string };

export interface CustomTable {
  id: number;
  name: string;
  description: string;
  icon: string;
  columns: TableColumn[];
  rows: TableRowData[];
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ScheduleItem {
  id: number;
  day_date: string;
  time_start: string;
  time_end: string;
  title: string;
  location: string;
  category: string;
  description: string;
  map_url: string;
  created_at: string;
}

export interface PollOption {
  id: string;
  label: string;
}

export interface Poll {
  id: number;
  question: string;
  options: PollOption[];
  multiple: boolean;
  closed: boolean;
  created_by: string;
  created_at: string;
  counts: Record<string, number>;
  totalVotes: number;
  uniqueVoters: number;
  myVotes: string[];
}

export interface PackingItem {
  id: number;
  label: string;
  scope: 'shared' | 'personal';
  owner: string;
  category: string;
  qty: string;
  checked: boolean;
  created_at: string;
}

export interface ActivityItem {
  id: number;
  type: string;
  summary: string;
  actor: string;
  created_at: string;
}

export interface ExpenseAuditItem {
  id: number;
  expense_id: number | null;
  action: 'created' | 'updated' | 'deleted';
  summary: string;
  actor: string;
  role: 'admin' | 'member';
  created_at: string;
}

export interface AppState {
  tripMeta: TripMeta;
  participants: Participant[];
  tracks: Track[];
  expenses: Expense[];
  settlementMarks: SettlementMark[];
  settlementSummary: SettlementSummary;
  notes: Note[];
  tables: CustomTable[];
  scheduleItems: ScheduleItem[];
  polls: Poll[];
  packingItems: PackingItem[];
  activity: ActivityItem[];
  expenseAudit: ExpenseAuditItem[];
}

export interface NetworkInfo {
  port: number;
  mode?: string;
  role?: 'admin' | 'member';
  localhostUrl: string;
  lanUrls: string[];
  primaryUrl: string;
  inviteUrl?: string;
  adminInviteUrl?: string;
  qrSvg: string;
}
