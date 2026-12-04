import type { ComponentProps } from 'react';

// Adapted from shadcn/ui's Native Select. See licenses/shadcn.txt.
export function NativeSelect(props: Omit<ComponentProps<'select'>, 'className'>) {
  return (
    <div data-slot="native-select-wrapper" className="relative min-w-0">
      <select
        data-slot="native-select"
        className="min-h-9 w-full appearance-none rounded-control border border-solid border-input bg-card ps-3 pe-8 text-body font-normal text-foreground transition-colors duration-(--ss-duration) hover:bg-muted"
        {...props}
      />
      <svg className="ss-icon pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <use href="/icons.svg#chevron-down" />
      </svg>
    </div>
  );
}
