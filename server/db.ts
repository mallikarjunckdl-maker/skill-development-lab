import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { TagColor } from './validation.ts';

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  created_at: string;
}

export interface TagRecord {
  id: number;
  user_id: number;
  name: string;
  color: TagColor;
  created_at: string;
  note_count: number;
}

export interface NoteRecord {
  id: number;
  user_id: number;
  title: string;
  content: string;
  is_pinned: boolean;
  is_archived: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  tags: Array<{ id: number; name: string; color: TagColor }>;
}

export interface NoteFilters {
  scope?: 'all' | 'active' | 'pinned' | 'archived' | 'trash';
  q?: string;
  tagIds?: number[];
  sort?: 'updated' | 'created' | 'title';
}

export interface DashboardStats {
  total_notes: number;
  total_tags: number;
  pinned_notes: number;
  archived_notes: number;
  trash_notes: number;
  updated_this_week: number;
}

export const DEMO_EMAIL = 'demo@quicknotestagger.app';

const DEFAULT_DB_PATH = path.resolve(process.cwd(), 'data', 'quicknotes.db');
const configuredPath = process.env.SQLITE_DB_PATH
  ? path.resolve(process.cwd(), process.env.SQLITE_DB_PATH)
  : DEFAULT_DB_PATH;

fs.mkdirSync(path.dirname(configuredPath), { recursive: true });

