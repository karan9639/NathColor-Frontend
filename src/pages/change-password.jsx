import { useRef, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { toast } from 'sonner';
import {
  credentialPolicy, minimumFactoryPasswordLength, minimumPinLength, minimumPortablePasswordLength,
} from '@credential-policy';
import { useAuth } from '@/hooks/useAuth';
import { BrandLogo } from '@/components/brand/brand-logo';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';
import { errorMessage, http } from '@/services/http/client';

export default function ChangePassword() {
  const { logout, clearSession, user, isAdmin } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [deviceError, setDeviceError] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const action = useRef(false);
  if (!user) return <Navigate to="/login" replace />;

  const temporary = user.mustChangePassword;
  const supportsPin = !isAdmin;
  const fields = [
    ['currentPassword', temporary ? 'Temporary password' : supportsPin ? 'Current password or PIN' : 'Current password', 'current-password'],
    ['newPassword', supportsPin ? 'New password or PIN' : 'New password', 'new-password'],
    ['confirmPassword', supportsPin ? 'Confirm password or PIN' : 'Confirm new password', 'new-password'],
  ];

  function updateField(key, value) {
    setForm(current => ({ ...current, [key]: value }));
    setErrors(current => ({ ...current, [key]: '' }));
    if (key === 'currentPassword') setDeviceError('');
    setMessage('');
  }

  async function run(which, request) {
    if (action.current) return;
    action.current = true;
    setBusy(which);
    setMessage('');
    setDeviceError('');
    try {
      await request();
    } catch (error) {
      const message = errorMessage(error);
      if (error.code === 'CURRENT_CREDENTIAL_INCORRECT') setErrors({ currentPassword: message });
      else if (which === 'device') setDeviceError(message);
      else setMessage(message);
    } finally {
      action.current = false;
      setBusy('');
    }
  }

  function submit(event) {
    event.preventDefault();
    const policy = credentialPolicy(form.newPassword, { administrator: isAdmin });
    const invalid = {};
    if (!form.currentPassword) invalid.currentPassword = temporary ? 'Enter your temporary password.' : 'Enter your current password or PIN.';
    if (policy.error) invalid.newPassword = policy.error;
    else if (temporary && form.currentPassword === form.newPassword) invalid.newPassword = 'Choose a different password.';
    if (form.newPassword !== form.confirmPassword) invalid.confirmPassword = 'Passwords do not match.';
    setErrors(invalid);
    const first = Object.keys(invalid)[0];
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }
    void run('change', async () => {
      await http.patch('/user/password', form);
      clearSession();
      toast.success('Saved. Sign in with your new password or PIN.');
    });
  }

  function setUpBrowser() {
    if (!form.currentPassword) {
      setErrors(current => ({ ...current, currentPassword: 'Enter your current password or PIN.' }));
      document.getElementById('currentPassword')?.focus();
      return;
    }
    void run('device', async () => {
      const { data } = await http.post('/user/trusted-browser-code', { currentPassword: form.currentPassword });
      setCode(data.data.deviceCode);
    });
  }

  return <main className="auth-page-scroll h-dvh overflow-y-auto bg-background">
    <div className="mx-auto flex min-h-full w-full max-w-xl flex-col justify-center gap-4 px-4 py-6 sm:px-6 sm:py-10">
      <form noValidate onSubmit={submit} className="auth-form-card w-full space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-8">
        <BrandLogo markClassName="h-9" wordmarkClassName="h-5" />
        <div>
          <h1 className="text-xl font-semibold">{temporary ? 'Replace temporary password' : 'Account settings'}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {supportsPin
              ? `Use a PIN of at least ${minimumPinLength} digits or a password of at least ${minimumFactoryPasswordLength} characters. This browser will be trusted for a PIN or a shorter password. A password of ${minimumPortablePasswordLength} characters or more can be used on any browser.`
              : `Use at least ${minimumPortablePasswordLength} characters. A passphrase works well.`}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">Saving signs you out of NathColor and the JKI Dyeing Planner on all devices.</p>
        </div>
        {fields.map(([key, label, autoComplete]) => <Field key={key} label={label} htmlFor={key} required error={errors[key]}>
          <PasswordInput id={key} name={key} autoComplete={autoComplete} disabled={!!busy}
            value={form[key]} onChange={event => updateField(key, event.target.value)} />
        </Field>)}
        {message && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{message}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" loading={busy === 'change'} disabled={!!busy}>Save password</Button>
          {temporary
            ? <Button type="button" variant="outline" disabled={!!busy} onClick={() => void run('logout', logout)}>Sign out</Button>
            : <Link to="/account/contact" className="rounded-lg px-3 py-2 text-sm font-medium text-primary hover:underline">Account profile</Link>}
        </div>
      </form>

      {user.requiresTrustedDevice && !temporary && <section aria-labelledby="setup-browser-title"
        className="w-full space-y-3 rounded-2xl border border-border bg-surface p-5 sm:px-8">
        <h2 id="setup-browser-title" className="font-semibold">Set up another browser</h2>
        <p className="text-sm text-muted-foreground">
          Enter your current password or PIN above to create a one-time code. Sign in on the new browser and enter the code when prompted.
        </p>
        <Button type="button" variant="outline" loading={busy === 'device'} disabled={!!busy} onClick={setUpBrowser}>Create setup code</Button>
        {deviceError && <p role="alert" className="text-sm text-danger">{deviceError}</p>}
        {code && <Field label="Your setup code" htmlFor="setupCode" hint="Use this code once within 10 minutes. Keep it private.">
          <Input id="setupCode" className="font-mono" value={code} readOnly onFocus={event => event.target.select()} autoComplete="off" />
        </Field>}
      </section>}
    </div>
  </main>;
}
