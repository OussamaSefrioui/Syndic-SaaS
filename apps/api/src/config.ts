function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variable d'environnement manquante : ${name}`);
  return v;
}

export const config = {
  get databaseUrl() { return required('DATABASE_URL'); },
  get databasePlatformUrl() { return required('DATABASE_PLATFORM_URL'); },
  get jwtSecret() {
    const s = required('JWT_SECRET');
    if (s.length < 32) throw new Error('JWT_SECRET doit compter au moins 32 caractères');
    return s;
  },
  get jwtTtlSeconds() { return Number(process.env.JWT_TTL_SECONDS ?? 900); },
  get baseDomain() { return process.env.BASE_DOMAIN ?? 'plateforme.ma'; },
  get port() { return Number(process.env.PORT ?? 3001); },
};
