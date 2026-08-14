import { JwtClaims, User, CommitItem, EnvVarItem, SecurityLog, ActiveSession } from '../types';

export function generateJwtToken(user: User, expirySeconds: number = 900): { rawToken: string; claims: JwtClaims } {
  const now = Math.floor(Date.now() / 1000);
  const claims: JwtClaims = {
    sub: user.id || 'usr_dev',
    email: user.email || 'user@deploycore.io',
    name: user.name || (user.email ? user.email.split('@')[0] : 'Developer'),
    iss: 'https://auth.deploycore.io',
    aud: 'https://api.deploycore.io/v1',
    iat: now,
    exp: now + expirySeconds,
    nbf: now,
    jti: 'jti_' + Math.random().toString(36).substring(2, 10),
    role: user.role || 'Viewer',
    scope: 'read:deployments write:env admin:sessions',
  };

  const header = { alg: 'HS256', typ: 'JWT' };
  
  const encodedHeader = btoa(JSON.stringify(header));
  const encodedPayload = btoa(JSON.stringify(claims));
  const signature = 'sIGN_' + Math.random().toString(36).substring(2, 18) + Math.random().toString(36).substring(2, 18);
  
  const rawToken = `${encodedHeader}.${encodedPayload}.${signature}`;
  
  return { rawToken, claims };
}

export const INITIAL_USER: User = {
  id: '',
  email: '',
  name: '',
  avatarUrl: '',
  organization: 'None',
  role: 'Viewer',
  createdAt: new Date().toISOString(),
  lastLoginAt: 'Just now',
};

export const INITIAL_COMMITS: CommitItem[] = [
  {
    hash: 'a1b2c3d',
    message: 'Fix layout shift in header and navigation',
    status: 'READY',
    time: '2m ago',
    branch: 'main',
    author: 'Alex Mercer',
  },
  {
    hash: '8f9e0d1',
    message: 'Update dependencies and security patches',
    status: 'CANCELED',
    time: '3h ago',
    branch: 'feat/auth-v2',
    author: 'Sarah Chen',
  },
  {
    hash: '5c4b3a2',
    message: 'Initial commit — project setup and configuration',
    status: 'READY',
    time: '2d ago',
    branch: 'main',
    author: 'Alex Mercer',
  },
  {
    hash: 'e4f5g6h',
    message: 'Implement JWT refresh token background worker',
    status: 'BUILDING',
    time: '15m ago',
    branch: 'feat/jwt-auto-refresh',
    author: 'Dev Bot',
  },
  {
    hash: '17j8k9l',
    message: 'Revert header changes due to CI pipeline failure',
    status: 'FAILED',
    time: '1h ago',
    branch: 'fix/header-ci',
    author: 'Sarah Chen',
  },
];

export const INITIAL_ENV_VARS: EnvVarItem[] = [
  {
    id: 'env_1',
    name: 'DATABASE_URL',
    value: 'postgresql://postgres:p4ssw0rd@db.deploycore.internal:5432/production',
    masked: true,
    isSecret: true,
    targetEnv: 'Production',
  },
  {
    id: 'env_2',
    name: 'API_KEY',
    value: 'dc_live_sk_98f481a0248e9182319f00a283',
    masked: true,
    isSecret: true,
    targetEnv: 'Production',
  },
  {
    id: 'env_3',
    name: 'NEXT_PUBLIC_ANALYTICS_ID',
    value: 'ga_measurement_id_9928341',
    masked: true,
    isSecret: false,
    targetEnv: 'All',
  },
  {
    id: 'env_4',
    name: 'JWT_SECRET_KEY',
    value: 'super_secret_jwt_signing_key_2026_x89',
    masked: true,
    isSecret: true,
    targetEnv: 'Production',
  },
];

export const INITIAL_SECURITY_LOGS: SecurityLog[] = [
  {
    id: 'log_1',
    event: 'User Token Refresh',
    ip: '192.168.1.104',
    location: 'San Francisco, CA (US)',
    timestamp: '2 min ago',
    status: 'success',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
  },
  {
    id: 'log_2',
    event: 'Interactive Login (Password + 2FA)',
    ip: '192.168.1.104',
    location: 'San Francisco, CA (US)',
    timestamp: '1 hour ago',
    status: 'success',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
  },
  {
    id: 'log_3',
    event: 'Failed Password Verification',
    ip: '45.142.120.12',
    location: 'Frankfurt, DE',
    timestamp: '12 hours ago',
    status: 'danger',
    userAgent: 'Python-urllib/3.10',
  },
  {
    id: 'log_4',
    event: 'API Key Created (env_2)',
    ip: '192.168.1.104',
    location: 'San Francisco, CA (US)',
    timestamp: '1 day ago',
    status: 'warning',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
  },
];

export const INITIAL_SESSIONS: ActiveSession[] = [
  {
    id: 'sess_cur',
    device: 'MacBook Pro 16"',
    browser: 'Chrome 128.0 (macOS)',
    location: 'San Francisco, US',
    ip: '192.168.1.104',
    lastActive: 'Active now',
    current: true,
  },
  {
    id: 'sess_mob',
    device: 'iPhone 15 Pro',
    browser: 'Safari Mobile 17.4',
    location: 'San Francisco, US',
    ip: '172.56.21.90',
    lastActive: '2 hours ago',
    current: false,
  },
  {
    id: 'sess_cli',
    device: 'DeployCore CLI v2.4',
    browser: 'Node.js Runtime v22.14',
    location: 'AWS us-west-2',
    ip: '54.212.18.99',
    lastActive: '1 day ago',
    current: false,
  },
];
