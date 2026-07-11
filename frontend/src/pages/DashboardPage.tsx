import { useQuery } from '@tanstack/react-query';
import { Briefcase, CheckCircle2, Server, XCircle, Activity } from 'lucide-react';
import { api, type OverviewMetrics, type QueueHealth } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader, LoadingState, ErrorState } from '@/components/ui/states';
import { Badge } from '@/components/ui/badge';
import { useRealtime } from '@/lib/realtime';

function StatCard({
  title,
  value,
  icon: Icon,
  subtitle,
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  subtitle?: string;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </CardContent>
    </Card>
  );
}

export function DashboardPage() {
  useRealtime();

  const overview = useQuery({
    queryKey: ['overview'],
    queryFn: async () => (await api.get<OverviewMetrics>('/analytics/overview')).data,
    refetchInterval: 15000,
  });

  const queueHealth = useQuery({
    queryKey: ['queue-health'],
    queryFn: async () => (await api.get<QueueHealth[]>('/analytics/queue-health')).data,
    refetchInterval: 15000,
  });

  if (overview.isLoading) return <LoadingState />;
  if (overview.isError) return <ErrorState message="Failed to load dashboard metrics" />;

  const m = overview.data!;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Real-time overview of jobs, workers, and queue health"
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <StatCard title="Total Jobs" value={m.totalJobs} icon={Briefcase} />
        <StatCard title="Running" value={m.runningJobs} icon={Activity} />
        <StatCard title="Completed" value={m.completedJobs} icon={CheckCircle2} />
        <StatCard title="Failed" value={m.failedJobs} icon={XCircle} subtitle={`${m.deadLetterJobs} in DLQ`} />
        <StatCard title="Active Workers" value={m.activeWorkers} icon={Server} subtitle={`${m.queueCount} queues`} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Success Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{m.successRate.toFixed(1)}%</div>
            <p className="text-sm text-muted-foreground">
              Avg duration: {m.avgDurationMs != null ? `${Math.round(m.avgDurationMs)}ms` : '—'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Queue Health</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {queueHealth.isLoading && <LoadingState message="Loading queues..." />}
            {queueHealth.data?.length === 0 && (
              <p className="text-sm text-muted-foreground">No queues configured yet.</p>
            )}
            {queueHealth.data?.map((q) => (
              <div key={q.id} className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <div className="font-medium">{q.name}</div>
                  <div className="text-xs text-muted-foreground">{q.jobCount} jobs · {q.deadLetterCount} DLQ</div>
                </div>
                <Badge status={q.paused ? 'OFFLINE' : 'ONLINE'}>{q.paused ? 'Paused' : 'Active'}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
