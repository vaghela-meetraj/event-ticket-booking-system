import { type PrismaClient } from '@prisma/client';
import { ConflictError } from '../errors/app-error';
import type { UserRole } from '../utils/jwt';
import { isPrismaErrorCode } from '../utils/prisma-errors';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

export interface IUserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  create(data: CreateUserInput): Promise<UserRecord>;
}

/**
 * Prisma-backed repository encapsulating User persistence and unique-email error mapping.
 */
export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async create(data: CreateUserInput): Promise<UserRecord> {
    try {
      return await this.prisma.user.create({ data });
    } catch (error) {
      // Translate Postgres unique constraint violation under concurrent signups into 409 Conflict.
      if (isPrismaErrorCode(error, 'P2002')) {
        throw new ConflictError('An account with this email already exists');
      }
      throw error;
    }
  }
}
