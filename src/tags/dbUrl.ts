/**
 * The database address the site's functions use. TAGS_DATABASE_URL is the site's own role (read/write on the tag tables only);
 * DATABASE_URL is the Neon integration's owner address, kept as the fallback.
 */
export const dbUrl = (env: Record<string, string | undefined> = process.env): string | undefined =>
  env.TAGS_DATABASE_URL || env.DATABASE_URL || undefined;
