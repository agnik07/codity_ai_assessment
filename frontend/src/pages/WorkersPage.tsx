import { useQuery } from '@tanstack/react-query';
import { Server, Cpu, HardDrive } from 'lucide-react';
import { api, type Paginated, type Worker } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeader, LoadingState, ErrorState, EmptyState } from '@/components/ui/states';
import { useRealtime } from '@/lib/realtime';

export function WorkersPage() {
  useRealtime();

  const workers = useQuery({
    queryKey: ['workers'],
    queryFn: async () => (await api.get<Paginated<Worker>>('/workers')).data,
    refetchInterval: 10000,
  });

  if (workers.isLoading) return <LoadingState />;
  if (workers.isError) return <ErrorState message="Failed to load workers" />;

  const online = workers.data?.data.filter((w) => w.status === 'ONLINE').length ?? 0;

  return (
    <div>
      <PageHeader
        title="Workers"
        description={`${online} online of ${workers.data?.data.length ?? 0} registered workers`}
      />

      {!workers.data?.data.length ? (
        <EmptyState message="No workers registered. Start the worker service to see activity." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {workers.data.data.map((worker) => (
            <Card key={worker.id}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Server className="h-4 w-4" />
                  {worker.name}
                </CardTitle>
                <Badge status={worker.status}>{worker.status}</Badge>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="text-muted-foreground">{worker.hostname}</div>
                <div>Concurrency: {worker.concurrency}</div>
                <div>Active jobs: {worker._count?.jobs ?? 0}</div>
                <div>Executions: {worker._count?.executions ?? 0}</div>
                {worker.lastHeartbeatAt && (
                  <div className="text-xs text-muted-foreground">
                    Last heartbeat: {new Date(worker.lastHeartbeatAt).toLocaleString()}
                  </div>
                )}
                <div className="flex gap-4 pt-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Cpu className="h-3 w-3" />
                    CPU cached
                  </span>
                  <span className="flex items-center gap-1">
                    <HardDrive className="h-3 w-3" />
                    Mem cached
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
