import {
  Archive,
  ArchiveRestore,
  MoreVertical,
  Pencil,
  Pin,
  PinOff,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatRelativeDate } from '../lib/format';
import type { Note, SortOption } from '../types';
import { TagBadge } from './TagBadge';

interface NoteCardProps {
  note: Note;
  sortBy: SortOption;
  onOpen: (note: Note) => void;
  onTogglePin: (note: Note) => void;
  onToggleArchive: (note: Note) => void;
  onMoveToTrash: (note: Note) => void;
  onRestoreFromTrash: (note: Note) => void;
  onDeletePermanently: (note: Note) => void;
  onClickTag: (tagId: number) => void;
}

export function NoteCard({
  note,
  sortBy,
  onOpen,
  onTogglePin,
  onToggleArchive,
  onMoveToTrash,
  onRestoreFromTrash,
  onDeletePermanently,
  onClickTag,
}: NoteCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const dateLabel =
    sortBy === 'created'
      ? `Created ${formatRelativeDate(note.created_at)}`
      : `Updated ${formatRelativeDate(note.updated_at)}`;

  const previewText = note.content.trim() || 'No content yet. Click to start writing.';

  return (
    <article
      className="group relative flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-[#161b22] dark:hover:border-slate-700"
    >
      {/* Top row: Title + Pin + More menu */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpen(note)}
          className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          <h3 className="line-clamp-1 font-display text-[15px] font-semibold text-slate-900 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-400">
            {note.title || 'Untitled Note'}
          </h3>
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          {!note.is_deleted && !note.is_archived && (
            <button
              type="button"
              onClick={() => onTogglePin(note)}
              aria-label={note.is_pinned ? 'Unpin note' : 'Pin note'}
              title={note.is_pinned ? 'Unpin note' : 'Pin note'}
              className={`rounded-lg p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                note.is_pinned
                  ? 'text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/15'
                  : 'text-slate-400 opacity-70 hover:bg-slate-100 hover:text-slate-700 hover:opacity-100 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Pin className={`h-4 w-4 ${note.is_pinned ? 'fill-current' : ''}`} />
            </button>
          )}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Note options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <MoreVertical className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute top-full right-0 z-20 mt-1 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-[#1c232d]"
              >
                {!note.is_deleted ? (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpen(note);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-4 w-4 text-slate-400" />
                      <span>View & Edit</span>
                    </button>

                    {!note.is_archived && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onTogglePin(note);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {note.is_pinned ? (
                          <>
                            <PinOff className="h-4 w-4 text-slate-400" />
                            <span>Unpin</span>
                          </>
                        ) : (
                          <>
                            <Pin className="h-4 w-4 text-slate-400" />
                            <span>Pin to top</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleArchive(note);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {note.is_archived ? (
                        <>
                          <ArchiveRestore className="h-4 w-4 text-slate-400" />
                          <span>Restore from Archive</span>
                        </>
                      ) : (
                        <>
                          <Archive className="h-4 w-4 text-slate-400" />
                          <span>Archive</span>
                        </>
                      )}
                    </button>

                    <div className="my-1 h-px bg-slate-100 dark:bg-slate-700/70" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onMoveToTrash(note);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Move to Trash</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onRestoreFromTrash(note);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="h-4 w-4 text-slate-400" />
                      <span>Restore Note</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onDeletePermanently(note);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Delete Permanently</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Content preview */}
      <button
        type="button"
        onClick={() => onOpen(note)}
        className="mt-2.5 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
      >
        <p className="line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {previewText}
        </p>
      </button>

      {/* Tags */}
      {note.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {note.tags.slice(0, 4).map((tag) => (
            <TagBadge
              key={tag.id}
              name={tag.name}
              color={tag.color}
              onClick={() => onClickTag(tag.id)}
            />
          ))}
          {note.tags.length > 4 && (
            <span className="inline-flex items-center px-1.5 py-0.5 tabular-nums text-[11px] font-medium text-slate-500 dark:text-slate-400">
              +{note.tags.length - 4}
            </span>
          )}
        </div>
      )}

      {/* Footer metadata */}
      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
        <span className="tabular-nums">{dateLabel}</span>
        {note.is_archived && !note.is_deleted && (
          <span className="font-medium text-slate-500 dark:text-slate-400">Archived</span>
        )}
        {note.is_deleted && (
          <span className="font-medium text-rose-600 dark:text-rose-400">In Trash</span>
        )}
      </div>
    </article>
  );
}
