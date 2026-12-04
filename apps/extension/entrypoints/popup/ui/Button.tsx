import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

// Adapted from shadcn/ui's Button for native buttons and links. See licenses/shadcn.txt.
export const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-control border border-solid px-3 no-underline transition-colors duration-(--ss-duration) disabled:cursor-default disabled:border-border disabled:bg-muted disabled:text-disabled',
  {
    variants: {
      variant: {
        primary: 'border-transparent bg-primary text-label font-medium text-primary-foreground hover:bg-primary-hover',
        outline: 'border-input bg-card text-meta font-normal text-foreground hover:bg-muted',
        ghost: 'border-transparent bg-transparent text-meta font-normal text-muted-foreground hover:bg-muted hover:text-foreground',
      },
      size: {
        default: 'min-h-9',
        compact: 'min-h-[34px]',
      },
    },
    defaultVariants: { variant: 'outline', size: 'default' },
  },
);

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button data-slot="button" className={buttonVariants({ variant, size, className })} {...props} />;
}
