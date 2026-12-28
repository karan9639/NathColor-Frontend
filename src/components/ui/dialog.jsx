import { Dialog as RadixDialog } from 'radix-ui';
import { useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/utils/format';

function activeControl() {
    let element=document.activeElement;
    while (element?.shadowRoot?.activeElement) element=element.shadowRoot.activeElement;
    return element;
}

// These dialogs open from controlled application state, outside a Radix trigger.
function useDialogFocus() {
    const opener = useRef(null);
    return {
        onOpenAutoFocus() {
            opener.current = activeControl();
        },
        onCloseAutoFocus(event) {
            event.preventDefault();
            const active=activeControl();
            if (active && active!==document.body && active!==opener.current) return;
            if (opener.current instanceof HTMLElement && opener.current.isConnected) {
                opener.current.focus({ preventScroll: true });
            }
            if (document.activeElement === document.body) {
                document.getElementById('main-content')?.focus({ preventScroll: true });
            }
        },
    };
}

export function Dialog({ open, onOpenChange, title, description, children, footer, className, closeDisabled, dismissOnOutside=true, role, describedBy }) {
    const focus = useDialogFocus();
    return (<RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-foreground/40 data-[state=open]:animate-in"/>
        <RadixDialog.Content className={cn('fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100vw-3rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-border bg-surface shadow-[0_22px_75px_rgb(55_20_33/0.16)]', className)} {...focus} {...(role ? { role } : {})} {...(description ? {} : { 'aria-describedby': describedBy })}
          onPointerDownOutside={event=>{if (closeDisabled || !dismissOnOutside) event.preventDefault();}}
          onEscapeKeyDown={event=>{if(closeDisabled) event.preventDefault();}}>
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div className="min-w-0 break-words">
              <RadixDialog.Title className="text-base font-semibold">{title}</RadixDialog.Title>
              {description && <RadixDialog.Description className="mt-0.5 text-sm text-muted-foreground">{description}</RadixDialog.Description>}
            </div>
            <RadixDialog.Close disabled={closeDisabled} className="flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50" aria-label="Close">
              <X className="size-4"/>
            </RadixDialog.Close>
          </div>
          <div className="min-h-0 min-w-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">{children}</div>
          {footer && <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border bg-muted/30 px-4 py-3 sm:px-5">{footer}</div>}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>);
}
export function Sheet({ open, onOpenChange, title, children }) {
    const focus = useDialogFocus();
    return (<RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-foreground/40"/>
        <RadixDialog.Content className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-surface shadow-xl" aria-describedby={undefined} {...focus}>
          <RadixDialog.Title className="sr-only">{title}</RadixDialog.Title>
          <RadixDialog.Close aria-label="Close navigation" className="absolute right-2 top-3 flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"><X className="size-4" aria-hidden="true" /></RadixDialog.Close>
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>);
}
