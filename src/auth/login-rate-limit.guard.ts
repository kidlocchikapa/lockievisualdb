import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

type AttemptRecord = {
  count: number;
  resetAt: number;
  blockedUntil?: number;
};

/**
 * Simple in-memory login rate limiter.
 * Limits repeated login attempts per client IP + email key.
 * Note: in-memory state resets on restart and is not shared across instances.
 */
@Injectable()
export class LoginRateLimitGuard implements CanActivate {
  private readonly attempts = new Map<string, AttemptRecord>();
  private readonly windowMs = 15 * 60 * 1000; // 15 minutes
  private readonly maxAttempts = 10;
  private readonly blockMs = 15 * 60 * 1000; // 15 minutes

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    const email =
      typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '';
    const key = `${ip}:${email || 'no-email'}`;
    const now = Date.now();

    const record = this.attempts.get(key);
    if (record) {
      if (record.blockedUntil && record.blockedUntil > now) {
        throw new HttpException(
          'Too many login attempts. Please try again later.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (record.resetAt <= now) {
        this.attempts.delete(key);
      }
    }

    const current = this.attempts.get(key);
    if (current) {
      current.count += 1;
      if (current.count > this.maxAttempts) {
        current.blockedUntil = now + this.blockMs;
        this.attempts.set(key, current);
        throw new HttpException(
          'Too many login attempts. Please try again later.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      this.attempts.set(key, current);
    } else {
      this.attempts.set(key, { count: 1, resetAt: now + this.windowMs });
    }

    // Opportunistic cleanup to avoid unbounded growth.
    if (this.attempts.size > 5000) {
      for (const [k, v] of this.attempts.entries()) {
        const blocked = v.blockedUntil && v.blockedUntil > now;
        if (!blocked && v.resetAt <= now) this.attempts.delete(k);
      }
    }

    return true;
  }
}
