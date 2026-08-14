export type AuthMode = 'login' | 'register' | 'select-org' | 'authenticated';

export type MainTab = 'overview' | 'superadmin' | 'superadmin-users' | 'superadmin-erd' | 'integrations' | 'activity' | 'database' | 'security' | 'members' | 'settings' | 'styleguide';

export type SubTab = 'overview' | 'sessions' | '2fa' | 'passkeys' | 'accounts' | 'logs';

export type UserRole = 'SuperAdmin' | 'Owner' | 'Admin' | 'Developer' | 'Viewer';

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
  organization: string;
  role: UserRole;
  createdAt: string;
  lastLoginAt: string;
}

export interface JwtClaims {
  sub: string;
  email: string;
  name: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  nbf: number;
  jti: string;
  role: string;
  scope: string;
}

export interface CommitItem {
  hash: string;
  message: string;
  status: 'READY' | 'BUILDING' | 'CANCELED' | 'FAILED' | 'DRAFT';
  time: string;
  branch: string;
  author: string;
}

export interface EnvVarItem {
  id: string;
  name: string;
  value: string;
  masked: boolean;
  isSecret: boolean;
  targetEnv: 'Production' | 'Preview' | 'Development' | 'All';
}

export interface SecurityLog {
  id: string;
  event: string;
  ip: string;
  location: string;
  timestamp: string;
  status: 'success' | 'warning' | 'danger';
  userAgent: string;
}

export interface ActiveSession {
  id: string;
  device: string;
  browser: string;
  location: string;
  ip: string;
  lastActive: string;
  current: boolean;
}

export interface NotificationToast {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  timestamp: string;
}
