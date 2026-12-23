import React from 'react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'icon'
  | 'category'
  | 'emergency';

export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  active?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-[#007AFF] to-[#0EA5E9] hover:from-[#0066D6] hover:to-[#0284C7] text-white font-medium shadow-xs border border-transparent focus-visible:ring-2 focus-visible:ring-[#007AFF]/40',
  secondary:
    'bg-sky-50/90 hover:bg-sky-100/90 dark:bg-sky-500/15 dark:hover:bg-sky-500/25 text-[#0369A1] dark:text-sky-300 font-medium border border-sky-200/70 dark:border-sky-400/20 focus-visible:ring-2 focus-visible:ring-[#007AFF]/35',
  outline:
    'bg-white hover:bg-slate-50 dark:bg-[#0D1B35] dark:hover:bg-[#13284D] text-slate-800 dark:text-slate-100 font-medium border border-slate-200/90 dark:border-white/12 focus-visible:ring-2 focus-visible:ring-[#007AFF]/35',
  icon:
    'w-11 h-11 p-0 rounded-full bg-white/95 hover:bg-white dark:bg-[#0D1B35]/95 dark:hover:bg-[#13284D] text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/12 shadow-sm focus-visible:ring-2 focus-visible:ring-[#007AFF]/35',
  category:
    'bg-sky-50/60 hover:bg-sky-50 dark:bg-[#0D1B35] dark:hover:bg-[#13284D] text-slate-700 dark:text-slate-200 border border-sky-100/90 dark:border-white/10 font-medium focus-visible:ring-2 focus-visible:ring-[#007AFF]/35',
  emergency:
    'bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 font-medium border border-rose-200/80 dark:border-rose-400/25 focus-visible:ring-2 focus-visible:ring-rose-500/35'
};

const ACTIVE_VARIANT_CLASSES: Partial<Record<ButtonVariant, string>> = {
  category:
    'bg-gradient-to-br from-[#007AFF] to-[#0EA5E9] hover:from-[#0066D6] hover:to-[#0284C7] text-white border-transparent shadow-xs',
  icon:
    'bg-[#007AFF] hover:bg-[#0066D6] text-white border-[#007AFF] shadow-sm',
  outline:
    'bg-sky-50 dark:bg-sky-500/15 border-[#007AFF] text-[#007AFF] dark:text-sky-300'
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] px-3 py-1.5 text-xs rounded-xl gap-1.5',
  md: 'h-11 min-h-[44px] px-4 py-2 text-sm rounded-xl gap-2',
  lg: 'h-12 min-h-[48px] px-5 py-2.5 text-sm rounded-2xl gap-2'
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      active = false,
      fullWidth = false,
      className = '',
      type = 'button',
      ...props
    },
    ref
  ) => {
    const base =
      'inline-flex items-center justify-center whitespace-nowrap select-none cursor-pointer outline-none transition-[transform,background-color,border-color,color,box-shadow] duration-150 ease-out active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none';
    const variantStyle = active && ACTIVE_VARIANT_CLASSES[variant]
      ? ACTIVE_VARIANT_CLASSES[variant]
      : VARIANT_CLASSES[variant];
    const sizeStyle = variant === 'icon' || variant === 'category' ? '' : SIZE_CLASSES[size];
    const widthStyle = fullWidth ? 'w-full' : '';

    return (
      <button
        ref={ref}
        type={type}
        className={`${base} ${variantStyle} ${sizeStyle} ${widthStyle} ${className}`.trim()}
        {...props}
      />
    );
  }
);

Button.displayName = 'Button';
