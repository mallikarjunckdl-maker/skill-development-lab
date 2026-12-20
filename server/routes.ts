import { Router, type Response } from 'express';
import {
  hashPassword,
  requireAuth,
  signToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth.ts';
import {
  DEMO_EMAIL,
  createNote,
  createTag,
  createUser,
  deleteNote,
  deleteTag,
  emptyTrash,
  ensureDemoUserAndSeed,
  findTagByIdForUser,
  findUserByEmail,
  findUserById,
  getDashboardStats,
  getNoteByIdForUser,
  listNotes,
  listTags,
  revokeToken,
  updateNote,
  updateTag,
  updateUserName,
  updateUserPassword,
} from './db.ts';
import {
  changePasswordSchema,
  createNoteSchema,
  createTagSchema,
  formatZodError,
  loginSchema,
  parsePositiveInt,
  registerSchema,
  updateNoteSchema,
  updateProfileSchema,
  updateTagSchema,
} from './validation.ts';

export const apiRouter = Router();

function parseScope(raw: unknown): 'all' | 'active' | 'pinned' | 'archived' | 'trash' {
  if (raw === 'all' || raw === 'active' || raw === 'pinned' || raw === 'archived' || raw === 'trash') {
    return raw;
  }
  return 'active';
}

function parseSort(raw: unknown): 'updated' | 'created' | 'title' {
  if (raw === 'created' || raw === 'title' || raw === 'updated') {
    return raw;
  }
  return 'updated';
}

function parseTagIdsParam(raw: unknown): number[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  return raw
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((num) => Number.isInteger(num) && num > 0);
}

function isUniqueConstraintError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : '';
  return message.includes('UNIQUE constraint failed') || message.includes('SQLITE_CONSTRAINT_UNIQUE');
}

function sendServerError(res: Response, label: string, err: unknown): void {
  console.error(`[API Error] ${label}:`, err);
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
}

// =========================================================================
// Auth Routes
// =========================================================================

apiRouter.post('/auth/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const existing = findUserByEmail(parsed.data.email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = hashPassword(parsed.data.password);
    const user = createUser(parsed.data.name, parsed.data.email, passwordHash);

    // Give newly registered users starter color tags so they can organize right away
    const starters = [
      { name: 'Work', color: 'blue' as const },
      { name: 'Personal', color: 'green' as const },
      { name: 'Ideas', color: 'yellow' as const },
    ];
    for (const tag of starters) {
      createTag(user.id, tag.name, tag.color);
    }

    const token = signToken(user.id, user.email);
    res.status(201).json({ token, user });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    sendServerError(res, 'register', err);
  }
});

apiRouter.post('/auth/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const record = findUserByEmail(parsed.data.email);
    if (!record || !verifyPassword(parsed.data.password, record.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const { password_hash: _ignored, ...user } = record;
    const token = signToken(user.id, user.email);
    res.json({ token, user });
  } catch (err) {
    sendServerError(res, 'login', err);
  }
});

// Signs into the seeded sample workspace for instant exploration without static credentials
apiRouter.post('/auth/demo', (_req, res) => {
  try {
    const user = ensureDemoUserAndSeed();
    const token = signToken(user.id, user.email);
    res.json({ token, user, isDemo: true });
  } catch (err) {
    sendServerError(res, 'demo-login', err);
  }
});

apiRouter.post('/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    if (req.user) {
      revokeToken(req.user.jti, req.user.exp);
    }
    res.json({ message: 'Signed out successfully.' });
  } catch (err) {
    sendServerError(res, 'logout', err);
  }
});

apiRouter.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const record = findUserById(req.user!.id);
    if (!record) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const { password_hash: _ignored, ...user } = record;
    res.json({ user, isDemo: user.email === DEMO_EMAIL });
  } catch (err) {
    sendServerError(res, 'me', err);
  }
});

apiRouter.put('/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const user = updateUserName(req.user!.id, parsed.data.name);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user });
  } catch (err) {
    sendServerError(res, 'update-profile', err);
  }
});

apiRouter.put('/auth/password', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const record = findUserById(req.user!.id);
    if (!record) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (record.email === DEMO_EMAIL) {
      res.status(403).json({
        error: 'Password changes are disabled for the shared demo workspace. Register an account to use your own password.',
      });
      return;
    }
    if (!verifyPassword(parsed.data.currentPassword, record.password_hash)) {
      res.status(400).json({ error: 'Your current password is incorrect.' });
      return;
    }
    if (parsed.data.currentPassword === parsed.data.newPassword) {
      res.status(400).json({ error: 'New password must be different from your current password.' });
      return;
    }

    const nextHash = hashPassword(parsed.data.newPassword);
    updateUserPassword(req.user!.id, nextHash);
    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    sendServerError(res, 'update-password', err);
  }
});

// =========================================================================
// Dashboard Stats
// =========================================================================

apiRouter.get('/stats', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const stats = getDashboardStats(req.user!.id);
    res.json({ stats });
  } catch (err) {
    sendServerError(res, 'stats', err);
  }
});

