import {
  Archive,
  ArrowUpDown,
  FileText,
  Menu,
  Pin,
  Plus,
  Search,
  Tag as TagIcon,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from './api/client';
import { AuthScreen } from './components/AuthScreen';
import { ConfirmDialog } from './components/ConfirmDialog';
import { NoteCard } from './components/NoteCard';
import { NoteEditorModal } from './components/NoteEditorModal';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { TagBadge } from './components/TagBadge';
import { TagsView } from './components/TagsView';
import { ToastContainer } from './components/ToastContainer';
import { getGreeting } from './lib/format';
import type {
  DashboardStats,
  NavView,
  Note,
  SortOption,
  Tag,
  TagColor,
  ThemeMode,
  ToastMessage,
  User,
} from './types';

const THEME_STORAGE_KEY = 'qnt_theme';

const EMPTY_STATS: DashboardStats = {
  total_notes: 0,
  total_tags: 0,
  pinned_notes: 0,
  archived_notes: 0,
  trash_notes: 0,
  updated_this_week: 0,
};

function viewToScope(view: NavView): 'active' | 'pinned' | 'archived' | 'trash' | 'all' {
  switch (view) {
    case 'pinned':
      return 'pinned';
    case 'archived':
      return 'archived';
    case 'trash':
      return 'trash';
    case 'dashboard':
    case 'all':
    default:
      return 'active';
  }
}

export default function App() {
  // Theme preference (Light default)
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  // Auth state (JWT kept strictly in JS/React memory)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isDemo, setIsDemo] = useState(false);

  // Navigation & UI state
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Data state
  const [stats, setStats] = useState<DashboardStats>(EMPTY_STATS);
  const [tags, setTags] = useState<Tag[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [loadingTags, setLoadingTags] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Search, filter & sort
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>('updated');
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);

  // Confirmation dialogs
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState<Note | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((kind: ToastMessage['kind'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Quick "/" shortcut to focus search
  useEffect(() => {
    if (!token) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || editorOpen || permanentDeleteTarget || confirmEmptyTrash) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [token, editorOpen, permanentDeleteTarget, confirmEmptyTrash]);

  const handleSessionExpired = useCallback(() => {
    setToken(null);
    setUser(null);
    setIsDemo(false);
    setNotes([]);
    setTags([]);
    setStats(EMPTY_STATS);
    pushToast('error', 'Your session has expired. Please sign in again.');
  }, [pushToast]);

  const fetchStatsAndTags = useCallback(
    async (authToken: string) => {
      setLoadingTags(true);
      try {
        const [statsRes, tagsRes] = await Promise.all([
          api.getStats(authToken),
          api.listTags(authToken),
        ]);
        setStats(statsRes.stats);
        setTags(tagsRes.tags);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleSessionExpired();
          return;
        }
        pushToast('error', err instanceof Error ? err.message : 'Failed to load workspace data.');
      } finally {
        setLoadingTags(false);
      }
    },
    [handleSessionExpired, pushToast],
  );

  const fetchNotes = useCallback(
    async (authToken: string) => {
      if (activeView === 'tags' || activeView === 'settings') return;
      setLoadingNotes(true);
      setLoadError(null);
      try {
        const scope = viewToScope(activeView);
        const res = await api.listNotes(authToken, {
          scope,
          q: debouncedQuery,
          tagIds: selectedTagIds,
          sort: sortBy,
        });
        setNotes(res.notes);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleSessionExpired();
          return;
        }
        setLoadError(err instanceof Error ? err.message : 'Unable to load notes.');
      } finally {
        setLoadingNotes(false);
      }
    },
    [activeView, debouncedQuery, selectedTagIds, sortBy, handleSessionExpired],
  );

  // Initial load on sign-in
  useEffect(() => {
    if (!token) return;
    void fetchStatsAndTags(token);
  }, [token, fetchStatsAndTags]);

  // Refetch notes when view/search/tags/sort change
  useEffect(() => {
    if (!token) return;
    if (activeView === 'tags' || activeView === 'settings') return;
    void fetchNotes(token);
  }, [token, activeView, debouncedQuery, selectedTagIds, sortBy, fetchNotes]);

  const refreshAll = useCallback(async () => {
    if (!token) return;
    await Promise.all([fetchStatsAndTags(token), fetchNotes(token)]);
  }, [token, fetchStatsAndTags, fetchNotes]);

  // Auth handlers
  const handleAuthenticated = (newToken: string, authUser: User, demo: boolean) => {
    setToken(newToken);
    setUser(authUser);
    setIsDemo(demo);
    setActiveView('dashboard');
    setSearchInput('');
    setDebouncedQuery('');
    setSelectedTagIds([]);
    pushToast('success', demo ? 'Welcome to the sample workspace.' : `Welcome, ${authUser.name}.`);
  };

  const handleLogout = async () => {
    const activeToken = token;
    setToken(null);
    setUser(null);
    setIsDemo(false);
    setNotes([]);
    setTags([]);
    setStats(EMPTY_STATS);
    setActiveView('dashboard');
    setSearchInput('');
    setDebouncedQuery('');
    setSelectedTagIds([]);
    setEditorOpen(false);
    setEditingNote(null);

    if (activeToken) {
      try {
        await api.logout(activeToken);
      } catch {
        // Ignore errors on sign-out cleanup
      }
    }
    pushToast('info', 'You have been signed out.');
  };

  // Profile & password handlers
  const handleUpdateProfile = async (name: string): Promise<boolean> => {
    if (!token) return false;
    try {
      const res = await api.updateProfile(token, name);
      setUser(res.user);
      pushToast('success', 'Profile updated.');
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not update profile.');
      return false;
    }
  };

  const handleChangePassword = async (
    currentPassword: string,
    newPassword: string,
  ): Promise<boolean> => {
    if (!token) return false;
    try {
      await api.changePassword(token, { currentPassword, newPassword });
      pushToast('success', 'Password changed successfully.');
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not change password.');
      return false;
    }
  };

  // Note CRUD handlers
  const handleOpenNewNote = () => {
    setEditingNote(null);
    setEditorOpen(true);
  };

  const handleOpenEditNote = (note: Note) => {
    setEditingNote(note);
    setEditorOpen(true);
  };

  const handleSaveNote = async (payload: {
    id?: number;
    title: string;
    content: string;
    is_pinned: boolean;
    is_archived: boolean;
    tag_ids: number[];
  }) => {
    if (!token) return;
    if (payload.id) {
      await api.updateNote(token, payload.id, {
        title: payload.title,
        content: payload.content,
        is_pinned: payload.is_pinned,
        is_archived: payload.is_archived,
        tag_ids: payload.tag_ids,
      });
      pushToast('success', 'Note saved.');
    } else {
      await api.createNote(token, {
        title: payload.title,
        content: payload.content,
        is_pinned: payload.is_pinned,
        is_archived: payload.is_archived,
        tag_ids: payload.tag_ids,
      });
      pushToast('success', 'Note created.');
    }
    await refreshAll();
  };

  const handleTogglePin = async (note: Note) => {
    if (!token) return;
    try {
      await api.updateNote(token, note.id, { is_pinned: !note.is_pinned });
      pushToast('success', note.is_pinned ? 'Note unpinned.' : 'Note pinned to top.');
      await refreshAll();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not update note.');
    }
  };

  const handleToggleArchive = async (note: Note) => {
    if (!token) return;
    try {
      await api.updateNote(token, note.id, { is_archived: !note.is_archived });
      pushToast('success', note.is_archived ? 'Note restored from Archive.' : 'Note archived.');
      await refreshAll();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not update note.');
    }
  };

  const handleMoveToTrash = async (note: Note) => {
    if (!token) return;
    try {
      await api.deleteNote(token, note.id, false);
      pushToast('success', 'Note moved to Trash.');
      await refreshAll();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not move note to Trash.');
    }
  };

  const handleRestoreFromTrash = async (note: Note) => {
    if (!token) return;
    try {
      await api.updateNote(token, note.id, { is_deleted: false });
      pushToast('success', 'Note restored.');
      await refreshAll();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not restore note.');
    }
  };

  const confirmDeleteNotePermanently = async () => {
    if (!token || !permanentDeleteTarget) return;
    setConfirmLoading(true);
    try {
      await api.deleteNote(token, permanentDeleteTarget.id, true);
      pushToast('success', 'Note permanently deleted.');
      setPermanentDeleteTarget(null);
      await refreshAll();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not delete note.');
    } finally {
      setConfirmLoading(false);
    }
  };

  const handleEmptyTrash = async () => {
    if (!token) return;
    setConfirmLoading(true);
    try {
      const res = await api.emptyTrash(token);
      pushToast('success', res.message);
      setConfirmEmptyTrash(false);
      await refreshAll();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not empty Trash.');
    } finally {
      setConfirmLoading(false);
    }
  };

  // Tag CRUD handlers
  const handleCreateTag = async (name: string, color: TagColor): Promise<Tag | null> => {
    if (!token) return null;
    try {
      const res = await api.createTag(token, { name, color });
      pushToast('success', `Tag "${res.tag.name}" created.`);
      await fetchStatsAndTags(token);
      return res.tag;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not create tag.');
      return null;
    }
  };

  const handleUpdateTag = async (id: number, name: string, color: TagColor): Promise<boolean> => {
    if (!token) return false;
    try {
      await api.updateTag(token, id, { name, color });
      pushToast('success', 'Tag updated.');
      await refreshAll();
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not update tag.');
      return false;
    }
  };

  const handleDeleteTag = async (id: number): Promise<boolean> => {
    if (!token) return false;
    try {
      await api.deleteTag(token, id);
      setSelectedTagIds((prev) => prev.filter((tid) => tid !== id));
      pushToast('success', 'Tag deleted.');
      await refreshAll();
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not delete tag.');
      return false;
    }
  };

  const toggleFilterTag = (tagId: number) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  };

  const handleClickTagOnCard = (tagId: number) => {
    if (activeView === 'tags' || activeView === 'settings') {
      setActiveView('all');
    }
    setSelectedTagIds((prev) => (prev.includes(tagId) ? prev : [...prev, tagId]));
  };

  const handleFilterByTagFromTagsView = (tagId: number) => {
    setSelectedTagIds([tagId]);
    setSearchInput('');
    setDebouncedQuery('');
    setActiveView('all');
  };

  const clearFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setSelectedTagIds([]);
  };

  const hasActiveFilters = debouncedQuery.length > 0 || selectedTagIds.length > 0;

  const pageMeta = useMemo(() => {
    switch (activeView) {
      case 'dashboard':
        return {
          title: 'Dashboard',
          subtitle: 'Overview of your notes, pinned items, and custom tags.',
        };
      case 'all':
        return {
          title: 'All Notes',
          subtitle: 'Every active note across your workspace.',
        };
      case 'pinned':
        return {
          title: 'Pinned Notes',
          subtitle: 'Quick access to the notes you keep at the top.',
        };
      case 'archived':
        return {
          title: 'Archived Notes',
          subtitle: 'Notes tucked away safely without deleting them.',
        };
      case 'tags':
        return {
          title: 'Tags',
          subtitle: 'Create, color-code, rename, and organize your custom tags.',
        };
      case 'trash':
        return {
          title: 'Trash',
          subtitle: 'Restore deleted notes or remove them permanently.',
        };
      case 'settings':
        return {
          title: 'Settings',
          subtitle: 'Manage your profile, password, theme, and session.',
        };
    }
  }, [activeView]);

  if (!token || !user) {
    return (
      <>
        <AuthScreen
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onAuthenticated={handleAuthenticated}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const firstName = user.name.trim().split(/\s+/)[0] || user.name;
  const isNoteListView =
    activeView === 'dashboard' ||
    activeView === 'all' ||
    activeView === 'pinned' ||
    activeView === 'archived' ||
    activeView === 'trash';

  return (
    <div className="flex min-h-screen bg-[#f6f7f9] text-slate-900 transition-colors dark:bg-[#0d1117] dark:text-slate-100">
      <Sidebar
        activeView={activeView}
        stats={stats}
        user={user}
        theme={theme}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={(view) => {
          setActiveView(view);
          setLoadError(null);
        }}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onLogout={() => void handleLogout()}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-sm sm:px-6 lg:px-8 dark:border-slate-800 dark:bg-[#11161f]/90">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {pageMeta.title}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {activeView === 'trash' && notes.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmEmptyTrash(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-medium whitespace-nowrap text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
              >
                <Trash2 className="h-4 w-4" />
                <span>Empty Trash</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenNewNote}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold whitespace-nowrap text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#11161f]"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Create New Note</span>
              <span className="sm:hidden">New Note</span>
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {/* Dashboard Welcome & Stats */}
          {activeView === 'dashboard' && (
            <section className="mb-8 space-y-6">
              <div>
                <h2 className="text-balance font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                  {getGreeting()}, {firstName}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {stats.total_notes === 0
                    ? 'Create your first note to start organizing ideas with custom tags.'
                    : `You have ${stats.total_notes} active ${stats.total_notes === 1 ? 'note' : 'notes'} across ${stats.total_tags} ${stats.total_tags === 1 ? 'tag' : 'tags'}.`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <button
                  type="button"
                  onClick={() => setActiveView('all')}
                  className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#161b22] dark:hover:border-slate-700"
                >
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Total Notes
                  </p>
                  <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {stats.total_notes}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveView('tags')}
                  className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#161b22] dark:hover:border-slate-700"
                >
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Total Tags
                  </p>
                  <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {stats.total_tags}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveView('pinned')}
                  className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#161b22] dark:hover:border-slate-700"
                >
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Pinned Notes
                  </p>
                  <p className="mt-2 font-display text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {stats.pinned_notes}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSortBy('updated');
                    setActiveView('all');
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#161b22] dark:hover:border-slate-700"
                >
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Updated This Week
                  </p>
                  <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {stats.updated_this_week}
                  </p>
                </button>
              </div>
            </section>
          )}

          {/* Contextual intro for subviews */}
          {activeView !== 'dashboard' && (
            <div className="mb-6">
              <p className="text-sm text-slate-600 dark:text-slate-400">{pageMeta.subtitle}</p>
            </div>
          )}

          {/* Notes List Toolbar & Grid */}
          {isNoteListView && (
            <div className="space-y-5">
              {/* Search + Sort row */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search notes by title, content, or tag..."
                    aria-label="Search notes"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-800 dark:bg-[#161b22] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => setSearchInput('')}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:flex-initial">
                    <ArrowUpDown className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortOption)}
                      aria-label="Sort notes"
                      className="w-full appearance-none rounded-lg border border-slate-200 bg-white py-2.5 pr-8 pl-8 text-sm font-medium text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 sm:w-auto dark:border-slate-800 dark:bg-[#161b22] dark:text-slate-200"
                    >
                      <option value="updated">Recently Updated</option>
                      <option value="created">Recently Created</option>
                      <option value="title">Alphabetical (A–Z)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Tag filter row */}
              {tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <TagIcon className="h-3.5 w-3.5" />
                    Filter by tag:
                  </span>
                  {tags.map((tag) => {
                    const active = selectedTagIds.includes(tag.id);
                    return (
                      <TagBadge
                        key={tag.id}
                        name={tag.name}
                        color={tag.color}
                        size="md"
                        active={active}
                        onClick={() => toggleFilterTag(tag.id)}
                      />
                    );
                  })}
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="ml-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <X className="h-3 w-3" />
                      Clear filters
                    </button>
                  )}
                </div>
              )}

              {/* Section heading on dashboard */}
              {activeView === 'dashboard' && (
                <div className="flex items-center justify-between pt-1">
                  <h3 className="font-display text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {hasActiveFilters ? 'Filtered Notes' : 'Recently Updated Notes'}
                  </h3>
                  <span className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {notes.length} {notes.length === 1 ? 'note' : 'notes'}
                  </span>
                </div>
              )}

              {/* Error state */}
              {loadError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  <span>{loadError}</span>
                  <button
                    type="button"
                    onClick={() => void refreshAll()}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Loading skeleton */}
              {loadingNotes ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div
                      key={n}
                      className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#161b22]"
                    >
                      <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="mt-4 space-y-2">
                        <div className="h-3 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
                        <div className="h-3 w-5/6 rounded bg-slate-100 dark:bg-slate-800/70" />
                        <div className="h-3 w-3/5 rounded bg-slate-100 dark:bg-slate-800/70" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : notes.length === 0 ? (
                /* Friendly Empty State */
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-[#161b22]">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                    {hasActiveFilters ? (
                      <Search className="h-6 w-6" />
                    ) : activeView === 'pinned' ? (
                      <Pin className="h-6 w-6" />
                    ) : activeView === 'archived' ? (
                      <Archive className="h-6 w-6" />
                    ) : activeView === 'trash' ? (
                      <Trash2 className="h-6 w-6" />
                    ) : (
                      <FileText className="h-6 w-6" />
                    )}
                  </div>
                  <h3 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {hasActiveFilters
                      ? 'No matching notes found'
                      : activeView === 'pinned'
                        ? 'No pinned notes yet'
                        : activeView === 'archived'
                          ? 'Your archive is empty'
                          : activeView === 'trash'
                            ? 'Trash is empty'
                            : 'No notes yet'}
                  </h3>
                  <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
                    {hasActiveFilters
                      ? 'Try adjusting your search keywords or removing one of the selected tag filters.'
                      : activeView === 'pinned'
                        ? 'Click the pin icon on any note card to keep important notes right here.'
                        : activeView === 'archived'
                          ? 'Archive finished notes to keep your active workspace uncluttered.'
                          : activeView === 'trash'
                            ? 'Deleted notes appear here so you can restore them anytime.'
                            : 'Capture your first idea, checklist, or meeting summary and organize it with color tags.'}
                  </p>
                  <div className="mt-5 flex items-center gap-2.5">
                    {hasActiveFilters ? (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        Clear Filters
                      </button>
                    ) : activeView !== 'trash' && activeView !== 'archived' ? (
                      <button
                        type="button"
                        onClick={handleOpenNewNote}
                        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                      >
                        <Plus className="h-4 w-4" />
                        Create New Note
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {notes.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      sortBy={sortBy}
                      onOpen={handleOpenEditNote}
                      onTogglePin={(n) => void handleTogglePin(n)}
                      onToggleArchive={(n) => void handleToggleArchive(n)}
                      onMoveToTrash={(n) => void handleMoveToTrash(n)}
                      onRestoreFromTrash={(n) => void handleRestoreFromTrash(n)}
                      onDeletePermanently={(n) => setPermanentDeleteTarget(n)}
                      onClickTag={handleClickTagOnCard}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tags Management View */}
          {activeView === 'tags' && (
            <TagsView
              tags={tags}
              loading={loadingTags}
              onCreateTag={handleCreateTag}
              onUpdateTag={handleUpdateTag}
              onDeleteTag={handleDeleteTag}
              onFilterByTag={handleFilterByTagFromTagsView}
            />
          )}

          {/* Settings View */}
          {activeView === 'settings' && (
            <SettingsView
              user={user}
              isDemo={isDemo}
              theme={theme}
              onSetTheme={setTheme}
              onUpdateProfile={handleUpdateProfile}
              onChangePassword={handleChangePassword}
              onLogout={() => void handleLogout()}
            />
          )}
        </main>
      </div>

      {/* Create / View / Edit Note Modal */}
      <NoteEditorModal
        open={editorOpen}
        note={editingNote}
        tags={tags}
        defaultPinned={activeView === 'pinned'}
        onClose={() => setEditorOpen(false)}
        onSave={handleSaveNote}
        onCreateTag={handleCreateTag}
        onMoveToTrash={(n) => void handleMoveToTrash(n)}
        onRestoreFromTrash={(n) => void handleRestoreFromTrash(n)}
        onDeletePermanently={(n) => setPermanentDeleteTarget(n)}
      />

      {/* Permanent Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(permanentDeleteTarget)}
        title="Delete note permanently?"
        description={`"${permanentDeleteTarget?.title || 'Untitled Note'}" will be erased forever and cannot be recovered.`}
        confirmLabel="Delete Permanently"
        loading={confirmLoading}
        onConfirm={() => void confirmDeleteNotePermanently()}
        onCancel={() => setPermanentDeleteTarget(null)}
      />

      {/* Empty Trash Confirmation */}
      <ConfirmDialog
        open={confirmEmptyTrash}
        title="Empty Trash?"
        description={`All ${stats.trash_notes} ${stats.trash_notes === 1 ? 'note' : 'notes'} in Trash will be permanently deleted. This action cannot be undone.`}
        confirmLabel="Empty Trash"
        loading={confirmLoading}
        onConfirm={() => void handleEmptyTrash()}
        onCancel={() => setConfirmEmptyTrash(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
