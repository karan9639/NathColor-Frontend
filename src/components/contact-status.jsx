const labels={verified:'Verified',unverified:'Not verified',pending:'Verification pending',missing:'Not provided'};

export function ContactStatus({status}) {
  return <span className={status==='verified'?'text-success':status==='pending'?'text-primary':'text-muted-foreground'}>
    {labels[status] || labels.missing}
  </span>;
}
