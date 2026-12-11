import type { Request, Response } from 'express';
import { UnauthorizedError } from '../errors/app-error';
import type { AuthService, LoginInput, RegisterInput } from '../services/auth.service';

/**
 * HTTP controller mapping auth requests to AuthService calls and status codes.
 */
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response): Promise<void> => {
    const result = await this.authService.register(req.body as RegisterInput);
    res.status(201).json(result);
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const result = await this.authService.login(req.body as LoginInput);
    res.status(200).json(result);
  };

  me = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }
    const user = await this.authService.getCurrentUser(req.user.userId);
    res.status(200).json({ user });
  };
}
