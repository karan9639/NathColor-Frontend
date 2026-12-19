import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router';
import {
  AlertCircle,
  Boxes,
  ClipboardList,
  Factory,
  Lock,
  IdCard,
  ShieldCheck,
} from 'lucide-react';
import { BrandLogo } from '@/components/brand/brand-logo';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/services/http/client';
import { session } from '@/services/auth/session';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';
import { loginIdHelp, normalizeLoginId } from '@login-id';

const APP_NAME = 'NathColor+';

const FEATURES = [
  { icon: ClipboardList, title: 'Orders', description: 'Search orders and follow status from requisition to dispatch.' },
  { icon: Factory, title: 'Production', description: 'Record every stage from jet dyeing to stenter finishing.' },
  { icon: Boxes, title: 'Stock', description: 'Live greige, yarn and job card lot balances.' },
];

function BrandPanel() {
  return (
    <aside
      aria-label={`${APP_NAME} overview`}
      className="relative isolate flex auth-brand-panel min-h-[84px] w-full shrink-0 items-center overflow-hidden px-4 py-3 text-primary-foreground sm:px-6 lg:sticky lg:top-0 lg:h-dvh lg:min-h-0 lg:flex-col lg:items-stretch lg:justify-between lg:gap-6 lg:overflow-y-auto lg:px-8 lg:py-8 xl:px-12 xl:py-10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.08] [background-image:radial-gradient(currentColor_1px,transparent_1px)] [background-size:22px_22px]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 -z-10 size-96 rounded-full bg-primary-foreground/5 blur-2xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -left-24 -z-10 size-[28rem] rounded-full bg-brand/10 blur-3xl" />

      <div className="relative z-10 flex w-full min-w-0 shrink-0 items-center lg:py-0">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <span className="inline-flex shrink-0 items-center rounded-xl bg-white px-2.5 py-2 shadow-md ring-1 ring-black/5 sm:px-3">
            <BrandLogo markClassName="h-7 sm:h-8 lg:h-10" wordmarkClassName="h-4 lg:h-5" />
          </span>
          <span aria-hidden="true" className="hidden h-8 w-px shrink-0 bg-primary-foreground/25 sm:block" />
          <span className="hidden min-w-0 truncate text-sm font-semibold tracking-tight sm:block sm:text-base lg:text-lg">
            {APP_NAME}
          </span>
        </div>
      </div>

      <div className="relative z-10 hidden w-full max-w-lg shrink-0 lg:block lg:py-6 xl:py-10">
        <p className="inline-flex items-center gap-2 rounded-full bg-primary-foreground/10 px-3 py-1 text-xs font-medium tracking-wide text-primary-foreground/90 ring-1 ring-primary-foreground/15">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-brand" />
          Textile production &amp; inventory
        </p>
        <h1 className="mt-5 text-balance text-3xl font-semibold leading-[1.15] tracking-tight xl:text-[2.75rem]">
          Every order, lot and job card in one place.
        </h1>
        <p className="mt-4 max-w-md text-pretty leading-relaxed text-primary-foreground/75">
          Track greige requisitions, dyeing programs, stock levels and production stages from the shop floor to dispatch.
        </p>
        <ul className="mt-8 flex flex-col gap-3 xl:mt-10">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <li
              key={title}
              className="flex items-start gap-4 rounded-xl bg-primary-foreground/[0.06] p-4 ring-1 ring-primary-foreground/10"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-foreground/10 ring-1 ring-primary-foreground/15">
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-medium">{title}</span>
                <span className="mt-0.5 block text-sm leading-relaxed text-primary-foreground/70">
                  {description}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="relative z-10 hidden w-full shrink-0 items-start gap-2 text-xs leading-relaxed text-primary-foreground/70 lg:flex">
        <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
        Authorised personnel only. Please keep your sign-in details secure.
      </p>
    </aside>
  );
}

// ?next=/planning/jki-dyeing/machine — the authenticated React route to open.
export function nextPath(search) {
  return appPath(new URLSearchParams(search || '').get('next'));
}
function appPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\x00-\x1f\x7f]/.test(value)) return '';
  const origin = window.location.origin;
  try {
    const destination = new URL(value, origin);
    if (destination.origin !== origin || /^\/login(?:\/|$)/i.test(decodeURIComponent(destination.pathname))) return '';
    return destination.pathname + destination.search + destination.hash;
  } catch {
    return '';
  }
}
export function openNext(next, navigate) {
  if (/^\/jki-dyeing(?:\/|$)/.test(next)) {
    const previous = new URL(next, window.location.origin);
    const section = previous.hash.startsWith('#/') ? previous.hash.slice(2) : '';
    navigate('/planning/jki-dyeing' + (section ? '/' + section : ''), { replace:true });
  } else navigate(next || '/', { replace: true });
}
export function AfterLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    openNext(nextPath(location.search) || appPath(location.state?.from), navigate);
  }, [location.search, location.state, navigate]);
  return null;
}

