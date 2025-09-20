import { Provider } from '@nestjs/common';
import Redlock from 'redlock';
import Redis from 'ioredis';

export const redLockProvider: Provider = {
  provide: 'REDLOCK',
  inject: ['REDIS_CLIENT'],
  useFactory: (redis: Redis) => {
    return new Redlock([redis], {
      retryCount: 3,
      retryDelay: 200,
      retryJitter: 200,
    });
  },
};
