import { db } from '../db/index.js';
import { auditLogs } from '../db/schema.js';
import { recordActivity } from '../utils/telemetry.js';
import { env } from '../config/env.js';

export interface LockoutRecord {
  ip: string;
  email?: string;
  failedCount: number;
  lockedUntil: Date;
  lastAttemptAt: Date;
  reason: string;
}

export interface AttackStats {
  totalBlockedAttempts: number;
  activeLockoutsCount: number;
  maxAttemptsAllowed: number;
  lockoutWindowMinutes: number;
}

class RateLimiterService {
  private failedAttempts: Map<string, { count: number; firstAttempt: Date; lastAttempt: Date }> = new Map();
  private activeLockouts: Map<string, LockoutRecord> = new Map();
  private totalBlockedCounter = 0;
  
  private MAX_FAILED_ATTEMPTS = env.RATE_LIMIT_MAX_ATTEMPTS;
  private WINDOW_MINUTES = env.RATE_LIMIT_LOCKOUT_MINUTES;
  private LOCKOUT_MINUTES = env.RATE_LIMIT_LOCKOUT_MINUTES;

  /**
   * Checks if an IP or Email is currently locked out due to brute-force attempts.
   */
  public isLockedOut(ip: string, email?: string): { locked: boolean; remainingSeconds?: number; record?: LockoutRecord } {
    const now = new Date();
    
    // Check IP Lockout
    const ipLockout = this.activeLockouts.get(`ip:${ip}`);
    if (ipLockout) {
      if (now < ipLockout.lockedUntil) {
        const remainingSeconds = Math.ceil((ipLockout.lockedUntil.getTime() - now.getTime()) / 1000);
        return { locked: true, remainingSeconds, record: ipLockout };
      } else {
        // Expired lockout
        this.activeLockouts.delete(`ip:${ip}`);
      }
    }

    // Check Email Lockout
    if (email) {
      const emailLockout = this.activeLockouts.get(`email:${email.toLowerCase()}`);
      if (emailLockout) {
        if (now < emailLockout.lockedUntil) {
          const remainingSeconds = Math.ceil((emailLockout.lockedUntil.getTime() - now.getTime()) / 1000);
          return { locked: true, remainingSeconds, record: emailLockout };
        } else {
          this.activeLockouts.delete(`email:${email.toLowerCase()}`);
        }
      }
    }

    return { locked: false };
  }

  /**
   * Records a failed login/auth attempt for IP + Email.
   * If attempts >= threshold, triggers an active lockout and records an audit log.
   */
  public async recordFailedAttempt(ip: string, email?: string, userAgent?: string): Promise<{ locked: boolean; attemptsLeft: number }> {
    const now = new Date();
    const key = email ? `target:${ip}:${email.toLowerCase()}` : `target:${ip}`;
    
    let attemptRecord = this.failedAttempts.get(key);

    if (!attemptRecord || (now.getTime() - attemptRecord.firstAttempt.getTime()) > this.WINDOW_MINUTES * 60 * 1000) {
      attemptRecord = { count: 1, firstAttempt: now, lastAttempt: now };
    } else {
      attemptRecord.count += 1;
      attemptRecord.lastAttempt = now;
    }

    this.failedAttempts.set(key, attemptRecord);

    if (attemptRecord.count >= this.MAX_FAILED_ATTEMPTS) {
      // Trigger Lockout
      const lockedUntil = new Date(now.getTime() + this.LOCKOUT_MINUTES * 60 * 1000);
      const lockoutRec: LockoutRecord = {
        ip,
        email,
        failedCount: attemptRecord.count,
        lockedUntil,
        lastAttemptAt: now,
        reason: `Exceeded ${this.MAX_FAILED_ATTEMPTS} failed auth attempts in ${this.WINDOW_MINUTES}m window`,
      };

      this.activeLockouts.set(`ip:${ip}`, lockoutRec);
      if (email) {
        this.activeLockouts.set(`email:${email.toLowerCase()}`, lockoutRec);
      }

      this.totalBlockedCounter += 1;

      // Log high-severity audit security event in PostgreSQL
      try {
        await db.insert(auditLogs).values({
          event: 'BRUTE_FORCE_LOCKOUT',
          email: email || 'Unknown Target',
          ipAddress: ip,
          status: 'danger',
        });

        // Trigger telemetry activity log
        await recordActivity(
          `🛡️ BRUTE FORCE LOCKOUT: IP ${ip} blocked for 15m after ${this.MAX_FAILED_ATTEMPTS} failed attempts`,
          email || 'system@deploycore.io',
          ip,
          'danger'
        );
      } catch (err) {
        console.error('Failed to log brute force audit record:', err);
      }

      return { locked: true, attemptsLeft: 0 };
    }

    return { locked: false, attemptsLeft: this.MAX_FAILED_ATTEMPTS - attemptRecord.count };
  }

  /**
   * Resets failed attempt counter upon successful login.
   */
  public recordSuccess(ip: string, email?: string): void {
    if (email) {
      this.failedAttempts.delete(`target:${ip}:${email.toLowerCase()}`);
      this.activeLockouts.delete(`email:${email.toLowerCase()}`);
    }
    this.failedAttempts.delete(`target:${ip}`);
    this.activeLockouts.delete(`ip:${ip}`);
  }

  /**
   * Manually unlocks an IP address from active lockouts.
   */
  public async unlockIp(ip: string): Promise<boolean> {
    let unlocked = false;
    if (this.activeLockouts.has(`ip:${ip}`)) {
      const rec = this.activeLockouts.get(`ip:${ip}`);
      if (rec?.email) {
        this.activeLockouts.delete(`email:${rec.email.toLowerCase()}`);
      }
      this.activeLockouts.delete(`ip:${ip}`);
      unlocked = true;
    }

    // Also clear attempts map
    for (const key of this.failedAttempts.keys()) {
      if (key.includes(ip)) {
        this.failedAttempts.delete(key);
      }
    }

    if (unlocked) {
      await recordActivity(`🛡️ IP ${ip} manually unlocked by admin`, 'admin@deploycore.io', ip, 'success');
    }

    return unlocked;
  }

  /**
   * Returns active telemetry statistics & lockout records for control panel.
   */
  public getTelemetryStats(): {
    stats: AttackStats;
    activeLockouts: LockoutRecord[];
  } {
    const lockouts: LockoutRecord[] = [];
    const seen = new Set<string>();

    for (const rec of this.activeLockouts.values()) {
      if (!seen.has(rec.ip)) {
        seen.add(rec.ip);
        lockouts.push(rec);
      }
    }

    return {
      stats: {
        totalBlockedAttempts: this.totalBlockedCounter,
        activeLockoutsCount: lockouts.length,
        maxAttemptsAllowed: this.MAX_FAILED_ATTEMPTS,
        lockoutWindowMinutes: this.WINDOW_MINUTES,
      },
      activeLockouts: lockouts,
    };
  }
}

export const rateLimiter = new RateLimiterService();
