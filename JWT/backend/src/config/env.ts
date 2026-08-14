import dotenv from 'dotenv';

dotenv.config();

export const env = {
  PORT: parseInt(process.env.PORT || '3001', 10),
  HOST: process.env.HOST || '0.0.0.0',
  DATABASE_URL: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/jwtauth',
  COOKIE_SECRET: process.env.COOKIE_SECRET || 'super-secret-key-change-in-production',
  
  JWT_ISSUER: process.env.JWT_ISSUER || 'DeployCore Auth Engine',
  JWT_AUDIENCE: process.env.JWT_AUDIENCE || 'DeployCore Cluster',
  
  ACCESS_TOKEN_EXPIRY_MINUTES: parseInt(process.env.ACCESS_TOKEN_EXPIRY_MINUTES || '15', 10),
  REFRESH_TOKEN_EXPIRY_DAYS: parseInt(process.env.REFRESH_TOKEN_EXPIRY_DAYS || '7', 10),
  
  RATE_LIMIT_MAX_ATTEMPTS: parseInt(process.env.RATE_LIMIT_MAX_ATTEMPTS || '5', 10),
  RATE_LIMIT_LOCKOUT_MINUTES: parseInt(process.env.RATE_LIMIT_LOCKOUT_MINUTES || '15', 10),
  
  DEFAULT_ORGANIZATION: process.env.DEFAULT_ORGANIZATION || 'None',
  DEFAULT_ROLE: process.env.DEFAULT_ROLE || 'Viewer',

  SUPERADMIN_EMAIL: process.env.SUPERADMIN_EMAIL || 'supadm@gmail.com',
  SUPERADMIN_PASSWORD: process.env.SUPERADMIN_PASSWORD || 'supadm@gmail.com',
};

export function updateSystemConfig(updates: Partial<typeof env>) {
  if (updates.JWT_ISSUER !== undefined) env.JWT_ISSUER = updates.JWT_ISSUER;
  if (updates.JWT_AUDIENCE !== undefined) env.JWT_AUDIENCE = updates.JWT_AUDIENCE;
  if (updates.ACCESS_TOKEN_EXPIRY_MINUTES !== undefined) env.ACCESS_TOKEN_EXPIRY_MINUTES = Number(updates.ACCESS_TOKEN_EXPIRY_MINUTES);
  if (updates.REFRESH_TOKEN_EXPIRY_DAYS !== undefined) env.REFRESH_TOKEN_EXPIRY_DAYS = Number(updates.REFRESH_TOKEN_EXPIRY_DAYS);
  if (updates.RATE_LIMIT_MAX_ATTEMPTS !== undefined) env.RATE_LIMIT_MAX_ATTEMPTS = Number(updates.RATE_LIMIT_MAX_ATTEMPTS);
  if (updates.RATE_LIMIT_LOCKOUT_MINUTES !== undefined) env.RATE_LIMIT_LOCKOUT_MINUTES = Number(updates.RATE_LIMIT_LOCKOUT_MINUTES);
  if (updates.DEFAULT_ORGANIZATION !== undefined) env.DEFAULT_ORGANIZATION = updates.DEFAULT_ORGANIZATION;
  if (updates.DEFAULT_ROLE !== undefined) env.DEFAULT_ROLE = updates.DEFAULT_ROLE;
  return env;
}
