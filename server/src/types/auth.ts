export type UserRole = 'admin' | 'dispatcher' | 'driver';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}