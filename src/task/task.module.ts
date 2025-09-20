import { Module } from '@nestjs/common';
import { TaskService } from './task.service';
import { TaskController } from './task.controller';
import { PrismaService } from 'prisma/prisma.service';
import { RedisModule } from 'src/redis/redis.module';
import { redLockProvider } from 'src/redis/redis.provider';

@Module({
  imports: [RedisModule],
  controllers: [TaskController],
  providers: [TaskService, PrismaService, redLockProvider],
})
export class TaskModule {}
