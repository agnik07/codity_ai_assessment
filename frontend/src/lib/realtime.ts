import { useEffect } from 'react';
import { io, Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';

let socket: Socket | null = null;

export function useRealtime() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const wsUrl =
      import.meta.env.VITE_WS_URL ||
      (import.meta.env.DEV
        ? 'http://localhost:3000/events'
        : `${window.location.origin}/events`);
    socket = io(wsUrl, { transports: ['websocket', 'polling'] });

    const invalidate = () => {
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['workers'] });
      queryClient.invalidateQueries({ queryKey: ['queue-health'] });
      queryClient.invalidateQueries({ queryKey: ['throughput'] });
    };

    socket.on('event', invalidate);
    socket.on('job:created', invalidate);
    socket.on('job:completed', invalidate);
    socket.on('job:failed', invalidate);
    socket.on('job:claimed', invalidate);
    socket.on('worker:registered', invalidate);

    return () => {
      socket?.disconnect();
      socket = null;
    };
  }, [queryClient]);
}
