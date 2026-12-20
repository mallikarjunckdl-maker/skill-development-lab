import { X } from 'lucide-react';
import { getTagColorMeta } from '../lib/tagColors';
import type { TagColor } from '../types';

interface TagBadgeProps {
  name: string;
  color: TagColor;
  active?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
  size?: 'sm' | 'md';
}

export function TagBadge({
  name,
  color,
  active = false,
  onClick,
  onRemove,
  size = 'sm',
}: TagBadgeProps) {
  const meta = getTagColorMeta(color);
  const sizeClasses = size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]';
  const colorClasses = active ? meta.badgeActive : meta.badge;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex max-w-full items-center gap-1.5 rounded-md border font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${sizeClasses} ${colorClasses}`}
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? 'bg-current opacity-85' : meta.dot}`}
          aria-hidden="true"
        />
        <span className="truncate">{name}</span>
      </button>
    );
  }

  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-md border font-medium whitespace-nowrap ${sizeClasses} ${colorClasses}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`} aria-hidden="true" />
      <span className="truncate">{name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove tag ${name}`}
          className="-mr-0.5 rounded p-0.5 opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}
