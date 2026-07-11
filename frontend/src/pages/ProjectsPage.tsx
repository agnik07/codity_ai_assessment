import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, type Paginated, type Project } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Textarea } from '@/components/ui/input';
import { PageHeader, LoadingState, ErrorState, EmptyState } from '@/components/ui/states';

export function ProjectsPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const projects = useQuery({
    queryKey: ['projects'],
    queryFn: async () => (await api.get<Paginated<Project>>('/projects')).data,
  });

  const createProject = useMutation({
    mutationFn: async () => (await api.post('/projects', { name, description })).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setName('');
      setDescription('');
      setShowForm(false);
    },
  });

  if (projects.isLoading) return <LoadingState />;
  if (projects.isError) return <ErrorState message="Failed to load projects" />;

  return (
    <div>
      <PageHeader
        title="Projects"
        description="Organize job queues into projects"
        action={
          <Button onClick={() => setShowForm(!showForm)}>
            <Plus className="mr-2 h-4 w-4" />
            New Project
          </Button>
        }
      />

      {showForm && (
        <Card className="mb-6">
          <CardHeader><CardTitle>Create Project</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <Button onClick={() => createProject.mutate()} disabled={!name || createProject.isPending}>
              Create
            </Button>
          </CardContent>
        </Card>
      )}

      {!projects.data?.data.length ? (
        <EmptyState message="No projects yet. Create one to get started." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.data.data.map((project) => (
            <Card key={project.id}>
              <CardHeader>
                <CardTitle>{project.name}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{project.description || 'No description'}</p>
                <p className="mt-3 text-xs text-muted-foreground">{project._count?.queues ?? 0} queues</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
