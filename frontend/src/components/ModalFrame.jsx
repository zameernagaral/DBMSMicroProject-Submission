import { useEffect, useRef } from 'react';

const selector='a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
export default function ModalFrame({title,onClose,children,initialFocusRef,triggerRef,actions}){
  const dialogRef=useRef(null);
  const closeRef=useRef(onClose);closeRef.current=onClose;
  useEffect(()=>{
    const previous=document.activeElement;
    (initialFocusRef?.current||dialogRef.current?.querySelector('[data-initial-focus]')||dialogRef.current?.querySelector(selector))?.focus();
    const onKeyDown=event=>{
      if(event.key==='Escape'){event.preventDefault();closeRef.current();return;}
      if(event.key!=='Tab')return;
      const items=[...dialogRef.current.querySelectorAll(selector)].filter(el=>el.offsetParent!==null);
      if(!items.length){event.preventDefault();dialogRef.current.focus();return;}
      const first=items[0],last=items[items.length-1];
      if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialogRef.current)){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    };
    document.addEventListener('keydown',onKeyDown);
    return()=>{document.removeEventListener('keydown',onKeyDown);requestAnimationFrame(()=>{if(triggerRef?.current?.isConnected)triggerRef.current.focus();else if(previous?.isConnected)previous.focus();else document.querySelector('main')?.focus();});};
  },[initialFocusRef,triggerRef]);
  return <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/40 p-4" onMouseDown={event=>event.target===event.currentTarget&&onClose()}>
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="modal-title" tabIndex={-1} className="w-full max-w-xl rounded-lg border border-line bg-panel p-5 text-ink">
      <div className="mb-5 flex items-start justify-between gap-4"><h2 id="modal-title" className="text-2xl font-semibold">{title}</h2><button type="button" aria-label="Close dialog" title="Close dialog" onClick={onClose} className="rounded-md border border-line px-2.5 py-1 text-lg text-muted hover:bg-bg">×</button></div>
      {children}{actions}
    </section>
  </div>;
}
