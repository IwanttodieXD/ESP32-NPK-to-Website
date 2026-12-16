import { cn } from '../../utils/cn';

const variants = {
  primary: 'bg-forest text-white border border-forest hover:bg-forest-dark',
  secondary: 'bg-white text-charcoal border border-line hover:bg-offwhite',
  ghost: 'bg-transparent text-muted border border-transparent hover:bg-forest/5 hover:text-forest',
};

export function Button({ variant = 'secondary', className, children, ...props }) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-card px-3 py-2 text-sm font-medium',
        'transition-colors focus:outline-none focus:ring-2 focus:ring-forest/30',
        'disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
