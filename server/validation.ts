import { z } from 'zod';

export const ALLOWED_TAG_COLORS = ['blue', 'green', 'red', 'yellow', 'purple', 'orange'] as const;
export type TagColor = (typeof ALLOWED_TAG_COLORS)[number];

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(80, 'Name must be 80 characters or fewer.'),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(255),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password is too long.'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(255),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(80, 'Name must be 80 characters or fewer.'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(128),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(128, 'New password is too long.'),
});

export const createTagSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tag name is required.')
    .max(40, 'Tag name must be 40 characters or fewer.'),
  color: z.enum(ALLOWED_TAG_COLORS).default('blue'),
});

export const updateTagSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tag name is required.')
    .max(40, 'Tag name must be 40 characters or fewer.')
    .optional(),
  color: z.enum(ALLOWED_TAG_COLORS).optional(),
});

export const createNoteSchema = z.object({
  title: z.string().trim().max(200, 'Title must be 200 characters or fewer.').default(''),
  content: z.string().max(50000, 'Content exceeds the maximum allowed length.').default(''),
  is_pinned: z.boolean().optional().default(false),
  is_archived: z.boolean().optional().default(false),
  tag_ids: z.array(z.number().int().positive()).max(50).optional().default([]),
});

export const updateNoteSchema = z.object({
  title: z.string().trim().max(200, 'Title must be 200 characters or fewer.').optional(),
  content: z.string().max(50000, 'Content exceeds the maximum allowed length.').optional(),
  is_pinned: z.boolean().optional(),
  is_archived: z.boolean().optional(),
  is_deleted: z.boolean().optional(),
  tag_ids: z.array(z.number().int().positive()).max(50).optional(),
});

export function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

export function formatZodError(error: z.ZodError): string {
  const first = error.issues[0];
  return first ? first.message : 'Invalid request payload.';
}
