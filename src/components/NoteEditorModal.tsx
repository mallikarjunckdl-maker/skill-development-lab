import {
  Archive,
  ArchiveRestore,
  Check,
  Loader2,
  Pin,
  Plus,
  RotateCcw,
  Save,
  Tag as TagIcon,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { countWords, formatFullDate } from '../lib/format';
import { TAG_COLORS } from '../lib/tagColors';
import type { Note, Tag, TagColor } from '../types';
import { ConfirmDialog } from './ConfirmDialog';
import { TagBadge } from './TagBadge';

interface NoteEditorModalProps {
  open: boolean;
  note: Note | null;
  tags: Tag[];
  defaultPinned?: boolean;
  onClose: () => void;
  onSave: (payload: {
    id?: number;
    title: string;
    content: string;
    is_pinned: boolean;
    is_archived: boolean;
    tag_ids: number[];
  }) => Promise<void>;
  onCreateTag: (name: string, color: TagColor) => Promise<Tag | null>;
  onMoveToTrash?: (note: Note) => void;
  onRestoreFromTrash?: (note: Note) => void;
  onDeletePermanently?: (note: Note) => void;
}

export function NoteEditorModal({
  open,
  note,
  tags,
  defaultPinned = false,
  onClose,
  onSave,
  onCreateTag,
  onMoveToTrash,
  onRestoreFromTrash,
  onDeletePermanently,
}: NoteEditorModalProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [isArchived, setIsArchived] = useState(false);
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // Quick inline tag creator
  const [creatingTag, setCreatingTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState<TagColor>('blue');
  const [tagSaving, setTagSaving] = useState(false);

  const isTrashView = Boolean(note?.is_deleted);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowDiscardConfirm(false);
    setCreatingTag(false);
    setNewTagName('');
    setNewTagColor('blue');

    if (note) {
      setTitle(note.title);
      setContent(note.content);
      setIsPinned(note.is_pinned);
      setIsArchived(note.is_archived);
      setSelectedTagIds(note.tags.map((t) => t.id));
    } else {
      setTitle('');
      setContent('');
      setIsPinned(defaultPinned);
      setIsArchived(false);
      setSelectedTagIds([]);
    }
  }, [open, note, defaultPinned]);

  const isDirty = useMemo(() => {
    if (!open || isTrashView) return false;
    if (!note) {
      return (
        title.trim().length > 0 ||
        content.trim().length > 0 ||
        selectedTagIds.length > 0 ||
        isPinned !== defaultPinned
      );
    }
    const origTags = note.tags
      .map((t) => t.id)
      .sort((a, b) => a - b)
      .join(',');
    const currTags = [...selectedTagIds].sort((a, b) => a - b).join(',');
    return (
      title !== note.title ||
      content !== note.content ||
      isPinned !== note.is_pinned ||
      isArchived !== note.is_archived ||
      origTags !== currTags
    );
  }, [open, isTrashView, note, title, content, isPinned, isArchived, selectedTagIds, defaultPinned]);

  const attemptClose = useCallback(() => {
    if (saving) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  }, [saving, isDirty, onClose]);

  const handleSave = useCallback(async () => {
    if (isTrashView || saving) return;
    setError(null);

    if (!title.trim() && !content.trim()) {
      setError('Please enter a title or some content before saving.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        id: note?.id,
        title: title.trim() || 'Untitled Note',
        content,
        is_pinned: isArchived ? false : isPinned,
        is_archived: isArchived,
        tag_ids: selectedTagIds,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save note.');
    } finally {
      setSaving(false);
    }
  }, [isTrashView, saving, title, content, onSave, note, isArchived, isPinned, selectedTagIds, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!isTrashView) {
          void handleSave();
        }
      } else if (e.key === 'Escape' && !showDiscardConfirm) {
        attemptClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isTrashView, handleSave, showDiscardConfirm, attemptClose]);

  const toggleTag = (tagId: number) => {
    if (isTrashView) return;
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  };

  const handleAddInlineTag = async () => {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    setTagSaving(true);
    setError(null);
    const created = await onCreateTag(trimmed, newTagColor);
    setTagSaving(false);
    if (created) {
      setSelectedTagIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
      setNewTagName('');
      setCreatingTag(false);
    }
  };

  if (!open) return null;

  const words = countWords(content);
  const chars = content.length;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-[2px] sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={note ? 'Edit note' : 'Create new note'}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            attemptClose();
          }
        }}
      >
        <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#161b22]">
          {/* Editor Header */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 sm:px-6 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{note ? (isTrashView ? 'Viewing Trashed Note' : 'Edit Note') : 'New Note'}</span>
              {note && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Created {formatFullDate(note.created_at)}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1">
              {!isTrashView && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPinned((prev) => {
                        const next = !prev;
                        if (next) setIsArchived(false);
                        return next;
                      });
                    }}
                    title={isPinned ? 'Unpin note' : 'Pin note'}
                    aria-label={isPinned ? 'Unpin note' : 'Pin note'}
                    className={`rounded-lg p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      isPinned
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                    }`}
                  >
                    <Pin className={`h-4 w-4 ${isPinned ? 'fill-current' : ''}`} />
                  </button>

                  {note && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsArchived((prev) => {
                          const next = !prev;
                          if (next) setIsPinned(false);
                          return next;
                        });
                      }}
                      title={isArchived ? 'Restore from archive' : 'Archive note'}
                      aria-label={isArchived ? 'Restore from archive' : 'Archive note'}
                      className={`rounded-lg p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        isArchived
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                      }`}
                    >
                      {isArchived ? (
                        <ArchiveRestore className="h-4 w-4" />
                      ) : (
                        <Archive className="h-4 w-4" />
                      )}
                    </button>
                  )}

                  {note && onMoveToTrash && (
                    <button
                      type="button"
                      onClick={() => {
                        onMoveToTrash(note);
                        onClose();
                      }}
                      title="Move to Trash"
                      aria-label="Move to Trash"
                      className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={attemptClose}
                aria-label="Close editor"
                className="ml-1 rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Scrollable writing surface */}
          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            {error && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <input
              type="text"
              value={title}
              readOnly={isTrashView}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title..."
              maxLength={200}
              autoFocus={!note}
              className="w-full border-0 bg-transparent font-display text-2xl font-bold tracking-tight text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
            />

            <textarea
              value={content}
              readOnly={isTrashView}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Start writing your note..."
              rows={11}
              className="mt-4 w-full resize-none border-0 bg-transparent text-[15px] leading-7 text-slate-700 placeholder:text-slate-400 focus:outline-none dark:text-slate-200 dark:placeholder:text-slate-500"
            />

            {/* Tag Assignment Section */}
            <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <TagIcon className="h-3.5 w-3.5" />
                  Tags
                </span>
                {!isTrashView && !creatingTag && (
                  <button
                    type="button"
                    onClick={() => setCreatingTag(true)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New tag
                  </button>
                )}
              </div>

              {tags.length === 0 && !creatingTag && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No tags yet. Create a custom tag to organize this note.
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                {tags.map((tag) => {
                  const selected = selectedTagIds.includes(tag.id);
                  return (
                    <TagBadge
                      key={tag.id}
                      name={tag.name}
                      color={tag.color}
                      size="md"
                      active={selected}
                      onClick={isTrashView ? undefined : () => toggleTag(tag.id)}
                    />
                  );
                })}
              </div>

              {creatingTag && !isTrashView && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#0d1117]">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddInlineTag();
                        }
                      }}
                      placeholder="Tag name (e.g., Research)"
                      maxLength={40}
                      autoFocus
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-[#161b22] dark:text-slate-100"
                    />
                    <div className="flex items-center gap-1.5">
                      {TAG_COLORS.map((color) => (
                        <button
                          key={color.value}
                          type="button"
                          onClick={() => setNewTagColor(color.value)}
                          aria-label={`Color ${color.label}`}
                          title={color.label}
                          className={`flex h-6 w-6 items-center justify-center rounded-full transition-transform ${color.swatch} ${
                            newTagColor === color.value
                              ? `scale-110 ring-2 ring-offset-2 dark:ring-offset-[#0d1117] ${color.ring}`
                              : 'opacity-80 hover:opacity-100'
                          }`}
                        >
                          {newTagColor === color.value && <Check className="h-3 w-3 text-white" />}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingTag(false);
                        setNewTagName('');
                      }}
                      className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAddInlineTag()}
                      disabled={!newTagName.trim() || tagSaving}
                      className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {tagSaving ? 'Adding...' : 'Add Tag'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 sm:px-6 dark:border-slate-800 dark:bg-[#11161f]">
            <div className="flex items-center gap-3 tabular-nums text-xs text-slate-500 dark:text-slate-400">
              <span>
                {words} {words === 1 ? 'word' : 'words'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {chars} {chars === 1 ? 'character' : 'characters'}
              </span>
              {!isTrashView && (
                <span className="hidden text-slate-400 sm:inline dark:text-slate-500">
                  · Ctrl/Cmd + S to save
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isTrashView && note ? (
                <>
                  {onRestoreFromTrash && (
                    <button
                      type="button"
                      onClick={() => {
                        onRestoreFromTrash(note);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Restore Note
                    </button>
                  )}
                  {onDeletePermanently && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onDeletePermanently(note);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-rose-700"
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete Permanently
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={attemptClose}
                    disabled={saving}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        <span>{note ? 'Save Changes' : 'Create Note'}</span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={showDiscardConfirm}
        title="Discard unsaved changes?"
        description="You have unsaved edits in this note. Closing now will discard those changes."
        confirmLabel="Discard Changes"
        cancelLabel="Keep Editing"
        destructive
        onConfirm={() => {
          setShowDiscardConfirm(false);
          onClose();
        }}
        onCancel={() => setShowDiscardConfirm(false)}
      />
    </>
  );
}
