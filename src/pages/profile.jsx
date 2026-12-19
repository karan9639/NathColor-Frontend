import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { normalizeEmail, normalizeMobile, contactErrors } from '@contact-policy';
import { BrandLogo } from '@/components/brand/brand-logo';
import { ContactStatus } from '@/components/contact-status';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';
import { ErrorState, LoadingState } from '@/components/ui/panel';
import { errorMessage, http } from '@/services/http/client';

const requestPath='/user/profile/contact-verifications';
const sectionClass='rounded-2xl border border-border bg-surface p-4 sm:p-6';

function ContactEditor({channel,profile,refresh,confirm}) {
  const email=channel==='email';
  const label=email?'Email':'Mobile number';
  const original=email?profile.email:profile.phone;
  const status=email?profile.emailStatus:profile.mobileStatus;
  const available=profile.verification[channel];
  const [draft,setDraft]=useState(null);
  const [currentPassword,setPassword]=useState('');
  const [proof,setProof]=useState('');
  const [method,setMethod]=useState('otp');
  const [mode,setMode]=useState('');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [resendAt,setResendAt]=useState(0);
  const value=draft??original;
  const normalized=(email?normalizeEmail:normalizeMobile)(value);
  const changing=value!==original&&(normalized??value.trim())!==original;
  const pending=status==='pending';
  const invalidSaved=!!original&&!(email?normalizeEmail:normalizeMobile)(original);

  async function run(which,task) {
    if (mode) return;
    setMode(which);
    setError('');
    setNotice('');
    try {await task();}
    catch (error) {setError(errorMessage(error));}
    finally {setMode('');}
  }

  function send(resend) {
    if (!resend && !normalized) {setError(contactErrors[channel]);return;}
    if (resend && Date.now()<resendAt) {setError('Wait a minute before resending.');return;}
    void run('send',async()=>{
      const {data}=await http.post(requestPath,resend?{channel,resend:true}:{channel,method});
      setResendAt(new Date(data.data.resendAt).getTime());
      setMethod(data.data.method);
      setPassword('');
      setProof('');
      setNotice(data.data.method==='link'?'Check the email address for a verification link.':'Check the contact for a six-digit code.');
      await refresh();
    });
  }

  function save() {
    if (value.trim() && !normalized) {setError(contactErrors[channel]);return;}
    if (!currentPassword) {setError('Enter your current password or PIN.');return;}
    void run('save',async()=>{
      await http.patch('/user/profile/contact',{channel,value:normalized??'',currentPassword});
      setPassword('');
      setDraft(null);
      setProof('');
      setNotice('Contact details saved.');
      await refresh();
    });
  }

  return <section className={sectionClass+' space-y-3'} aria-labelledby={channel+'-title'}>
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 id={channel+'-title'} className="font-semibold">{label}</h2>
      <span className="text-sm"><ContactStatus status={status}/></span>
    </div>
    <form noValidate className="space-y-3" onSubmit={event=>{event.preventDefault();if(changing) save();else send(false);}}>
      <Field label={email?'Contact email':'Mobile number'} htmlFor={'contact-'+channel}
        hint={email?'Optional. You can use a shared company address.':'Optional. Include the country code for numbers outside India (+91).'}>
        <Input id={'contact-'+channel} type={email?'email':'tel'} autoComplete={email?'email':'tel'}
          value={value} onChange={event=>{setDraft(event.target.value);setError('');}} disabled={!!mode}/>
      </Field>
      {changing && <Field label="Current password or PIN" htmlFor={channel+'-credential'}>
        <PasswordInput id={channel+'-credential'} autoComplete="current-password" value={currentPassword}
          disabled={!!mode} onChange={event=>setPassword(event.target.value)}/>
      </Field>}
      {invalidSaved&&!changing&&<p className="text-sm text-muted-foreground">Update this contact to a valid format before verifying it.</p>}
      {changing&&<Button type="submit" variant="outline" loading={mode==='save'} disabled={!!mode}>Save contact</Button>}
      {available && !!original && status!=='verified' && !pending && !changing && <div className="flex flex-wrap items-center gap-2">
        {email&&profile.verification.emailLink&&<label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-primary" checked={method==='link'} onChange={event=>setMethod(event.target.checked?'link':'otp')}/>
          Send a verification link
        </label>}
        <Button type="submit" variant="outline" loading={mode==='send'} disabled={!!mode}>
          {email?'Verify email':'Verify mobile'}
        </Button>
      </div>}
    </form>
    {!available && <p className="text-sm text-muted-foreground">Verification delivery is currently unavailable.</p>}
    {pending && !changing && <form noValidate className="space-y-3 border-t border-border pt-3" onSubmit={event=>{
      event.preventDefault();
      if (!/^\d{6}$/.test(proof.trim())) {setError('Enter the six-digit verification code.');return;}
      void run('verify',async()=>{
        await confirm(channel,proof);
        setDraft(null);
        setProof('');
        setNotice('Contact verified.');
      });
    }}>
      <Field label="Verification code" htmlFor={channel+'-code'}
        hint={email?'If you received a link, open it from your email instead.':undefined}>
        <Input id={channel+'-code'} autoComplete="one-time-code" inputMode="numeric" value={proof}
          onChange={event=>setProof(event.target.value)} disabled={!!mode}/>
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={mode==='verify'} disabled={!!mode}>Confirm code</Button>
        {available&&<Button variant="outline" type="button" onClick={()=>send(true)} disabled={!!mode}>
          {email&&method==='link'?'Resend link':'Resend verification'}
        </Button>}
      </div>
    </form>}
    {error&&<p role="alert" className="text-sm text-danger">{error}</p>}
    {notice&&<p role="status" className="text-sm text-muted-foreground">{notice}</p>}
  </section>;
}