export const db = new DatabaseSync(configuredPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    is_pinned INTEGER NOT NULL DEFAULT 0 CHECK (is_pinned IN (0, 1)),
    is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL COLLATE NOCASE,
    color TEXT NOT NULL DEFAULT 'blue'
      CHECK (color IN ('blue', 'green', 'red', 'yellow', 'purple', 'orange')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, name)
  );

  CREATE TABLE IF NOT EXISTS note_tags (
    note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
    tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (note_id, tag_id)
  );

  CREATE TABLE IF NOT EXISTS revoked_tokens (
    jti TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_notes_user_state
    ON notes(user_id, is_deleted, is_archived, is_pinned, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_notes_user_created
    ON notes(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_tags_user_id
    ON tags(user_id);
  CREATE INDEX IF NOT EXISTS idx_note_tags_tag_id
    ON note_tags(tag_id);
  CREATE INDEX IF NOT EXISTS idx_note_tags_note_id
    ON note_tags(note_id);
`);

function toIso(ts: unknown): string {
  const value = String(ts ?? '');
  if (!value) return new Date().toISOString();
  if (value.includes('T')) return value;
  return `${value.replace(' ', 'T')}Z`;
}

function mapUser(row: Record<string, unknown>): PublicUser {
  return {
    id: Number(row.id),
    name: String(row.name),
    email: String(row.email),
    created_at: toIso(row.created_at),
  };
}

function mapTag(row: Record<string, unknown>): TagRecord {
  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    name: String(row.name),
    color: String(row.color) as TagColor,
    created_at: toIso(row.created_at),
    note_count: Number(row.note_count ?? 0),
  };
}

function getTagsForNotes(noteIds: number[]): Map<number, Array<{ id: number; name: string; color: TagColor }>> {
  const map = new Map<number, Array<{ id: number; name: string; color: TagColor }>>();
  if (noteIds.length === 0) return map;

  const placeholders = noteIds.map(() => '?').join(', ');
  const stmt = db.prepare(`
    SELECT nt.note_id, t.id, t.name, t.color
    FROM note_tags nt
    INNER JOIN tags t ON t.id = nt.tag_id
    WHERE nt.note_id IN (${placeholders})
    ORDER BY t.name COLLATE NOCASE ASC
  `);
  const rows = stmt.all(...noteIds);
  for (const row of rows) {
    const noteId = Number(row.note_id);
    const list = map.get(noteId) ?? [];
    list.push({
      id: Number(row.id),
      name: String(row.name),
      color: String(row.color) as TagColor,
    });
    map.set(noteId, list);
  }
  return map;
}

function attachTagsToNotes(rows: Array<Record<string, unknown>>): NoteRecord[] {
  const ids = rows.map((r) => Number(r.id));
  const tagMap = getTagsForNotes(ids);
  return rows.map((row) => {
    const id = Number(row.id);
    return {
      id,
      user_id: Number(row.user_id),
      title: String(row.title),
      content: String(row.content),
      is_pinned: Number(row.is_pinned) === 1,
      is_archived: Number(row.is_archived) === 1,
      is_deleted: Number(row.is_deleted) === 1,
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
      tags: tagMap.get(id) ?? [],
    };
  });
}

// Token revocation
export function revokeToken(jti: string, expiresAt: number): void {
  db.prepare('INSERT OR REPLACE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)').run(jti, expiresAt);
}

export function isTokenRevoked(jti: string): boolean {
  const row = db.prepare('SELECT 1 FROM revoked_tokens WHERE jti = ? LIMIT 1').get(jti);
  return Boolean(row);
}

export function pruneExpiredRevocations(): void {
  const now = Math.floor(Date.now() / 1000);
  db.prepare('DELETE FROM revoked_tokens WHERE expires_at < ?').run(now);
}

// Users
export function findUserByEmail(email: string): (PublicUser & { password_hash: string }) | null {
  const row = db
    .prepare('SELECT id, name, email, password_hash, created_at FROM users WHERE email = ? LIMIT 1')
    .get(email.toLowerCase());
  if (!row) return null;
  return { ...mapUser(row), password_hash: String(row.password_hash) };
}

export function findUserById(id: number): (PublicUser & { password_hash: string }) | null {
  const row = db
    .prepare('SELECT id, name, email, password_hash, created_at FROM users WHERE id = ? LIMIT 1')
    .get(id);
  if (!row) return null;
  return { ...mapUser(row), password_hash: String(row.password_hash) };
}

export function createUser(name: string, email: string, passwordHash: string): PublicUser {
  const res = db
    .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run(name, email.toLowerCase(), passwordHash);
  const created = findUserById(Number(res.lastInsertRowid));
  if (!created) throw new Error('Failed to load created user.');
  const { password_hash: _ignored, ...publicUser } = created;
  return publicUser;
}

export function updateUserName(userId: number, name: string): PublicUser | null {
  db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, userId);
  const updated = findUserById(userId);
  if (!updated) return null;
  const { password_hash: _ignored, ...publicUser } = updated;
  return publicUser;
}

export function updateUserPassword(userId: number, passwordHash: string): void {
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
}

// Tags
export function listTags(userId: number): TagRecord[] {
  const rows = db
    .prepare(`
      SELECT
        t.id,
        t.user_id,
        t.name,
        t.color,
        t.created_at,
        COUNT(CASE WHEN n.is_deleted = 0 AND n.is_archived = 0 THEN nt.note_id ELSE NULL END) AS note_count
      FROM tags t
      LEFT JOIN note_tags nt ON nt.tag_id = t.id
      LEFT JOIN notes n ON n.id = nt.note_id AND n.user_id = t.user_id
      WHERE t.user_id = ?
      GROUP BY t.id
      ORDER BY t.name COLLATE NOCASE ASC
    `)
    .all(userId);
  return rows.map(mapTag);
}

export function findTagByIdForUser(userId: number, tagId: number): TagRecord | null {
  const row = db
    .prepare(`
      SELECT
        t.id,
        t.user_id,
        t.name,
        t.color,
        t.created_at,
        COUNT(CASE WHEN n.is_deleted = 0 AND n.is_archived = 0 THEN nt.note_id ELSE NULL END) AS note_count
      FROM tags t
      LEFT JOIN note_tags nt ON nt.tag_id = t.id
      LEFT JOIN notes n ON n.id = nt.note_id AND n.user_id = t.user_id
      WHERE t.user_id = ? AND t.id = ?
      GROUP BY t.id
      LIMIT 1
    `)
    .get(userId, tagId);
  return row ? mapTag(row) : null;
}

export function createTag(userId: number, name: string, color: TagColor): TagRecord {
  const res = db
    .prepare('INSERT INTO tags (user_id, name, color) VALUES (?, ?, ?)')
    .run(userId, name, color);
  const tag = findTagByIdForUser(userId, Number(res.lastInsertRowid));
  if (!tag) throw new Error('Failed to load created tag.');
  return tag;
}

export function updateTag(
  userId: number,
  tagId: number,
  updates: { name?: string; color?: TagColor },
): TagRecord | null {
  const existing = findTagByIdForUser(userId, tagId);
  if (!existing) return null;

  const nextName = updates.name ?? existing.name;
  const nextColor = updates.color ?? existing.color;
  db.prepare('UPDATE tags SET name = ?, color = ? WHERE id = ? AND user_id = ?').run(
    nextName,
    nextColor,
    tagId,
    userId,
  );
  return findTagByIdForUser(userId, tagId);
}

export function deleteTag(userId: number, tagId: number): boolean {
  const res = db.prepare('DELETE FROM tags WHERE id = ? AND user_id = ?').run(tagId, userId);
  return Number(res.changes) > 0;
}

function filterOwnedTagIds(userId: number, requestedIds: number[]): number[] {
  const unique = Array.from(new Set(requestedIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (unique.length === 0) return [];
  const placeholders = unique.map(() => '?').join(', ');
  const rows = db
    .prepare(`SELECT id FROM tags WHERE user_id = ? AND id IN (${placeholders})`)
    .all(userId, ...unique);
  return rows.map((r) => Number(r.id));
}

function syncNoteTags(userId: number, noteId: number, tagIds: number[]): void {
  const validIds = filterOwnedTagIds(userId, tagIds);
  db.prepare('DELETE FROM note_tags WHERE note_id = ?').run(noteId);
  const insert = db.prepare('INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)');
  for (const tagId of validIds) {
    insert.run(noteId, tagId);
  }
}

// Notes
export function listNotes(userId: number, filters: NoteFilters = {}): NoteRecord[] {
  const conditions: string[] = ['n.user_id = ?'];
  const params: unknown[] = [userId];

  const scope = filters.scope ?? 'active';
  if (scope === 'active') {
    conditions.push('n.is_deleted = 0', 'n.is_archived = 0');
  } else if (scope === 'pinned') {
    conditions.push('n.is_deleted = 0', 'n.is_archived = 0', 'n.is_pinned = 1');
  } else if (scope === 'archived') {
    conditions.push('n.is_deleted = 0', 'n.is_archived = 1');
  } else if (scope === 'trash') {
    conditions.push('n.is_deleted = 1');
  }
  // scope === 'all' returns all non-deleted notes across active + archived unless specified
  else if (scope === 'all') {
    conditions.push('n.is_deleted = 0');
  }

  const trimmedQuery = filters.q?.trim();
  if (trimmedQuery) {
    const pattern = `%${trimmedQuery}%`;
    conditions.push(`(
      n.title LIKE ? COLLATE NOCASE
      OR n.content LIKE ? COLLATE NOCASE
      OR EXISTS (
        SELECT 1
        FROM note_tags nt_s
        INNER JOIN tags t_s ON t_s.id = nt_s.tag_id
        WHERE nt_s.note_id = n.id
          AND t_s.user_id = n.user_id
          AND t_s.name LIKE ? COLLATE NOCASE
      )
    )`);
    params.push(pattern, pattern, pattern);
  }

  if (filters.tagIds && filters.tagIds.length > 0) {
    const ownedTagIds = filterOwnedTagIds(userId, filters.tagIds);
    if (ownedTagIds.length === 0) {
      return [];
    }
    const placeholders = ownedTagIds.map(() => '?').join(', ');
    // Require note to match ALL selected tags so multi-tag filtering narrows results accurately
    conditions.push(`(
      SELECT COUNT(DISTINCT nt_f.tag_id)
      FROM note_tags nt_f
      WHERE nt_f.note_id = n.id AND nt_f.tag_id IN (${placeholders})
    ) = ?`);
    params.push(...ownedTagIds, ownedTagIds.length);
  }

  let orderClause = 'n.is_pinned DESC, n.updated_at DESC, n.id DESC';
  if (filters.sort === 'created') {
    orderClause = 'n.is_pinned DESC, n.created_at DESC, n.id DESC';
  } else if (filters.sort === 'title') {
    orderClause = 'n.is_pinned DESC, n.title COLLATE NOCASE ASC, n.updated_at DESC';
  }

  const sql = `
    SELECT n.id, n.user_id, n.title, n.content, n.is_pinned, n.is_archived, n.is_deleted, n.created_at, n.updated_at
    FROM notes n
    WHERE ${conditions.join(' AND ')}
    ORDER BY ${orderClause}
  `;
  const rows = db.prepare(sql).all(...params);
  return attachTagsToNotes(rows);
}

export function getNoteByIdForUser(userId: number, noteId: number): NoteRecord | null {
  const row = db
    .prepare(`
      SELECT id, user_id, title, content, is_pinned, is_archived, is_deleted, created_at, updated_at
      FROM notes
      WHERE id = ? AND user_id = ?
      LIMIT 1
    `)
    .get(noteId, userId);
  if (!row) return null;
  return attachTagsToNotes([row])[0] ?? null;
}

export function createNote(
  userId: number,
  input: {
    title: string;
    content: string;
    is_pinned?: boolean;
    is_archived?: boolean;
    tag_ids?: number[];
  },
): NoteRecord {
  const now = new Date().toISOString();
  const res = db
    .prepare(`
      INSERT INTO notes (user_id, title, content, is_pinned, is_archived, is_deleted, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 0, ?, ?)
    `)
    .run(
      userId,
      input.title,
      input.content,
      input.is_pinned ? 1 : 0,
      input.is_archived ? 1 : 0,
      now,
      now,
    );
  const noteId = Number(res.lastInsertRowid);
  if (input.tag_ids && input.tag_ids.length > 0) {
    syncNoteTags(userId, noteId, input.tag_ids);
  }
  const note = getNoteByIdForUser(userId, noteId);
  if (!note) throw new Error('Failed to load created note.');
  return note;
}

export function updateNote(
  userId: number,
  noteId: number,
  updates: {
    title?: string;
    content?: string;
    is_pinned?: boolean;
    is_archived?: boolean;
    is_deleted?: boolean;
    tag_ids?: number[];
  },
): NoteRecord | null {
  const existing = getNoteByIdForUser(userId, noteId);
  if (!existing) return null;

  const nextTitle = updates.title ?? existing.title;
  const nextContent = updates.content ?? existing.content;
  const nextDeleted = updates.is_deleted ?? existing.is_deleted;
  let nextArchived = updates.is_archived ?? existing.is_archived;
  let nextPinned = updates.is_pinned ?? existing.is_pinned;

  // Keep flags mutually consistent
  if (nextDeleted) {
    nextPinned = false;
  }
  if (nextArchived) {
    nextPinned = false;
  }
  if (updates.is_pinned === true) {
    nextArchived = false;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE notes
    SET title = ?, content = ?, is_pinned = ?, is_archived = ?, is_deleted = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    nextTitle,
    nextContent,
    nextPinned ? 1 : 0,
    nextArchived ? 1 : 0,
    nextDeleted ? 1 : 0,
    now,
    noteId,
    userId,
  );

  if (updates.tag_ids !== undefined) {
    syncNoteTags(userId, noteId, updates.tag_ids);
  }

  return getNoteByIdForUser(userId, noteId);
}

export function deleteNote(userId: number, noteId: number, permanent: boolean): boolean {
  if (permanent) {
    const res = db.prepare('DELETE FROM notes WHERE id = ? AND user_id = ?').run(noteId, userId);
    return Number(res.changes) > 0;
  }
  const existing = getNoteByIdForUser(userId, noteId);
  if (!existing) return false;
  if (existing.is_deleted) {
    const res = db.prepare('DELETE FROM notes WHERE id = ? AND user_id = ?').run(noteId, userId);
    return Number(res.changes) > 0;
  }
  const now = new Date().toISOString();
  const res = db
    .prepare(
      'UPDATE notes SET is_deleted = 1, is_pinned = 0, updated_at = ? WHERE id = ? AND user_id = ?',
    )
    .run(now, noteId, userId);
  return Number(res.changes) > 0;
}

export function emptyTrash(userId: number): number {
  const res = db.prepare('DELETE FROM notes WHERE user_id = ? AND is_deleted = 1').run(userId);
  return Number(res.changes);
}

export function getDashboardStats(userId: number): DashboardStats {
  const noteCounts = db
    .prepare(`
      SELECT
        SUM(CASE WHEN is_deleted = 0 AND is_archived = 0 THEN 1 ELSE 0 END) AS total_notes,
        SUM(CASE WHEN is_deleted = 0 AND is_archived = 0 AND is_pinned = 1 THEN 1 ELSE 0 END) AS pinned_notes,
        SUM(CASE WHEN is_deleted = 0 AND is_archived = 1 THEN 1 ELSE 0 END) AS archived_notes,
        SUM(CASE WHEN is_deleted = 1 THEN 1 ELSE 0 END) AS trash_notes
      FROM notes
      WHERE user_id = ?
    `)
    .get(userId);

  const tagCountRow = db
    .prepare('SELECT COUNT(*) AS total_tags FROM tags WHERE user_id = ?')
    .get(userId);

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const weekRow = db
    .prepare(`
      SELECT COUNT(*) AS updated_this_week
      FROM notes
      WHERE user_id = ? AND is_deleted = 0 AND updated_at >= ?
    `)
    .get(userId, sevenDaysAgo);

  return {
    total_notes: Number(noteCounts?.total_notes ?? 0),
    pinned_notes: Number(noteCounts?.pinned_notes ?? 0),
    archived_notes: Number(noteCounts?.archived_notes ?? 0),
    trash_notes: Number(noteCounts?.trash_notes ?? 0),
    total_tags: Number(tagCountRow?.total_tags ?? 0),
    updated_this_week: Number(weekRow?.updated_this_week ?? 0),
  };
}

// Seed rich workspace for a new demo user without putting any static plaintext password in source
export function ensureDemoUserAndSeed(): PublicUser {
  const existing = findUserByEmail(DEMO_EMAIL);
  if (existing) {
    const { password_hash: _ignored, ...publicUser } = existing;
    return publicUser;
  }

  // Generate an unguessable hash for the demo-only record (accessed via /api/auth/demo)
  const salt = crypto.randomBytes(16).toString('hex');
  const randomSecret = crypto.randomBytes(24).toString('hex');
  const passwordHash = `${salt}:${crypto.scryptSync(randomSecret, salt, 64).toString('hex')}`;

  const user = createUser('Alex Rivera', DEMO_EMAIL, passwordHash);

  const tagSeeds: Array<{ name: string; color: TagColor }> = [
    { name: 'Work', color: 'blue' },
    { name: 'Personal', color: 'green' },
    { name: 'Urgent', color: 'red' },
    { name: 'Ideas', color: 'yellow' },
    { name: 'Reading', color: 'purple' },
    { name: 'Design', color: 'orange' },
  ];

  const tagIds: Record<string, number> = {};
  for (const seed of tagSeeds) {
    const created = createTag(user.id, seed.name, seed.color);
    tagIds[seed.name] = created.id;
  }

  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 60 * 60 * 1000).toISOString();

  const noteSeeds: Array<{
    title: string;
    content: string;
    is_pinned: boolean;
    is_archived: boolean;
    is_deleted: boolean;
    createdAt: string;
    updatedAt: string;
    tags: string[];
  }> = [
    {
      title: 'Q1 Product Roadmap & Milestones',
      content:
        'Priorities for the next 6 weeks:\n• Ship multi-tag intersection filtering across Dashboard and All Notes.\n• Finalize onboarding checklist so new teammates create their first tagged note within 60 seconds.\n• Schedule accessibility audit covering keyboard shortcuts and dark theme contrast.\n\nReview meeting: Thursday 10:00 AM with Design & Engineering.',
      is_pinned: true,
      is_archived: false,
      is_deleted: false,
      createdAt: hoursAgo(96),
      updatedAt: hoursAgo(2),
      tags: ['Work', 'Urgent'],
    },
    {
      title: 'Interface Color & Typography Notes',
      content:
        'Keep surfaces balanced around a 60-30-10 ratio: light neutral canvas (#F6F7F9), crisp white single-elevation cards, and cobalt blue (#2563EB) strictly for primary actions and active navigation.\n\nUse tabular numerals for all note counts, timestamps, and tag summaries to keep alignment razor sharp.',
      is_pinned: true,
      is_archived: false,
      is_deleted: false,
      createdAt: hoursAgo(120),
      updatedAt: hoursAgo(5),
      tags: ['Design', 'Work'],
    },
    {
      title: 'Weekend Reading List',
      content:
        '1. Designing Data-Intensive Applications — Finish chapter 5 on replication lag.\n2. The Design of Everyday Things — Re-read the signifiers & affordances section.\n3. Essays on calm software tools and thoughtful defaults for personal knowledge apps.',
      is_pinned: false,
      is_archived: false,
      is_deleted: false,
      createdAt: hoursAgo(160),
      updatedAt: hoursAgo(14),
      tags: ['Reading', 'Personal'],
    },
    {
      title: 'Quick Capture Workflow Ideas',
      content:
        'Explore adding a compact keyboard palette (Cmd/Ctrl + K) to jump directly to any tag or note title. Also consider a printable markdown export option for weekly retrospectives and meeting recaps.',
      is_pinned: false,
      is_archived: false,
      is_deleted: false,
      createdAt: hoursAgo(210),
      updatedAt: hoursAgo(22),
      tags: ['Ideas', 'Design'],
    },
    {
      title: 'Weekly Sync Action Items',
      content:
        '• Share updated API contract doc with frontend owners.\n• Confirm password change flow validates minimum length and rejects identical passwords.\n• Clean up stale draft notes before Friday demo.',
      is_pinned: false,
      is_archived: false,
      is_deleted: false,
      createdAt: hoursAgo(260),
      updatedAt: hoursAgo(38),
      tags: ['Work'],
    },
    {
      title: 'Home Studio Desk Refresh',
      content:
        'Measurements: 160 × 75 cm walnut top.\nItems to pick up: warm monitor light bar, braided USB-C cable, and two ceramic trays for notebooks and fountain pens.',
      is_pinned: false,
      is_archived: false,
      is_deleted: false,
      createdAt: hoursAgo(340),
      updatedAt: hoursAgo(72),
      tags: ['Personal', 'Ideas'],
    },
    {
      title: 'Autumn Conference Summary',
      content:
        'Key takeaway from the keynote: fast local search combined with predictable tagging consistently outperforms complex folder hierarchies for everyday recall.',
      is_pinned: false,
      is_archived: true,
      is_deleted: false,
      createdAt: hoursAgo(500),
      updatedAt: hoursAgo(420),
      tags: ['Reading', 'Work'],
    },
    {
      title: 'Scratchpad — Old Launch Copy',
      content:
        'Early headline drafts kept in Trash just in case we want to revisit the concise tagline wording.',
      is_pinned: false,
      is_archived: false,
      is_deleted: true,
      createdAt: hoursAgo(620),
      updatedAt: hoursAgo(540),
      tags: ['Ideas'],
    },
  ];

  for (const seed of noteSeeds) {
    const res = db
      .prepare(`
        INSERT INTO notes (user_id, title, content, is_pinned, is_archived, is_deleted, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        user.id,
        seed.title,
        seed.content,
        seed.is_pinned ? 1 : 0,
        seed.is_archived ? 1 : 0,
        seed.is_deleted ? 1 : 0,
        seed.createdAt,
        seed.updatedAt,
      );
    const noteId = Number(res.lastInsertRowid);
    const ids = seed.tags.map((name) => tagIds[name]).filter((id): id is number => Boolean(id));
    syncNoteTags(user.id, noteId, ids);
  }

  return user;
}
