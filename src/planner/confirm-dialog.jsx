import { useId } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

// `question` stays set while the dialog closes, so its text does not flicker away first.
export function ConfirmDialog({question,answer}) {
  const id=useId();
  return <Dialog open={!!question?.open} onOpenChange={open=>{if(!open)answer(false);}}
    role="alertdialog" describedBy={question?.text ? id : undefined} title={question?.title}
    footer={<>
      <Button variant="outline" onClick={()=>answer(false)}>{question?.no || 'Cancel'}</Button>
      <Button variant={question?.danger?'danger':'primary'} onClick={()=>answer(true)}>{question?.yes || 'OK'}</Button>
    </>}>
    <div id={id} className="whitespace-pre-line text-sm text-muted-foreground">{question?.text}</div>
  </Dialog>;
}
