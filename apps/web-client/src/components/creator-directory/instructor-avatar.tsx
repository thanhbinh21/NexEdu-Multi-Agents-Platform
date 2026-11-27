'use client';

import type { ReactNode } from 'react';
import { UserAvatar } from '@/components/ui/user-avatar';

interface InstructorAvatarProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  fallback?: ReactNode;
}

export function InstructorAvatar({
  src,
  alt,
  className = 'size-full object-cover',
}: InstructorAvatarProps) {
  return <UserAvatar src={src} alt={alt} className={className} />;
}