// =========================================================================
// Notes Routes (note: /notes/search registered BEFORE /notes/:id)
// =========================================================================

apiRouter.get('/notes/search', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = parseScope(req.query.scope);
    const sort = parseSort(req.query.sort);
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const tagIds = parseTagIdsParam(req.query.tags);
    const notes = listNotes(req.user!.id, { scope, sort, q, tagIds });
    res.json({ notes, count: notes.length });
  } catch (err) {
    sendServerError(res, 'search-notes', err);
  }
});

apiRouter.delete('/notes/trash/empty', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const removed = emptyTrash(req.user!.id);
    res.json({ message: `Deleted ${removed} note${removed === 1 ? '' : 's'} permanently.`, removed });
  } catch (err) {
    sendServerError(res, 'empty-trash', err);
  }
});

apiRouter.get('/notes', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = parseScope(req.query.scope);
    const sort = parseSort(req.query.sort);
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const tagIds = parseTagIdsParam(req.query.tags);
    const notes = listNotes(req.user!.id, { scope, sort, q, tagIds });
    res.json({ notes, count: notes.length });
  } catch (err) {
    sendServerError(res, 'list-notes', err);
  }
});

apiRouter.get('/notes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const noteId = parsePositiveInt(req.params.id);
  if (!noteId) {
    res.status(400).json({ error: 'Invalid note ID.' });
    return;
  }

  try {
    const note = getNoteByIdForUser(req.user!.id, noteId);
    if (!note) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    res.json({ note });
  } catch (err) {
    sendServerError(res, 'get-note', err);
  }
});

apiRouter.post('/notes', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = createNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  if (!parsed.data.title.trim() && !parsed.data.content.trim()) {
    res.status(400).json({ error: 'Please add a title or some content for your note.' });
    return;
  }

  try {
    const note = createNote(req.user!.id, {
      title: parsed.data.title.trim() || 'Untitled Note',
      content: parsed.data.content,
      is_pinned: parsed.data.is_pinned,
      is_archived: parsed.data.is_archived,
      tag_ids: parsed.data.tag_ids,
    });
    res.status(201).json({ note });
  } catch (err) {
    sendServerError(res, 'create-note', err);
  }
});

apiRouter.put('/notes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const noteId = parsePositiveInt(req.params.id);
  if (!noteId) {
    res.status(400).json({ error: 'Invalid note ID.' });
    return;
  }

  const parsed = updateNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const updated = updateNote(req.user!.id, noteId, {
      ...parsed.data,
      title:
        parsed.data.title !== undefined
          ? parsed.data.title.trim() || 'Untitled Note'
          : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    res.json({ note: updated });
  } catch (err) {
    sendServerError(res, 'update-note', err);
  }
});

apiRouter.delete('/notes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const noteId = parsePositiveInt(req.params.id);
  if (!noteId) {
    res.status(400).json({ error: 'Invalid note ID.' });
    return;
  }

  const permanent = req.query.permanent === 'true';

  try {
    const existing = getNoteByIdForUser(req.user!.id, noteId);
    if (!existing) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }

    const permanentlyRemoved = permanent || existing.is_deleted;
    deleteNote(req.user!.id, noteId, permanent);
    res.json({
      message: permanentlyRemoved ? 'Note permanently deleted.' : 'Note moved to Trash.',
      permanent: permanentlyRemoved,
    });
  } catch (err) {
    sendServerError(res, 'delete-note', err);
  }
});

// =========================================================================
// Tags Routes
// =========================================================================

apiRouter.get('/tags', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const tags = listTags(req.user!.id);
    res.json({ tags });
  } catch (err) {
    sendServerError(res, 'list-tags', err);
  }
});

apiRouter.post('/tags', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = createTagSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const tag = createTag(req.user!.id, parsed.data.name, parsed.data.color);
    res.status(201).json({ tag });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      res.status(409).json({ error: 'You already have a tag with this name.' });
      return;
    }
    sendServerError(res, 'create-tag', err);
  }
});

apiRouter.put('/tags/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const tagId = parsePositiveInt(req.params.id);
  if (!tagId) {
    res.status(400).json({ error: 'Invalid tag ID.' });
    return;
  }

  const parsed = updateTagSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const existing = findTagByIdForUser(req.user!.id, tagId);
    if (!existing) {
      res.status(404).json({ error: 'Tag not found.' });
      return;
    }
    const updated = updateTag(req.user!.id, tagId, parsed.data);
    res.json({ tag: updated });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      res.status(409).json({ error: 'Another tag already uses this name.' });
      return;
    }
    sendServerError(res, 'update-tag', err);
  }
});

apiRouter.delete('/tags/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const tagId = parsePositiveInt(req.params.id);
  if (!tagId) {
    res.status(400).json({ error: 'Invalid tag ID.' });
    return;
  }

  try {
    const removed = deleteTag(req.user!.id, tagId);
    if (!removed) {
      res.status(404).json({ error: 'Tag not found.' });
      return;
    }
    res.json({ message: 'Tag deleted successfully.' });
  } catch (err) {
    sendServerError(res, 'delete-tag', err);
  }
});
