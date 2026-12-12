import ModalFrame from './ModalFrame';
import { Button } from './Panel';

export default function ConfirmDialog({title,body,error,confirmLabel,keepLabel='Keep it',onConfirm,onClose,triggerRef,busy=false}){
  return <ModalFrame title={title} onClose={onClose} triggerRef={triggerRef} actions={<div className="mt-6 flex justify-end gap-2"><button type="button" data-initial-focus onClick={onClose} className="rounded-md border border-line px-4 py-2.5 text-sm font-semibold text-muted hover:bg-bg">{keepLabel}</button><Button type="button" disabled={busy} onClick={onConfirm} className="bg-danger text-button hover:brightness-95">{busy?'Deleting…':confirmLabel}</Button></div>}>
    <><p className="text-sm leading-relaxed text-muted">{body}</p>{error&&<p role="alert" className="mt-3 rounded-md border border-danger/30 bg-danger-bg p-3 text-sm text-danger-text">{error}</p>}</>
  </ModalFrame>;
}
