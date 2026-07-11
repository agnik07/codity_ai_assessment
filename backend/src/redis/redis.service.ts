import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;
  private readonly publisher: Redis;

  constructor(private readonly config: ConfigService) {
    const url = this.config.get<string>('REDIS_URL', 'redis://localhost:6379');
    this.client = new Redis(url);
    this.publisher = new Redis(url);
  }

  getClient(): Redis {
    return this.client;
  }

  getPublisher(): Redis {
    return this.publisher;
  }

  async acquireLock(key: string, ttlMs: number): Promise<string | null> {
    const token = `${Date.now()}-${Math.random()}`;
    const result = await this.client.set(key, token, 'PX', ttlMs, 'NX');
    return result === 'OK' ? token : null;
  }

  async releaseLock(key: string, token: string): Promise<boolean> {
    const script = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;
    const result = await this.client.eval(script, 1, key, token);
    return result === 1;
  }

  async setHeartbeat(workerId: string, data: Record<string, unknown>, ttlSec = 30): Promise<void> {
    await this.client.setex(`worker:heartbeat:${workerId}`, ttlSec, JSON.stringify(data));
  }

  async getHeartbeat(workerId: string): Promise<Record<string, unknown> | null> {
    const data = await this.client.get(`worker:heartbeat:${workerId}`);
    return data ? JSON.parse(data) : null;
  }

  async publishEvent(channel: string, payload: Record<string, unknown>): Promise<void> {
    await this.publisher.publish(channel, JSON.stringify(payload));
  }

  subscribe(callback: (channel: string, message: string) => void): void {
    const subscriber = this.client.duplicate();
    subscriber.psubscribe('*');
    subscriber.on('pmessage', (_pattern, channel, message) => {
      callback(channel, message);
    });
  }

  async onModuleDestroy() {
    await this.client.quit();
    await this.publisher.quit();
  }
}
