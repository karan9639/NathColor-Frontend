import { forwardRef, useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/field';
import { cn } from '@/utils/format';

export const PasswordInput = forwardRef(function PasswordInput({ id, icon: Icon, className, ...props }, ref) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const [visible, setVisible] = useState(false);
  return <div className="relative">
    {Icon && <Icon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />}
    <Input {...props} id={inputId} ref={ref} type={visible ? 'text' : 'password'}
      autoCapitalize="none" spellCheck={false} className={cn('pr-11', Icon && 'pl-9', className)} />
    <button type="button" aria-controls={inputId} aria-pressed={visible}
      aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(value => !value)}
      className="absolute right-0.5 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary">
      {visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
    </button>
  </div>;
});
