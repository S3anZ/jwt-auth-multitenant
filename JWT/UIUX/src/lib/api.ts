export const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:3001';

export interface ApiUser {
  id: string;
  email: string;
  avatarUrl?: string | null;
  organization?: string;
  role?: string;
  createdAt: string;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface RegisterResponse {
  message: string;
  user: ApiUser;
}

export interface RefreshResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface MeResponse {
  user: ApiUser;
  tokenClaims: {
    sub: string;
    iat?: number;
    exp?: number;
    [key: string]: unknown;
  };
}

/**
 * Decodes standard JWT payload client-side without verification (for display purposes).
 */
export function decodeJwtPayload(token: string) {
  try {
    const base64Url = token.split('.')[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (err) {
    console.error('Failed to decode JWT payload:', err);
    return null;
  }
}

/**
 * POST /auth/register
 */
export async function registerApi(email: string, password: string): Promise<RegisterResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Registration failed');
  }
  return data as RegisterResponse;
}

export interface LoginResult {
  requires2FA?: boolean;
  preAuthToken?: string;
  accessToken?: string;
  tokenType?: string;
  expiresIn?: number;
  message?: string;
}

/**
 * POST /auth/login
 */
export async function loginApi(email: string, password: string): Promise<LoginResult> {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // Receive refreshToken httpOnly cookie
    body: JSON.stringify({ email, password }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Login failed');
  }
  return data as LoginResult;
}

/**
 * POST /auth/login/2fa
 */
export async function login2faApi(preAuthToken: string, code: string): Promise<LoginResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/login/2fa`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ preAuthToken, code }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Invalid 2FA verification code');
  }
  return data as LoginResponse;
}

/**
 * GET /me (Protected Route)
 */
export async function fetchMeApi(accessToken: string): Promise<MeResponse> {
  const res = await fetch(`${API_BASE_URL}/me`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Failed to fetch user profile');
  }
  return data as MeResponse;
}

/**
 * POST /auth/refresh
 */
export async function refreshApi(): Promise<RefreshResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // Sends httpOnly refreshToken cookie automatically
    body: JSON.stringify({}),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Session refresh failed');
  }
  return data as RefreshResponse;
}

/**
 * POST /auth/logout
 */
export async function logoutApi(): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE_URL}/auth/logout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // Clears httpOnly refreshToken cookie
    body: JSON.stringify({}),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Logout failed');
  }
  return data as { message: string };
}

/**
 * GET /telemetry/system
 */
export async function fetchTelemetryApi() {
  const res = await fetch(`${API_BASE_URL}/telemetry/system`);
  if (!res.ok) throw new Error('Failed to fetch system telemetry');
  return await res.json();
}

/**
 * GET /telemetry/activity
 */
export async function fetchActivityLogsApi() {
  const res = await fetch(`${API_BASE_URL}/telemetry/activity`);
  if (!res.ok) throw new Error('Failed to fetch activity logs');
  return await res.json();
}

/**
 * GET /telemetry/env-vars
 */
export async function fetchEnvVarsApi() {
  const res = await fetch(`${API_BASE_URL}/telemetry/env-vars`);
  if (!res.ok) throw new Error('Failed to fetch environment variables');
  return await res.json();
}

/**
 * POST /telemetry/env-vars
 */
export async function addEnvVarApi(name: string, value: string, isSecret: boolean) {
  const res = await fetch(`${API_BASE_URL}/telemetry/env-vars`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, value, isSecret }),
  });
  if (!res.ok) throw new Error('Failed to save environment variable');
  return await res.json();
}

/**
 * GET /auth/sessions (Protected)
 */
export async function fetchSessionsApi(accessToken: string) {
  const res = await fetch(`${API_BASE_URL}/auth/sessions`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch active sessions');
  return await res.json();
}

/**
 * POST /auth/sessions/:id/revoke (Protected)
 */
export async function revokeSessionApi(accessToken: string, sessionId: string) {
  const res = await fetch(`${API_BASE_URL}/auth/sessions/${sessionId}/revoke`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error('Failed to revoke session');
  return await res.json();
}

/**
 * DELETE /me (Protected)
 * Permanently deletes the user account from PostgreSQL.
 */
export async function deleteAccountApi(accessToken: string) {
  const res = await fetch(`${API_BASE_URL}/me`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to delete account');
  return data;
}

/**
 * PATCH /me/profile (Protected)
 * Updates user organization and role in PostgreSQL.
 */
export async function updateProfileApi(accessToken: string, organization: string, role: string) {
  const res = await fetch(`${API_BASE_URL}/me/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ organization, role }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update profile');
  return data;
}

/**
 * PATCH /me/avatar (Protected)
 * Updates the user profile avatar photo in PostgreSQL.
 */
export async function updateAvatarApi(accessToken: string, avatarUrl: string) {
  const res = await fetch(`${API_BASE_URL}/me/avatar`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ avatarUrl }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update avatar');
  return data;
}

/**
 * GET /auth/2fa/status (Protected)
 */