function Preferences({profile,refresh}) {
  const [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const value=draft??profile.communication;
  const preferences=[
    ['email','Email notifications',profile.emailStatus==='verified'],
    ['sms','SMS notifications',profile.mobileStatus==='verified'],
    ['whatsapp','I agree to receive NathColor notifications on WhatsApp',profile.mobileStatus==='verified'],
  ];
  return <form noValidate className={sectionClass+' space-y-3'} onSubmit={async event=>{
    event.preventDefault();
    if (busy||!draft) return;
    setBusy(true);
    setError('');
    try {
      await http.patch('/user/profile/communication',draft);
      setDraft(null);
      await refresh();
      toast.success('Preferences saved.');
    } catch(error) {setError(errorMessage(error));}
    finally {setBusy(false);}
  }}>
    <h2 className="font-semibold">Communication preferences</h2>
    <p className="text-sm text-muted-foreground">Verify a contact before enabling notifications. You can turn them off here at any time.</p>
    {preferences.map(([key,label,verified])=><label key={key} className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={value[key]} disabled={busy||!verified&&!value[key]}
        onChange={event=>setDraft({...value,[key]:event.target.checked})}/>
      <span>{label}</span>
    </label>)}
    {error&&<p role="alert" className="text-sm text-danger">{error}</p>}
    <Button type="submit" disabled={!draft} loading={busy}>Save preferences</Button>
  </form>;
}

export default function Profile() {
  const { hash }=useLocation();
  const navigate=useNavigate();
  const token=new URLSearchParams(hash.slice(1)).get('verify');
  const [linkError,setLinkError]=useState('');
  const [checking,setChecking]=useState(false);
  const query=useQuery({queryKey:['account-profile'],queryFn:async({signal})=>(await http.get('/user/profile',{signal})).data.data});
  async function confirm(channel,proof) {
    const {data}=await http.post(requestPath+'/confirm',{channel,proof});
    toast.success(data.message);
    if (token) navigate('/account/contact',{replace:true});
    await query.refetch();
  }
  return <main className="auth-page-scroll h-dvh overflow-y-auto bg-background">
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-5 sm:px-6 sm:py-8">
      <header className={sectionClass+' space-y-3'}>
        <BrandLogo markClassName="h-9" wordmarkClassName="h-5"/>
        <h1 className="text-2xl font-semibold">Account profile</h1>
        {query.data&&<div>
          <p className="font-medium">{query.data.fullname}</p>
          <p className="text-sm text-muted-foreground">Login ID {query.data.loginId}</p>
          <p className="text-sm text-muted-foreground">{[query.data.department,query.data.roles.join(', ')].filter(Boolean).join(' · ')}</p>
        </div>}
        <nav aria-label="Account navigation" className="flex flex-wrap gap-4 text-sm text-primary">
          <Link className="hover:underline" to="/">Back to NathColor</Link>
          <Link className="hover:underline" to="/account/password">Change password or PIN</Link>
        </nav>
      </header>
      {token&&<section className={sectionClass+' space-y-3'}>
        <h2 className="font-semibold">Confirm your email</h2>
        <Button loading={checking} onClick={async()=>{
          setChecking(true);
          setLinkError('');
          try {await confirm('email',token);}
          catch(error){setLinkError(errorMessage(error));}
          finally {setChecking(false);}
        }}>Verify email from link</Button>
        {linkError&&<p role="alert" className="text-sm text-danger">{linkError}</p>}
      </section>}
      {query.isPending&&<LoadingState label="Loading your profile…"/>}
      {query.isError&&<ErrorState message={errorMessage(query.error)} onRetry={()=>void query.refetch()}/>}
      {query.data&&<>
        <p className="text-sm text-muted-foreground">Contact verification confirms that messages can reach the address or number. An administrator verifies employee identity separately for account recovery.</p>
        <div className="grid items-start gap-4 md:grid-cols-2">
          <ContactEditor channel="email" profile={query.data} refresh={query.refetch} confirm={confirm}/>
          <ContactEditor channel="mobile" profile={query.data} refresh={query.refetch} confirm={confirm}/>
        </div>
        <Preferences profile={query.data} refresh={query.refetch}/>
      </>}
    </div>
  </main>;
}