export function LoginPage() {
  const { login } = useAuth();
  const [needsDevice, setNeedsDevice] = useState(false);
  const [serverError, setServerError] = useState(null);
  const remembered = session.getRememberedLoginId();

  const { register, handleSubmit, formState, resetField, setError } = useForm({
    defaultValues: { loginId: remembered, password: '', deviceCode: '', remember: !!remembered },
    shouldUnregister: true,
  });

  const onSubmit = handleSubmit(async (values) => {
    toast.dismiss();
    setServerError(null);
    const deviceCode = values.deviceCode?.trim();
    if (needsDevice && !deviceCode) {
      setError('deviceCode', { message: 'Enter your one-time browser setup code.' }, { shouldFocus: true });
      return;
    }
    try {
      await login(values.loginId, values.password, values.remember, needsDevice ? deviceCode : undefined);
      toast.success('Signed in successfully.');
    } catch (error) {
      if (error.code === 'DEVICE_REQUIRED') {
        setNeedsDevice(true);
        if (needsDevice) setError('deviceCode', { message: errorMessage(error) }, { shouldFocus: true });
      } else {
        setServerError(errorMessage(error));
      }
    }
  });

  return (
    <main className="auth-page-scroll h-dvh w-full overflow-x-clip overflow-y-auto overscroll-contain bg-background lg:grid lg:grid-cols-[minmax(350px,43%)_minmax(0,1fr)]">
      <BrandPanel />

      <section className="auth-form-panel flex min-h-[calc(100dvh-84px)] min-w-0 flex-col lg:min-h-dvh">
        <div className="flex w-full flex-1 items-center justify-center px-4 py-7 sm:px-6 sm:py-10 lg:px-7 lg:py-8 xl:px-10">
          <div className="mx-auto w-full max-w-[448px] min-w-0">
            <form
              onSubmit={onSubmit}
              noValidate
              aria-describedby={serverError ? 'login-error' : undefined}
              className="auth-form-card relative flex w-full min-w-0 flex-col gap-5 overflow-hidden rounded-2xl border border-border bg-surface p-5 min-[380px]:p-6 sm:p-8 xl:p-9"
            >
              <span aria-hidden="true" className="absolute inset-x-0 top-0 flex h-1">
                <span className="flex-[3] bg-brand" />
                <span className="flex-1 bg-rose-mist" />
              </span>

              <div>
                <p className="text-sm font-medium text-primary">Welcome back</p>
                <h2 className="mt-1 text-balance text-[1.45rem] font-semibold leading-tight tracking-tight sm:text-[1.75rem]">
                  Sign in to {APP_NAME}
                </h2>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  Use your NathColor account to access NathColor and the JKI Dyeing Planner.
                </p>
              </div>

              {serverError && (
                <div id="login-error" role="alert" className="flex items-start gap-2 rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-sm text-danger">
                  <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <span>{serverError}</span>
                </div>
              )}

              <Field label="Employee ID / Login ID" required htmlFor="loginId" error={formState.errors.loginId?.message}>
                <div className="relative">
                  <IdCard aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="loginId"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Enter your Login ID"
                    autoFocus={!remembered}
                    aria-invalid={!!formState.errors.loginId}
                    className="pl-9"
                    {...register('loginId', { validate: value => !!normalizeLoginId(value) || loginIdHelp, onChange: () => {
                      if (needsDevice) {
                        resetField('deviceCode');
                        setNeedsDevice(false);
                      }
                      setServerError(null);
                    } })}
                  />
                </div>
              </Field>

              <Field label="Password or PIN" required htmlFor="password" error={formState.errors.password?.message}>
                <PasswordInput id="password" icon={Lock} autoComplete="current-password"
                  autoFocus={!!remembered} {...register('password', { required: 'Enter your password or PIN.', onChange: () => {
                    if (needsDevice) {
                      resetField('deviceCode');
                      setNeedsDevice(false);
                    }
                    setServerError(null);
                  } })} />
              </Field>

              {needsDevice && <Field label="Browser setup code" required htmlFor="deviceCode" error={formState.errors.deviceCode?.message}
                hint="Get a one-time code from Account settings in a browser you already use. If you lost access, contact your administrator.">
                <Input id="deviceCode" autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} autoFocus
                  {...register('deviceCode')} />
              </Field>}

              <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm select-none">
                <input type="checkbox" className="size-4 cursor-pointer rounded accent-primary" {...register('remember')} />
                Remember my Login ID on this device
              </label>

              <Button type="submit" size="lg" loading={formState.isSubmitting} className="w-full">
                Sign in
              </Button>

              <p className="border-t border-border pt-4 text-center text-xs leading-relaxed text-muted-foreground">
                Forgot your password or Login ID? Contact your administrator to verify your employee identity and recover access.
              </p>
            </form>

            <p className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground lg:hidden">
              <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
              Authorised personnel only.
            </p>
          </div>
        </div>

        <footer className="w-full shrink-0 px-4 pb-5 pt-2 text-center text-xs text-muted-foreground sm:pb-6">
          © {new Date().getFullYear()} {APP_NAME}. All rights reserved.
        </footer>
      </section>
    </main>
  );
}