export async function get2faStatusApi(accessToken: string) {
  const res = await fetch(`${API_BASE_URL}/auth/2fa/status`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to get 2FA status');
  return data;
}

/**
 * POST /auth/2fa/setup (Protected)
 */
export async function setup2faApi(accessToken: string) {
  const res = await fetch(`${API_BASE_URL}/auth/2fa/setup`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to setup 2FA');
  return data as { secret: string; qrCodeUrl: string; backupCodes: string[] };
}

/**
 * POST /auth/2fa/enable (Protected)
 */
export async function enable2faApi(accessToken: string, code: string) {
  const res = await fetch(`${API_BASE_URL}/auth/2fa/enable`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ code }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Invalid 2FA code');
  return data;
}

/**
 * POST /auth/2fa/disable (Protected)
 */
export async function disable2faApi(accessToken: string) {
  const res = await fetch(`${API_BASE_URL}/auth/2fa/disable`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to disable 2FA');
  return data;
}

/**
 * POST /auth/2fa/verify (Protected)
 */
export async function verify2faApi(accessToken: string, code: string) {
  const res = await fetch(`${API_BASE_URL}/auth/2fa/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ code }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || '2FA Verification failed');
  return data;
}

/**
 * GET /auth/passkeys (Protected)
 */
export async function fetchPasskeysApi(accessToken: string) {
  const res = await fetch(`${API_BASE_URL}/auth/passkeys`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch passkeys');
  return data as { passkeys: Array<{ id: string; credentialId: string; deviceName: string; createdAt: string }> };
}

/**
 * POST /auth/passkeys/register-options (Protected)
 */
export async function registerPasskeyOptionsApi(accessToken: string) {
  const res = await fetch(`${API_BASE_URL}/auth/passkeys/register-options`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to generate passkey registration options');
  return data;
}

/**
 * POST /auth/passkeys/register-verify (Protected)
 */
export async function registerPasskeyVerifyApi(accessToken: string, attestationResponse: any) {
  const res = await fetch(`${API_BASE_URL}/auth/passkeys/register-verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(attestationResponse),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Passkey registration verification failed');
  return data;
}

/**
 * POST /auth/passkeys/authenticate-options (Public)
 */
export async function authenticatePasskeyOptionsApi() {
  const res = await fetch(`${API_BASE_URL}/auth/passkeys/authenticate-options`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to generate passkey auth options');
  return data;
}

/**
 * POST /auth/passkeys/authenticate-verify (Public)
 */
export async function authenticatePasskeyVerifyApi(assertionResponse: any): Promise<LoginResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/passkeys/authenticate-verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(assertionResponse),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Passkey authentication failed');
  return data as LoginResponse;
}

/**
 * DELETE /auth/passkeys/:id (Protected)
 */
export async function deletePasskeyApi(accessToken: string, passkeyId: string) {
  const res = await fetch(`${API_BASE_URL}/auth/passkeys/${passkeyId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to delete passkey');
  return data;
}

/**
 * GET /auth/oauth/connected (Protected)
 */
export async function fetchConnectedOAuthApi(accessToken: string) {
  const res = await fetch(`${API_BASE_URL}/auth/oauth/connected`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch connected accounts');
  return data as { accounts: Array<{ id: string; provider: string; providerAccountId: string; email: string; avatarUrl: string; createdAt: string }> };
}

/**
 * POST /auth/oauth/link (Protected)
 */
export async function linkOAuthApi(accessToken: string, provider: 'google' | 'github', email?: string) {
  const res = await fetch(`${API_BASE_URL}/auth/oauth/link`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ provider, email }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to link social account');
  return data;
}

/**
 * DELETE /auth/oauth/connected/:id (Protected)
 */
export async function unlinkOAuthApi(accessToken: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/auth/oauth/connected/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to unlink social account');
  return data;
}

/**
 * POST /auth/oauth/callback (Public)
 */
export async function callbackOAuthApi(provider: 'google' | 'github', email?: string): Promise<LoginResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/oauth/callback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ provider, email }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'OAuth social login failed');
  return data as LoginResponse;
}

/**
 * GET /organizations (Public/Protected)
 * Fetches all available organization workspaces with live member counts.
 */
export async function fetchOrganizationsApi() {
  const res = await fetch(`${API_BASE_URL}/organizations`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch organizations');
  return data as { organizations: Array<{ id?: string; name: string; slug: string; description: string; membersCount: number }> };
}

/**
 * GET /telemetry/database
 * Fetches database schema telemetry with tenant isolation or SuperAdmin master scope.
 */
export async function fetchDatabaseTelemetryApi(accessToken?: string, targetOrg?: string) {
  const url = new URL(`${API_BASE_URL}/telemetry/database`);
  if (targetOrg) url.searchParams.append('targetOrg', targetOrg);

  const headers: Record<string, string> = {};
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

  const res = await fetch(url.toString(), { headers });
  if (!res.ok) throw new Error('Failed to fetch database ERD schema telemetry');
  return await res.json();
}

/**
 * GET /telemetry/database/rows/:tableName
 * Fetches row data for a table with tenant isolation or SuperAdmin master scope.
 */
export async function fetchTableRowsApi(tableName: string, accessToken?: string, targetOrg?: string) {
  const url = new URL(`${API_BASE_URL}/telemetry/database/rows/${tableName}`);
  if (targetOrg) url.searchParams.append('targetOrg', targetOrg);

  const headers: Record<string, string> = {};
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

  const res = await fetch(url.toString(), { headers });
  if (!res.ok) throw new Error(`Failed to fetch rows for table ${tableName}`);
  return await res.json();
}

/**
 * GET /telemetry/rate-limits
 * Fetches rate limiting statistics and active brute-force lockouts.
 */
export async function fetchRateLimitTelemetryApi() {
  const res = await fetch(`${API_BASE_URL}/telemetry/rate-limits`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch rate-limit telemetry');
  return data;
}

/**
 * POST /telemetry/rate-limits/unlock
 * Manually unlocks an IP address from active lockouts.
 */
export async function unlockIpApi(ip: string) {
  const res = await fetch(`${API_BASE_URL}/telemetry/rate-limits/unlock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ip }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to unlock IP');
  return data;
}

/**
 * POST /telemetry/rate-limits/simulate-attack
 * Helper endpoint to simulate brute-force attacks and test defense alerts.
 */
export async function simulateAttackApi(ip?: string, email?: string) {
  const res = await fetch(`${API_BASE_URL}/telemetry/rate-limits/simulate-attack`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ip, email }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to simulate attack');
  return data;
}

/**
 * GET /me/organization-members (Protected)
 * Fetches all members in the user's Organization.
 */
export async function fetchOrgMembersApi(accessToken: string) {
  const res = await fetch(`${API_BASE_URL}/me/organization-members`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch organization members');
  return data as {
    organization: string;
    totalMembers: number;
    members: Array<{
      id: string;
      email: string;
      avatarUrl?: string;
      organization?: string;
      role?: string;
      createdAt: string;
    }>;
  };
}

/**
 * GET /telemetry/config
 * Fetches live system configuration settings.
 */
export async function fetchSystemConfigApi() {
  const res = await fetch(`${API_BASE_URL}/telemetry/config`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch system config');
  return data as { config: Record<string, any> };
}

/**
 * PATCH /telemetry/config
 * Updates live system configuration settings in real time.
 */
export async function updateSystemConfigApi(updates: Record<string, any>) {
  const res = await fetch(`${API_BASE_URL}/telemetry/config`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update system config');
  return data as { message: string; config: Record<string, any> };
}

/**
 * POST /organizations/leave (Protected)
 * User leaves current organization. Clears memberships, tokens, passkeys, and oauth accounts.
 * PRESERVES AUDIT LOGS INTACT for security audit compliance.
 */
export async function leaveOrganizationApi(accessToken: string, userId?: string) {
  const res = await fetch(`${API_BASE_URL}/organizations/leave`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ userId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to leave organization');
  return data as { message: string; user: any };
}

/**
 * POST /organizations/join
 */
export async function joinOrganizationApi(name: string, role: string, userId?: string, accessToken?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

  const res = await fetch(`${API_BASE_URL}/organizations/join`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ name, role, userId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to join organization');
  return data;
}

/**
 * POST /organizations/create
 */
export async function createOrganizationApi(name: string, description?: string, userId?: string, accessToken?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

  const res = await fetch(`${API_BASE_URL}/organizations/create`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ name, description, userId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to create organization');
  return data;
}

/**
 * GET /superadmin/users (Protected - SuperAdmin Only)
 */
export async function fetchSuperAdminUsersApi(accessToken: string) {
  const res = await fetch(`${API_BASE_URL}/superadmin/users`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch master user directory');
  return data as { totalUsers: number; users: any[] };
}

/**
 * PATCH /superadmin/users/:userId/role (Protected - SuperAdmin Only)
 */
export async function updateSuperAdminUserRoleApi(accessToken: string, userId: string, role: string, organization?: string) {
  const res = await fetch(`${API_BASE_URL}/superadmin/users/${userId}/role`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ role, organization }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update user role');
  return data;
}

/**
 * DELETE /superadmin/users/:userId (Protected - SuperAdmin Only)
 */
export async function deleteSuperAdminUserApi(accessToken: string, userId: string) {
  const res = await fetch(`${API_BASE_URL}/superadmin/users/${userId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to delete user account');
  return data;
}

/**
 * GET /superadmin/stats (Protected - SuperAdmin Only)
 */
export async function fetchSuperAdminStatsApi(accessToken: string) {
  const res = await fetch(`${API_BASE_URL}/superadmin/stats`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch platform metrics');
  return data;
}

/**
 * PATCH /me/organization-members/:memberId/role (Protected)
 */
export async function updateMemberRoleApi(accessToken: string, memberId: string, role: string) {
  const res = await fetch(`${API_BASE_URL}/me/organization-members/${memberId}/role`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ role }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update member role');
  return data;
}

/**
 * GET /me/oauth-accounts (Protected)
 */
export async function fetchOAuthAccountsApi(accessToken: string) {
  const res = await fetch(`${API_BASE_URL}/me/oauth-accounts`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch connected accounts');
  return data as { accounts: any[] };
}

