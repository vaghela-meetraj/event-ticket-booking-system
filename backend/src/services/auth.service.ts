import { ConflictError, UnauthorizedError } from '../errors/app-error';
import type { IUserRepository, UserRecord } from '../repositories/user.repository';
import { signAccessToken, type UserRole } from '../utils/jwt';
import { hashPassword, verifyPassword } from '../utils/password';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Pure authentication and identity business rules decoupled from HTTP transport.
 */
export class AuthService {
  constructor(private readonly userRepository: IUserRepository) {}

  /**
   * Registers a standard USER account (never honoring client-supplied admin roles).
   */
  async register(input: RegisterInput): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    const name = input.name.trim();

    const existing = await this.userRepository.findByEmail(email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password);
    const created = await this.userRepository.create({
      name,
      email,
      passwordHash,
      role: 'USER',
    });

    const token = signAccessToken({
      userId: created.id,
      email: created.email,
      role: created.role,
    });

    return {
      user: toPublicUser(created),
      token,
    };
  }

  /**
   * Authenticates an existing user with uniform failure messaging to prevent email enumeration.
   */
  async login(input: LoginInput): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    const user = await this.userRepository.findByEmail(email);

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const isMatch = await verifyPassword(input.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const token = signAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    return {
      user: toPublicUser(user),
      token,
    };
  }

  /**
   * Fetches the authenticated user's profile, rejecting tokens whose user no longer exists.
   */
  async getCurrentUser(userId: string): Promise<PublicUser> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new UnauthorizedError('User account no longer exists');
    }

    return toPublicUser(user);
  }
}
