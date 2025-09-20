/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { PrismaService } from 'prisma/prisma.service';
import Redis from 'ioredis';
import Redlock from 'redlock';
import * as crypto from 'crypto';

@Injectable()
export class TaskService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    @Inject('REDLOCK') private readonly redlock: Redlock,
  ) {}

  async create(createTaskDto: CreateTaskDto) {
    const normalizedTitle = createTaskDto.title.trim().toLowerCase();
    const lockKey = `lock:task:${crypto.createHash('sha256').update(normalizedTitle).digest('hex')}`;

    let lock;
    try {
      lock = await this.redlock.acquire([lockKey], 5000); // lock به مدت ۵ ثانیه
      const existing = await this.prisma.task.findFirst({
        where: {
          title: { equals: normalizedTitle, mode: 'insensitive' } as any,
        },
      });
      if (existing)
        throw new ConflictException('Task with this title already exists');

      const task = await this.prisma.task.create({
        data: { ...createTaskDto, title: normalizedTitle },
      });

      await this.redis.del('tasks:all');

      return task;
    } finally {
      if (lock) await lock.release().catch(() => {});
    }
  }

  async findAll() {
    const cached = await this.redis.get('tasks:all');
    if (cached) return JSON.parse(cached);

    const tasks = await this.prisma.task.findMany();

    await this.redis.set('tasks:all', JSON.stringify(tasks), 'EX', 60);
    return tasks;
  }

  async findOne(id: string) {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  async update(id: string, updateTaskDto: UpdateTaskDto) {
    let lock;
    const normalizedTitle = updateTaskDto.title?.trim().toLowerCase();

    try {
      if (normalizedTitle) {
        const lockKey = `lock:task:${crypto.createHash('sha256').update(normalizedTitle).digest('hex')}`;
        lock = await this.redlock.acquire([lockKey], 5000);
      }

      if (normalizedTitle) {
        const existing = await this.prisma.task.findFirst({
          where: {
            title: { equals: normalizedTitle, mode: 'insensitive' } as any,
          },
        });
        if (existing && existing.id !== id) {
          throw new ConflictException('Task with this title already exists');
        }
      }

      const task = await this.prisma.task.update({
        where: { id },
        data: updateTaskDto,
      });

      await this.redis.del('tasks:all');

      return task;
    } finally {
      if (lock) await lock.release().catch(() => {});
    }
  }

  async remove(id: string) {
    const lockKey = `lock:task:${id}`;
    let lock;
    try {
      lock = await this.redlock.acquire([lockKey], 5000);

      const deleted = await this.prisma.task.delete({ where: { id } });

      await this.redis.del('tasks:all');

      return deleted;
    } finally {
      if (lock) await lock.release().catch(() => {});
    }
  }
}
