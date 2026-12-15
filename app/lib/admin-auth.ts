import crypto from 'crypto';

function adminTokenFor(password: string): string {
  const salt = 'bv-admin-v2';
  return crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
}

function visitPassword(){
  if(!process.env.TORNEO_SUPABASE_URL)return process.env.ADMIN_PASSWORD;
  const secret=process.env.TORNEO_ADMIN_PASSWORD;
  return secret && secret.length>=16 ? secret : undefined;
}

export function expectedAdminToken(): string | null {
  const pwd = visitPassword();
  if (!pwd) return null;
  return adminTokenFor(pwd);
}

export function verifyPassword(submitted: string): boolean {
  const pwd = visitPassword();
  if (!pwd || !submitted) return false;
  const a = Buffer.from(adminTokenFor(pwd));
  const b = Buffer.from(adminTokenFor(submitted));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyToken(token: string | null | undefined): boolean {
  const expected = expectedAdminToken();
  if (!expected || !token) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(token);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
