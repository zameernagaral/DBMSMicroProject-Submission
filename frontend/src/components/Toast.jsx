export default function Toast({message,actionLabel,onAction,onDismiss}){
  if(!message)return null;
  return <div role="status" aria-live="polite" className="fixed bottom-4 left-1/2 z-[60] flex w-[min(92vw,34rem)] -translate-x-1/2 items-center gap-4 rounded-md border border-line bg-surface px-4 py-3 text-sm">
    <span className="min-w-0 flex-1">{message}</span>
    {actionLabel&&<button type="button" onClick={onAction} className="font-semibold text-accent">{actionLabel}</button>}
    {onDismiss&&<button type="button" aria-label="Dismiss notification" title="Dismiss notification" onClick={onDismiss} className="rounded px-2 text-muted">×</button>}
  </div>;
}
