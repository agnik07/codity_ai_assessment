import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { api, type JobLog, type Paginated } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeader, LoadingState, ErrorState, EmptyState } from '@/components/ui/states';
import { useRealtime } from '@/lib/realtime';

interface DeadLetterEntry {
  id: string;
  reason: string;
  movedAt: string;
  job: { id: string; name: string; type: string; retryCount: number };
  queue: { id: string; name: string };
}

interface RecentLog extends JobLog {
  job?: { id: string; name: string };
}

export function LogsPage() {
  useRealtime();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'recent' | 'dlq'>('recent');

  const recentLogs = useQuery({
    queryKey: ['recent-logs'],
    queryFn: async () => (await api.get<Paginated<RecentLog>>('/logs/recent')).data,
    refetchInterval: 10000,
    enabled: tab === 'recent',
  });

  const deadLetters = useQuery({
    queryKey: ['dead-letters'],
    queryFn: async () => (await api.get<Paginated<DeadLetterEntry>>('/logs/dead-letter')).data,
    refetchInterval: 15000,
    enabled: tab === 'dlq',
  });

  const retryJob = useMutation({
    mutationFn: async (jobId: string) => (await api.post(`/jobs/${jobId}/retry`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dead-letters'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });

  return (
    <div>
      <PageHeader
        title="Logs"
        description="Execution logs and dead letter queue entries"
      />

      <div className="mb-4 flex gap-2">
        <Button variant={tab === 'recent' ? 'default' : 'outline'} onClick={() => setTab('recent')}>
          Recent Logs
        </Button>
        <Button variant={tab === 'dlq' ? 'default' : 'outline'} onClick={() => setTab('dlq')}>
          Dead Letter Queue
        </Button>
      </div>

      {tab === 'recent' && (
        <Card>
          <CardHeader><CardTitle>Recent Execution Logs</CardTitle></CardHeader>
          <CardContent>
            {recentLogs.isLoading && <LoadingState />}
            {recentLogs.isError && <ErrorState message="Failed to load logs" />}
            {!recentLogs.isLoading && !recentLogs.data?.data.length && (
              <EmptyState message="No logs yet. Create and run jobs to see activity." />
            )}
            <div className="max-h-[600px] space-y-2 overflow-y-auto">
              {recentLogs.data?.data.map((log) => (
                <div key={log.id} className="rounded border p-3 text-sm">
                  <div className="mb-1 flex items-center gap-2">
                    <Badge status={log.level === 'ERROR' ? 'FAILED' : log.level === 'WARN' ? 'CLAIMED' : 'COMPLETED'}>
                      {log.level}
                    </Badge>
                    <span className="text-muted-foreground">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                    {log.job && (
                      <span className="font-medium">{log.job.name}</span>
                    )}
                  </div>
                  <p>{log.message}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {tab === 'dlq' && (
        <Card>
          <CardHeader><CardTitle>Dead Letter Queue</CardTitle></CardHeader>
          <CardContent>
            {deadLetters.isLoading && <LoadingState />}
            {deadLetters.isError && <ErrorState message="Failed to load dead letter entries" />}
            {!deadLetters.isLoading && !deadLetters.data?.data.length && (
              <EmptyState message="No dead letter entries. That's a good sign!" />
            )}
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr className="text-left">
                    <th className="p-3">Job</th>
                    <th className="p-3">Queue</th>
                    <th className="p-3">Retries</th>
                    <th className="p-3">Reason</th>
                    <th className="p-3">Moved At</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {deadLetters.data?.data.map((entry) => (
                    <tr key={entry.id} className="border-t">
                      <td className="p-3 font-medium">{entry.job.name}</td>
                      <td className="p-3">{entry.queue.name}</td>
                      <td className="p-3">{entry.job.retryCount}</td>
                      <td className="p-3 max-w-xs truncate text-red-300">{entry.reason}</td>
                      <td className="p-3">{new Date(entry.movedAt).toLocaleString()}</td>
                      <td className="p-3">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => retryJob.mutate(entry.job.id)}
                          disabled={retryJob.isPending}
                        >
                          <RotateCcw className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
