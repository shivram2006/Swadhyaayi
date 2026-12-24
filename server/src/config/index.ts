import dotenv from 'dotenv';
import path from 'path';

// Load .env from both workspace root and server directories
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'server/.env') });
dotenv.config();

const env = process.env.NODE_ENV || 'development';
const accessSecret = process.env.JWT_ACCESS_SECRET;
const refreshSecret = process.env.JWT_REFRESH_SECRET;
const rawSameSite = (process.env.COOKIE_SAMESITE || 'lax').toLowerCase();
const cookieSameSite: 'lax' | 'strict' | 'none' =
  rawSameSite === 'none' ? 'none' : rawSameSite === 'strict' ? 'strict' : 'lax';

if (env === 'production' && (!accessSecret || !refreshSecret)) {
  throw new Error(
    '[SWADHYAYI] FATAL: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set in production.'
  );
}

export const config = {
  env,
  host: process.env.HOST || (env === 'production' ? '0.0.0.0' : '127.0.0.1'),
  port: parseInt(process.env.PORT || '5000', 10),
  trustProxyHops: Math.max(0, parseInt(process.env.TRUST_PROXY_HOPS || '1', 10)),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/swadhyayi',
  cookieSameSite,
  jwt: {
    accessSecret: accessSecret || 'swadhyayi_super_secret_access_key_2026_dev_mode_only',
    refreshSecret: refreshSecret || 'swadhyayi_super_secret_refresh_key_2026_dev_mode_only',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  saltRounds: 12,
};
