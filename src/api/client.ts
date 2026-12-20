import type {
  DashboardStats,
  Note,
  SortOption,
  Tag,
  TagColor,
  User,
} from '../types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const { token, headers: rawHeaders, ...rest } = options;
  const headers = new Headers(rawHeaders);

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (rest.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...rest,
    headers,
  });

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await response.json() : null;

  if (!response.ok) {
    const message =
      payload && typeof payload.error === 'string'
        ? payload.error
        : `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

export interface AuthResponse {
  token: string;
  user: User;
  isDemo?: boolean;
}

export const api = {
  // Auth
  register(input: { name: string; email: string; password: string }) {
    return request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  login(input: { email: string; password: string }) {
    return request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  demoLogin() {
    return request<AuthResponse>('/api/auth/demo', {
      method: 'POST',
    });
  },
  logout(token: string) {
    return request<{ message: string }>('/api/auth/logout', {
      method: 'POST',
      token,
    });
  },
  me(token: string) {
    return request<{ user: User; isDemo?: boolean }>('/api/auth/me', { token });
  },
  updateProfile(token: string, name: string) {
    return request<{ user: User }>('/api/auth/profile', {
      method: 'PUT',
      token,
      body: JSON.stringify({ name }),
    });
  },
  changePassword(
    token: string,
    input: { currentPassword: string; newPassword: string },
  ) {
    return request<{ message: string }>('/api/auth/password', {
      method: 'PUT',
      token,
      body: JSON.stringify(input),
    });
  },

  // Stats
  getStats(token: string) {
    return request<{ stats: DashboardStats }>('/api/stats', { token });
  },

  // Notes
  listNotes(
    token: string,
    params: {
      scope?: 'all' | 'active' | 'pinned' | 'archived' | 'trash';
      q?: string;
      tagIds?: number[];
      sort?: SortOption;
    } = {},
  ) {
    const query = new URLSearchParams();
    if (params.scope) query.set('scope', params.scope);
    if (params.sort) query.set('sort', params.sort);
    if (params.q && params.q.trim()) query.set('q', params.q.trim());
    if (params.tagIds && params.tagIds.length > 0) {
      query.set('tags', params.tagIds.join(','));
    }
    const qs = query.toString();
    const endpoint = params.q?.trim()
      ? `/api/notes/search${qs ? `?${qs}` : ''}`
      : `/api/notes${qs ? `?${qs}` : ''}`;
    return request<{ notes: Note[]; count: number }>(endpoint, { token });
  },
  getNote(token: string, id: number) {
    return request<{ note: Note }>(`/api/notes/${id}`, { token });
  },
  createNote(
    token: string,
    input: {
      title: string;
      content: string;
      is_pinned?: boolean;
      is_archived?: boolean;
      tag_ids?: number[];
    },
  ) {
    return request<{ note: Note }>('/api/notes', {
      method: 'POST',
      token,
      body: JSON.stringify(input),
    });
  },
  updateNote(
    token: string,
    id: number,
    input: Partial<{
      title: string;
      content: string;
      is_pinned: boolean;
      is_archived: boolean;
      is_deleted: boolean;
      tag_ids: number[];
    }>,
  ) {
    return request<{ note: Note }>(`/api/notes/${id}`, {
      method: 'PUT',
      token,
      body: JSON.stringify(input),
    });
  },
  deleteNote(token: string, id: number, permanent = false) {
    return request<{ message: string; permanent: boolean }>(
      `/api/notes/${id}${permanent ? '?permanent=true' : ''}`,
      { method: 'DELETE', token },
    );
  },
  emptyTrash(token: string) {
    return request<{ message: string; removed: number }>('/api/notes/trash/empty', {
      method: 'DELETE',
      token,
    });
  },

  // Tags
  listTags(token: string) {
    return request<{ tags: Tag[] }>('/api/tags', { token });
  },
  createTag(token: string, input: { name: string; color: TagColor }) {
    return request<{ tag: Tag }>('/api/tags', {
      method: 'POST',
      token,
      body: JSON.stringify(input),
    });
  },
  updateTag(
    token: string,
    id: number,
    input: { name?: string; color?: TagColor },
  ) {
    return request<{ tag: Tag }>(`/api/tags/${id}`, {
      method: 'PUT',
      token,
      body: JSON.stringify(input),
    });
  },
  deleteTag(token: string, id: number) {
    return request<{ message: string }>(`/api/tags/${id}`, {
      method: 'DELETE',
      token,
    });
  },
};
