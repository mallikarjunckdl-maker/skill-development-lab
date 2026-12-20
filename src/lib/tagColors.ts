import type { TagColor } from '../types';

export interface TagColorMeta {
  value: TagColor;
  label: string;
  badge: string;
  badgeActive: string;
  dot: string;
  swatch: string;
  ring: string;
}

export const TAG_COLORS: TagColorMeta[] = [
  {
    value: 'blue',
    label: 'Blue',
    badge:
      'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-400/25',
    badgeActive:
      'bg-blue-600 text-white border-blue-600 dark:bg-blue-500 dark:text-white dark:border-blue-500',
    dot: 'bg-blue-500 dark:bg-blue-400',
    swatch: 'bg-blue-500 hover:bg-blue-600',
    ring: 'ring-blue-500/40',
  },
  {
    value: 'green',
    label: 'Green',
    badge:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/25',
    badgeActive:
      'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:text-white dark:border-emerald-500',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    swatch: 'bg-emerald-500 hover:bg-emerald-600',
    ring: 'ring-emerald-500/40',
  },
  {
    value: 'red',
    label: 'Red',
    badge:
      'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/25',
    badgeActive:
      'bg-rose-600 text-white border-rose-600 dark:bg-rose-500 dark:text-white dark:border-rose-500',
    dot: 'bg-rose-500 dark:bg-rose-400',
    swatch: 'bg-rose-500 hover:bg-rose-600',
    ring: 'ring-rose-500/40',
  },
  {
    value: 'yellow',
    label: 'Yellow',
    badge:
      'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/25',
    badgeActive:
      'bg-amber-500 text-slate-950 border-amber-500 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400',
    dot: 'bg-amber-500 dark:bg-amber-400',
    swatch: 'bg-amber-400 hover:bg-amber-500',
    ring: 'ring-amber-400/50',
  },
  {
    value: 'purple',
    label: 'Purple',
    badge:
      'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-400/25',
    badgeActive:
      'bg-purple-600 text-white border-purple-600 dark:bg-purple-500 dark:text-white dark:border-purple-500',
    dot: 'bg-purple-500 dark:bg-purple-400',
    swatch: 'bg-purple-500 hover:bg-purple-600',
    ring: 'ring-purple-500/40',
  },
  {
    value: 'orange',
    label: 'Orange',
    badge:
      'bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-400/25',
    badgeActive:
      'bg-orange-600 text-white border-orange-600 dark:bg-orange-500 dark:text-white dark:border-orange-500',
    dot: 'bg-orange-500 dark:bg-orange-400',
    swatch: 'bg-orange-500 hover:bg-orange-600',
    ring: 'ring-orange-500/40',
  },
];

export function getTagColorMeta(color: TagColor): TagColorMeta {
  return TAG_COLORS.find((c) => c.value === color) ?? TAG_COLORS[0];
}
