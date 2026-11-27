'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

export const DEFAULT_NEXEDU_AVATAR = '/images/default-avatar.svg';

const DISALLOWED_AVATAR_HOSTS = new Set([
  'i.pravatar.cc',
  'api.dicebear.com',
  'picsum.photos',
]);

export function resolveSafeAvatarSrc(src?: string | null): string {
  if (typeof src !== 'string') return DEFAULT_NEXEDU_AVATAR;
  const trimmed = src.trim();
  if (!trimmed) return DEFAULT_NEXEDU_AVATAR;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) return DEFAULT_NEXEDU_AVATAR;
    if (DISALLOWED_AVATAR_HOSTS.has(parsed.hostname.toLowerCase())) {
      return DEFAULT_NEXEDU_AVATAR;
    }
    return trimmed;
  } catch {
    return DEFAULT_NEXEDU_AVATAR;
  }
}

export interface UserAvatarProps {
  src?: string | null;
  alt: string;
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'size-6',
  sm: 'size-8',
  md: 'size-9',
  lg: 'size-12',
  xl: 'size-20',
};

export function UserAvatar({
  src,
  alt,
  className,
  size = 'md',
}: UserAvatarProps) {
  const safeSrc = resolveSafeAvatarSrc(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const effectiveSrc = failedSrc === safeSrc ? DEFAULT_NEXEDU_AVATAR : safeSrc;

  return (
    <img
      src={effectiveSrc}
      alt={alt || 'Ảnh đại diện NexEdu'}
      className={cn(
        'shrink-0 rounded-full object-cover bg-sky-50 border border-sky-200/70',
        SIZE_CLASSES[size],
        className,
      )}
      onError={() => {
        if (effectiveSrc !== DEFAULT_NEXEDU_AVATAR) {
          setFailedSrc(safeSrc);
        }
      }}
    />
  );
}
