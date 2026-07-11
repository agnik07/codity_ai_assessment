import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pause, Play } from 'lucide-react';
import { api, type Paginated, type Project, type Queue } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { PageHeader, LoadingState, ErrorState, EmptyState } from '@/components/ui/states';

export function QueuesPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState('');

  const queues = useQuery({
    queryKey: ['queues'],
    queryFn: async () => (await api.get<Paginated<Queue>>('/queues')).data,
  });

  const projects = useQuery({
    queryKey: ['projects'],
    queryFn: async () => (await api.get<Paginated<Project>>('/projects')).data,
  });

  const createQueue = useMutation({
    mutationFn: async () =>
      (await api.post('/queues', { name, projectId, concurrencyLimit: 5 })).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['queues'] });
      setName('');
      setShowForm(false);
    },
  });

  const togglePause = useMutation({
    mutationFn: async ({ id, paused }: { id: string; paused: boolean }) =>
      (await api.post(`/queues/${id}/${paused ? 'resume' : 'pause'}`)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['queues'] }),
  });

  if (queues.isLoading) return <LoadingState />;
  if (queues.isError) return <ErrorState message="Failed to load queues" />;

  return (
    <div>
      <PageHeader
        title="Queues"
        description="Configure job queues with priority and concurrency"
        action={
          <Button onClick={() => setShowForm(!showForm)}>
            <Plus className="mr-2 h-4 w-4" />
            New Queue
          </Button>
        }
      />

      {showForm && (
        <Card className="mb-6">
          <CardHeader><CardTitle>Create Queue</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Project</Label>
              <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">Select project</option>
                {projects.data?.data.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </div>
            <Button
              onClick={() => createQueue.mutate()}
              disabled={!name || !projectId || createQueue.isPending}
            >
              Create Queue
            </Button>
          </CardContent>
        </Card>
      )}

      {!queues.data?.data.length ? (
        <EmptyState message="No queues configured." />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr className="text-left">
                <th className="p-3">Name</th>
                <th className="p-3">Priority</th>
                <th className="p-3">Concurrency</th>
                <th className="p-3">Jobs</th>
                <th className="p-3">Status</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {queues.data.data.map((queue) => (
                <tr key={queue.id} className="border-t">
                  <td className="p-3 font-medium">{queue.name}</td>
                  <td className="p-3">{queue.priority}</td>
                  <td className="p-3">{queue.concurrencyLimit}</td>
                  <td className="p-3">{queue._count?.jobs ?? 0}</td>
                  <td className="p-3">
                    <Badge status={queue.paused ? 'OFFLINE' : 'ONLINE'}>
                      {queue.paused ? 'Paused' : 'Active'}
                    </Badge>
                  </td>
                  <td className="p-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => togglePause.mutate({ id: queue.id, paused: queue.paused })}
                    >
                      {queue.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
