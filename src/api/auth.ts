// /api/auth - login, refresh (cookie), logout, current user
import { api, setAccessToken } from '../lib/api';
import type { AuthUser } from '../types';

interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

export const login = (identifier: string, password: string) =>
  api.post<LoginResponse>('/auth/login', { identifier, password }).then((r) => r.data);

export const logout = () => api.post('/auth/logout');

// The emailed link: sets the password for a new or reset account
export const setPassword = (token: string, password: string) =>
  api.post<{ message: string }>('/auth/set-password', { token, password }).then((r) => r.data);

export const me = () => api.get<AuthUser & { lastLoginAt: string | null }>('/auth/me').then((r) => r.data);

// The employee record with this account's email, so the account can act as that employee (linkable: active, not an intern, no login yet)
export interface EmployeeMatch { id: number; employeeCode: string; firstName: string; lastName: string; jobTitle: string | null; linkable: boolean }
export const employeeMatch = () => api.get<{ linked: boolean; match: EmployeeMatch | null }>('/auth/employee-match').then((r) => r.data);

// Links this account to that employee record. The token is renewed so the link applies at once.
export const linkOwnEmployee = (employeeId: number) =>
  api.post<LoginResponse>('/auth/link-employee', { employeeId }).then((r) => {
    setAccessToken(r.data.accessToken);
    return r.data;
  });

// Changing the password signs out other devices; this device gets a new token so it stays signed in
export const changeOwnPassword = (currentPassword: string, newPassword: string) =>
  api.patch<{ message: string; accessToken: string }>('/users/me/password', { currentPassword, newPassword }).then((r) => {
    setAccessToken(r.data.accessToken);
    return r.data;
  });
