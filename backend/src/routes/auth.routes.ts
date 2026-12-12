import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller';
import { prisma } from '../lib/prisma';
import { createRequireAuth } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { type IUserRepository, PrismaUserRepository } from '../repositories/user.repository';
import { AuthService } from '../services/auth.service';
import { loginSchema, registerSchema } from '../validators/auth.validator';

export function createAuthRouter(
  userRepository: IUserRepository = new PrismaUserRepository(prisma),
): Router {
  const router = Router();
  const authService = new AuthService(userRepository);
  const authController = new AuthController(authService);
  const requireAuth = createRequireAuth(userRepository);

  router.post('/register', validateBody(registerSchema), authController.register);
  router.post('/login', validateBody(loginSchema), authController.login);
  router.get('/me', requireAuth, authController.me);

  return router;
}
