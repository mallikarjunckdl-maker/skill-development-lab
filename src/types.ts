export type TagColor = 'blue' | 'green' | 'red' | 'yellow' | 'purple' | 'orange';

export type NavView =
  | 'dashboard'
  | 'all'
  | 'pinned'
  | 'archived'
  | 'tags'
  | 'trash'
  | 'settings';

export type SortOption = 'updated' | 'created' | 'title';

export type ThemeMode = 'light' | 'dark';

export interface User {
  id: number;
  name: string;
  email: string;
  created_at: string;
}

export interface TagSummary {
  id: number;
  name: string;
  color: TagColor;
}

export interface Tag extends TagSummary {
  user_id: number;
  created_at: string;
  note_count: number;
}

export interface Note {
  id: number;
  user_id: number;
  title: string;
  content: string;
  is_pinned: boolean;
  is_archived: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  tags: TagSummary[];
}

export interface DashboardStats {
  total_notes: number;
  total_tags: number;
  pinned_notes: number;
  archived_notes: number;
  trash_notes: number;
  updated_this_week: number;
}

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  text: string;
}
