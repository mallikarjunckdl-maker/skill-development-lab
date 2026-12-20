import { ArrowUpRight, Check, Pencil, Plus, Tag as TagIcon, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { TAG_COLORS, getTagColorMeta } from '../lib/tagColors';
import type { Tag, TagColor } from '../types';
import { ConfirmDialog } from './ConfirmDialog';
import { TagBadge } from './TagBadge';

interface TagsViewProps {
  tags: Tag[];
  loading: boolean;
  onCreateTag: (name: string, color: TagColor) => Promise<Tag | null>;
  onUpdateTag: (id: number, name: string, color: TagColor) => Promise<boolean>;
  onDeleteTag: (id: number) => Promise<boolean>;
  onFilterByTag: (tagId: number) => void;
}

export function TagsView({
  tags,
  loading,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
  onFilterByTag,
}: TagsViewProps) {
  const [name, setName] = useState('');
  const [color, setColor] = useState<TagColor>('blue');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<TagColor>('blue');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Tag | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    const created = await onCreateTag(name.trim(), color);
    setCreating(false);
    if (created) {
      setName('');
    }
  };

  const startEdit = (tag: Tag) => {
    setEditingId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color);
  };

  const saveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (editingId === null || !editName.trim()) return;
    setSavingEdit(true);
    const ok = await onUpdateTag(editingId, editName.trim(), editColor);
    setSavingEdit(false);
    if (ok) {
      setEditingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    await onDeleteTag(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* Create tag card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#161b22]">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Create a Custom Tag
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Choose a label and color badge to categorize and filter your notes.
        </p>

        <form onSubmit={handleCreate} className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label
              htmlFor="new-tag-name"
              className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Tag name
            </label>
            <input
              id="new-tag-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Projects, Finance, Reading"
              maxLength={40}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-[#0d1117] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Color
            </span>
            <div className="flex h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 dark:border-slate-700 dark:bg-[#0d1117]">
              {TAG_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setColor(c.value)}
                  aria-label={`Select ${c.label}`}
                  title={c.label}
                  className={`flex h-6 w-6 items-center justify-center rounded-full transition-transform ${c.swatch} ${
                    color === c.value
                      ? `scale-110 ring-2 ring-offset-2 dark:ring-offset-[#0d1117] ${c.ring}`
                      : 'opacity-80 hover:opacity-100'
                  }`}
                >
                  {color === c.value && <Check className="h-3.5 w-3.5 text-white" />}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={!name.trim() || creating}
            className="inline-flex h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{creating ? 'Creating...' : 'Create Tag'}</span>
          </button>
        </form>

        {name.trim() && (
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Preview:</span>
            <TagBadge name={name.trim()} color={color} size="md" />
          </div>
        )}
      </section>

      {/* Tags list */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Your Tags
            <span className="ml-2 tabular-nums text-sm font-normal text-slate-500 dark:text-slate-400">
              {tags.length}
            </span>
          </h2>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#161b22]"
              />
            ))}
          </div>
        ) : tags.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-[#161b22]">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
              <TagIcon className="h-6 w-6" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              No tags created yet
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
              Add your first tag above to start color-coding and filtering notes across your workspace.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tags.map((tag) => {
              const isEditing = editingId === tag.id;
              const colorMeta = getTagColorMeta(tag.color);

              if (isEditing) {
                return (
                  <form
                    key={tag.id}
                    onSubmit={saveEdit}
                    className="rounded-xl border border-blue-300 bg-white p-4 shadow-sm dark:border-blue-500/50 dark:bg-[#161b22]"
                  >
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      maxLength={40}
                      autoFocus
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-[#0d1117] dark:text-slate-100"
                    />
                    <div className="mt-3 flex items-center gap-2">
                      {TAG_COLORS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => setEditColor(c.value)}
                          aria-label={`Select ${c.label}`}
                          className={`flex h-6 w-6 items-center justify-center rounded-full ${c.swatch} ${
                            editColor === c.value
                              ? `ring-2 ring-offset-2 dark:ring-offset-[#161b22] ${c.ring}`
                              : 'opacity-75 hover:opacity-100'
                          }`}
                        >
                          {editColor === c.value && <Check className="h-3 w-3 text-white" />}
                        </button>
                      ))}
                    </div>
                    <div className="mt-3 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!editName.trim() || savingEdit}
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {savingEdit ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </form>
                );
              }

              return (
                <div
                  key={tag.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#161b22] dark:hover:border-slate-700"
                >
                  <div className="flex items-start justify-between gap-2">
                    <TagBadge name={tag.name} color={tag.color} size="md" />
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => startEdit(tag)}
                        aria-label={`Edit tag ${tag.name}`}
                        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(tag)}
                        aria-label={`Delete tag ${tag.name}`}
                        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">
                      {tag.note_count} {tag.note_count === 1 ? 'active note' : 'active notes'} ·{' '}
                      {colorMeta.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => onFilterByTag(tag.id)}
                      className="inline-flex items-center gap-0.5 font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                    >
                      <span>View</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete tag "${deleteTarget?.name ?? ''}"?`}
        description="This tag will be removed from all notes it is assigned to. Your notes themselves will remain untouched."
        confirmLabel="Delete Tag"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
