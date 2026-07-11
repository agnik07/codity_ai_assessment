import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server } from 'socket.io';
import { RedisService } from '../redis/redis.service';

@WebSocketGateway({
  cors: { origin: '*' },
  namespace: '/events',
})
export class EventsGateway implements OnGatewayInit {
  private readonly logger = new Logger(EventsGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(private readonly redis: RedisService) {}

  afterInit() {
    this.redis.subscribe((channel, message) => {
      try {
        const payload = JSON.parse(message);
        this.server.emit(channel, payload);
        this.server.emit('event', { channel, payload });
      } catch (err) {
        this.logger.warn(`Failed to broadcast event on ${channel}: ${err}`);
      }
    });
    this.logger.log('WebSocket gateway listening for Redis events');
  }
}
