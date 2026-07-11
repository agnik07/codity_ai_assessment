import { cn } from '@/lib/utils';

const variants: Record<string, string> = {
  QUEUED: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  SCHEDULED: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  CLAIMED: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  RUNNING: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  COMPLETED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  FAILED: 'bg-red-500/15 text-red-300 border-red-500/30',
  DEAD_LETTER: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  ONLINE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  OFFLINE: 'bg-muted text-muted-foreground border-border',
  DRAINING: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
};

export function Badge({
  children,
  status,
  className,
}: {
  children: React.ReactNode;
  status?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        status ? variants[status] ?? 'bg-secondary text-secondary-foreground' : 'bg-secondary',
        className,
      )}
    >
      {children}
    </span>
  );
}
