import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { api, type OverviewMetrics, type QueueHealth, type ThroughputPoint } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader, LoadingState, ErrorState } from '@/components/ui/states';
import { useRealtime } from '@/lib/realtime';

export function AnalyticsPage() {
  useRealtime();

  const overview = useQuery({
    queryKey: ['overview'],
    queryFn: async () => (await api.get<OverviewMetrics>('/analytics/overview')).data,
    refetchInterval: 15000,
  });

  const throughput = useQuery({
    queryKey: ['throughput'],
    queryFn: async () => (await api.get<ThroughputPoint[]>('/analytics/throughput', { params: { hours: 24 } })).data,
    refetchInterval: 30000,
  });

  const queueHealth = useQuery({
    queryKey: ['queue-health'],
    queryFn: async () => (await api.get<QueueHealth[]>('/analytics/queue-health')).data,
    refetchInterval: 15000,
  });

  if (overview.isLoading) return <LoadingState />;
  if (overview.isError) return <ErrorState message="Failed to load analytics" />;

  const chartData = throughput.data?.map((p) => ({
    hour: p.hour.slice(11, 13) + ':00',
    completed: p.completed,
    failed: p.failed,
  })) ?? [];

  const m = overview.data!;

  return (
    <div>
      <PageHeader
        title="Analytics"
        description="Throughput, success rates, and queue performance"
      />

      <div className="mb-6 grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Success Rate</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{m.successRate.toFixed(1)}%</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Avg Duration</CardTitle></CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {m.avgDurationMs != null ? `${Math.round(m.avgDurationMs)}ms` : '—'}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Dead Letter</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{m.deadLetterJobs}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Active Workers</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{m.activeWorkers}</div></CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Throughput (24h)</CardTitle></CardHeader>
          <CardContent className="h-72">
            {chartData.length === 0 ? (
              <p className="text-sm text-muted-foreground">No execution data yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(217 33% 18%)" />
                  <XAxis dataKey="hour" stroke="hsl(215 20% 65%)" fontSize={12} />
                  <YAxis stroke="hsl(215 20% 65%)" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(222 47% 9%)',
                      border: '1px solid hsl(217 33% 18%)',
                      borderRadius: '0.5rem',
                    }}
                  />
                  <Legend />
                  <Bar dataKey="completed" fill="hsl(142 76% 36%)" name="Completed" />
                  <Bar dataKey="failed" fill="hsl(0 62% 50%)" name="Failed" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Queue Status Breakdown</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {queueHealth.data?.map((q) => (
              <div key={q.id} className="rounded-md border p-3">
                <div className="mb-2 font-medium">{q.name}</div>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(q.statusBreakdown).map(([status, count]) => (
                    <span key={status} className="rounded bg-muted px-2 py-1 text-xs">
                      {status}: {count}
                    </span>
                  ))}
                  {Object.keys(q.statusBreakdown).length === 0 && (
                    <span className="text-xs text-muted-foreground">No jobs</span>
                  )}
                </div>
              </div>
            ))}
            {!queueHealth.data?.length && (
              <p className="text-sm text-muted-foreground">No queues configured.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
