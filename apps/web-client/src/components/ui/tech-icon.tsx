'use client';

import { useState, type CSSProperties, type ImgHTMLAttributes } from 'react';
import { Layers } from 'lucide-react';
import { getCanonicalTechnologyKey, getTechnologyIconUrl } from '@/lib/technology-icons';
import { cn } from '@/lib/utils';

export interface TechIconProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  technology: string;
  size?: number | string;
  className?: string;
  fallbackIcon?: React.ComponentType<{ className?: string; style?: CSSProperties }>;
}

/**
 * Universal technology brand icon renderer via direct Iconify SVG endpoint.
 * Zero extra runtime packages; relies on browser HTTP cache and native image loading.
 */
export function TechIcon({
  technology,
  size,
  className,
  alt = '',
  loading = 'lazy',
  fallbackIcon: CustomFallback,
  style,
  onError,
  ...props
}: TechIconProps) {
  const [hasError, setHasError] = useState(false);
  const canonicalKey = getCanonicalTechnologyKey(technology);
  const iconUrl = canonicalKey ? getTechnologyIconUrl(canonicalKey) : undefined;

  const sizeStyle: CSSProperties = size !== undefined
    ? {
        width: typeof size === 'number' ? `${size}px` : size,
        height: typeof size === 'number' ? `${size}px` : size,
      }
    : {};

  const mergedStyle: CSSProperties = {
    ...sizeStyle,
    ...style,
  };

  // Fallback when key is unknown or image fails to load
  if (!iconUrl || hasError) {
    const FallbackComponent = CustomFallback ?? Layers;
    return (
      <span
        className={cn('inline-flex items-center justify-center shrink-0 text-muted-foreground/60', className)}
        style={mergedStyle}
        aria-hidden={props['aria-hidden'] ?? true}
        title={technology}
      >
        <FallbackComponent className="size-full p-0.5" />
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={iconUrl}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      aria-hidden={props['aria-hidden'] ?? (alt === '' ? true : undefined)}
      className={cn('object-contain shrink-0 select-none', className)}
      style={mergedStyle}
      onError={(e) => {
        setHasError(true);
        onError?.(e);
      }}
      {...props}
    />
  );
}
