import { FileUp } from 'lucide-react';

export function ReportFilePicker({id,file,accept,busy=false,disabled=false,onSelect,label='ERP report file',prompt='Drop your ERP file here, or choose a file',onMultiple}) {
  return <label htmlFor={id}
    onDragOver={event=>event.preventDefault()}
    onDrop={event=>{
      event.preventDefault();
      if (!disabled && !busy && event.dataTransfer.files?.length>1 && onMultiple) return onMultiple();
      const dropped=event.dataTransfer.files?.[0];
      if(dropped && !disabled && !busy) onSelect(dropped);
    }}
    className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border px-4 py-8 text-center hover:border-primary hover:bg-primary-soft/40 focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2">
    <FileUp className="size-8 text-primary" aria-hidden="true"/>
    <span className="max-w-full break-words text-sm font-medium">{file?.name || prompt}</span>
    <span className="text-xs text-muted-foreground">{accept?.replaceAll(',',', ')}</span>
    {busy && <span role="status" className="text-xs text-muted-foreground">Processing report…</span>}
    <input id={id} type="file" aria-label={label} disabled={busy||disabled} accept={accept} className="sr-only" onChange={event=>{
      const selected=event.target.files?.[0];
      if(selected) onSelect(selected);
      event.target.value='';
    }}/>
  </label>;
}
