import type { AuthResponse, UserDto } from '../types/api';
import { apiRequest } from './client';

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export const authApi = {
  register(payload: RegisterPayload): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: payload,
    });
  },

  login(payload: LoginPayload): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: payload,
    });
  },

  getMe(): Promise<{ user: UserDto }> {
    return apiRequest<{ user: UserDto }>('/api/auth/me');
  },
};
