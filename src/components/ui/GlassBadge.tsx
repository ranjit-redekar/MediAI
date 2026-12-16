import React from 'react';
import { cn } from '../../utils/cn';

interface GlassBadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'primary';
  size?: 'sm' | 'md';
  className?: string;
}

export const GlassBadge: React.FC<GlassBadgeProps> = ({
  children,
  variant = 'default',
  size = 'md',
  className
}) => {
  const variants = {
    default: 'bg-surface-2 text-content-muted border-line',
    success: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    warning: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
    danger: 'bg-red-500/10 text-red-300 border-red-500/30',
    info: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
    primary: 'bg-primary/10 text-indigo-300 border-primary/30'
  };

  const sizes = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-3 py-1 text-sm'
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full font-semibold border',
        variants[variant],
        sizes[size],
        className
      )}
    >
      {children}
    </span>
  );
};
