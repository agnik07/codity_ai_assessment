import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RotateCcw, X } from 'lucide-react';
import { api, type Job, type Paginated, type Queue } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { PageHeader, LoadingState, ErrorState, EmptyState } from '@/components/ui/states';
import { useRealtime } from '@/lib/realtime';

const JOB_TYPES = ['IMMEDIATE', 'DELAYED', 'SCHEDULED', 'RECURRING', 'BATCH'] as const;

export function JobsPage() {
  useRealtime();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [form, setForm] = useState({
    queueId: '',
    name: 'test.success',
    type: 'IMMEDIATE' as (typeof JOB_TYPES)[number],
    payload: '{"message": "Hello"}',
    delayMs: '5000',
    scheduledAt: '',
    cronExpression: '*/5 * * * *',
  });

  const jobs = useQuery({
    queryKey: ['jobs', statusFilter],
    queryFn: async () => {
      const params = statusFilter ? { status: statusFilter } : {};
      return (await api.get<Paginated<Job>>('/jobs', { params })).data;
    },
    refetchInterval: 10000,
  });

  const queues = useQuery({
    queryKey: ['queues'],
    queryFn: async () => (await api.get<Paginated<Queue>>('/queues')).data,
  });

  const jobDetail = useQuery({
    queryKey: ['job', selectedJobId],
    queryFn: async () => (await api.get(`/jobs/${selectedJobId}`)).data,
    enabled: !!selectedJobId,
  });

  const createJob = useMutation({
    mutationFn: async () => {
      const payload = JSON.parse(form.payload);
      const body: Record<string, unknown> = {
        queueId: form.queueId,
        name: form.name,
        type: form.type,
        payload,
      };
      if (form.type === 'DELAYED') body.delayMs = Number(form.delayMs);
      if (form.type === 'SCHEDULED') body.scheduledAt = new Date(form.scheduledAt).toISOString();
      if (form.type === 'RECURRING') body.cronExpression = form.cronExpression;
      return (await api.post('/jobs', body)).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      setShowForm(false);
    },
  });

  const retryJob = useMutation({
    mutationFn: async (id: string) => (await api.post(`/jobs/${id}/retry`)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['jobs'] }),
  });

  const cancelJob = useMutation({
    mutationFn: async (id: string) => (await api.post(`/jobs/${id}/cancel`)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['jobs'] }),
  });

  if (jobs.isLoading) return <LoadingState />;
  if (jobs.isError) return <ErrorState message="Failed to load jobs" />;

  return (
    <div>
      <PageHeader
        title="Jobs"
        description="Create, inspect, and manage background jobs"
        action={
          <Button onClick={() => setShowForm(!showForm)}>
            <Plus className="mr-2 h-4 w-4" />
            New Job
          </Button>
        }
      />

      {showForm && (
        <Card className="mb-6">
          <CardHeader><CardTitle>Create Job</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Queue</Label>
              <Select value={form.queueId} onChange={(e) => setForm({ ...form, queueId: e.target.value })}>
                <option value="">Select queue</option>
                {queues.data?.data.map((q) => (
                  <option key={q.id} value={q.id}>{q.name}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Handler Name</Label>
              <Select value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}>
                <option value="test.success">test.success</option>
                <option value="test.fail">test.fail</option>
                <option value="email.send">email.send</option>
                <option value="report.generate">report.generate</option>
                <option value="default">default</option>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as typeof form.type })}>
                {JOB_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </div>
            {form.type === 'DELAYED' && (
              <div className="space-y-2">
                <Label>Delay (ms)</Label>
                <Input value={form.delayMs} onChange={(e) => setForm({ ...form, delayMs: e.target.value })} />
              </div>
            )}
            {form.type === 'SCHEDULED' && (
              <div className="space-y-2">
                <Label>Scheduled At</Label>
                <Input type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} />
              </div>
            )}
            {form.type === 'RECURRING' && (
              <div className="space-y-2">
                <Label>Cron Expression</Label>
                <Input value={form.cronExpression} onChange={(e) => setForm({ ...form, cronExpression: e.target.value })} />
              </div>
            )}
            <div className="space-y-2 md:col-span-2">
              <Label>Payload (JSON)</Label>
              <Textarea value={form.payload} onChange={(e) => setForm({ ...form, payload: e.target.value })} />
            </div>
            <Button
              onClick={() => createJob.mutate()}
              disabled={!form.queueId || createJob.isPending}
            >
              Create Job
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="mb-4 flex gap-2">
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-48">
          <option value="">All statuses</option>
          {['QUEUED', 'SCHEDULED', 'CLAIMED', 'RUNNING', 'COMPLETED', 'FAILED', 'DEAD_LETTER'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {!jobs.data?.data.length ? (
            <EmptyState message="No jobs found. Create one to get started." />
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr className="text-left">
                    <th className="p-3">Name</th>
                    <th className="p-3">Queue</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Retries</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.data.data.map((job) => (
                    <tr
                      key={job.id}
                      className={`cursor-pointer border-t hover:bg-muted/30 ${selectedJobId === job.id ? 'bg-muted/40' : ''}`}
                      onClick={() => setSelectedJobId(job.id)}
                    >
                      <td className="p-3 font-medium">{job.name}</td>
                      <td className="p-3">{job.queue?.name ?? '—'}</td>
                      <td className="p-3">{job.type}</td>
                      <td className="p-3"><Badge status={job.status}>{job.status}</Badge></td>
                      <td className="p-3">{job.retryCount}</td>
                      <td className="p-3" onClick={(e) => e.stopPropagation()}>
                        <div className="flex gap-1">
                          {(job.status === 'FAILED' || job.status === 'DEAD_LETTER') && (
                            <Button size="sm" variant="outline" onClick={() => retryJob.mutate(job.id)}>
                              <RotateCcw className="h-4 w-4" />
                            </Button>
                          )}
                          {(job.status === 'QUEUED' || job.status === 'SCHEDULED') && (
                            <Button size="sm" variant="outline" onClick={() => cancelJob.mutate(job.id)}>
                              <X className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <Card>
          <CardHeader><CardTitle>Job Detail</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {!selectedJobId && <p className="text-muted-foreground">Select a job to view details</p>}
            {jobDetail.isLoading && <LoadingState message="Loading job..." />}
            {jobDetail.data && (
              <>
                <div><span className="text-muted-foreground">ID:</span> {jobDetail.data.id.slice(0, 8)}...</div>
                <div><span className="text-muted-foreground">Worker:</span> {jobDetail.data.worker?.name ?? '—'}</div>
                <div><span className="text-muted-foreground">Created:</span> {new Date(jobDetail.data.createdAt).toLocaleString()}</div>
                {jobDetail.data.failureReason && (
                  <div className="rounded border border-destructive/30 bg-destructive/10 p-2 text-red-300">
                    {jobDetail.data.failureReason}
                  </div>
                )}
                <div>
                  <div className="mb-2 font-medium">Recent Logs</div>
                  <div className="max-h-64 space-y-1 overflow-y-auto">
                    {jobDetail.data.logs?.map((log: { id: string; level: string; message: string; createdAt: string }) => (
                      <div key={log.id} className="rounded border p-2 text-xs">
                        <span className="text-muted-foreground">{new Date(log.createdAt).toLocaleTimeString()}</span>
                        {' '}[{log.level}] {log.message}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
