'use client';

import { useState, type ReactNode } from 'react';
import { UserCircle } from 'lucide-react';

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
  fallbackClassName = 'size-full text-primary/30',
  fallback,
}: InstructorAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) {
    return fallback ?? <UserCircle className={fallbackClassName} />;
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailedSrc(src)}
    />
  );
}
