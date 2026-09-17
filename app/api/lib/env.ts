import { config } from "dotenv";
import { resolve } from "node:path";
import { timingSafeEqual } from "node:crypto";

config({ path: resolve(process.cwd(), ".env") });

export const env = {
  isProduction: process.env.NODE_ENV === "production",
  get adminKey() {
    return readEnv("ADMIN_KEY");
  },
  get blobToken() {
    return readEnv("BLOB_READ_WRITE_TOKEN");
  },
  get myfxbookEmail() {
    return readEnv("MYFXBOOK_EMAIL");
  },
  get myfxbookPassword() {
    return readEnv("MYFXBOOK_PASSWORD");
  },
  get myfxbookSession() {
    return readEnv("MYFXBOOK_SESSION");
  },
};

function readEnv(name: string): string {
  // Bracket access so Vite/esbuild cannot inline an empty value at bundle time.
  return (process.env[name] ?? "").trim();
}

export function adminConfigured(): boolean {
  return env.adminKey.length > 0;
}

export function accountsDurable(): boolean {
  return env.blobToken.length > 0;
}

/** True when this process is the hosted beta (UUID accounts are required). */
export function uuidAuthRequired(): boolean {
  return Boolean(process.env.VERCEL) || process.env.REQUIRE_UUID_AUTH === "1";
}

export function adminKeyMatches(provided: string | null | undefined): boolean {
  const expected = env.adminKey;
  const given = (provided ?? "").trim();
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
