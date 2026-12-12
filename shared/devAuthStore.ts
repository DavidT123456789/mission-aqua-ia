import crypto from "node:crypto";
import { timingSafeStringEqual } from "./apiHelpers";

export type DevAuthMode = "env" | "claimed" | "unconfigured";

export interface DevAuthStatus {
  configured: boolean;
  mode: DevAuthMode;
}

export type ClaimPasswordResult =
  | { ok: true; mode: "claimed" }
  | { ok: false; status: 400 | 409; error: string };

export type VerifyPasswordResult =
  | { ok: true; mode: "env" | "claimed" }
  | { ok: false; status: 401 | 503; error: string; needsSetup?: boolean };

interface ScryptRecord {
  salt: Buffer;
  hash: Buffer;
}

const MIN_PASSWORD_LENGTH = 4;
const MAX_PASSWORD_LENGTH = 128;
const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_SALT_BYTES = 16;

export function resolveConfiguredEnvPassword(rawEnv: string | undefined): string {
  const trimmed = rawEnv?.trim() ?? "";
  return trimmed && trimmed !== "MY_DEV_PASSWORD" ? trimmed : "";
}

function deriveScryptKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      SCRYPT_KEY_LENGTH,
      { N: 16384, r: 8, p: 1 },
      (err, derivedKey) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(derivedKey);
      }
    );
  });
}

export function createDevAuthStore() {
  let claimedRecord: ScryptRecord | null = null;
  let claimInFlight = false;

  function getStatus(rawEnv: string | undefined): DevAuthStatus {
    if (resolveConfiguredEnvPassword(rawEnv)) {
      return { configured: true, mode: "env" };
    }
    if (claimedRecord) {
      return { configured: true, mode: "claimed" };
    }
    return { configured: false, mode: "unconfigured" };
  }

  async function claimInitialPassword(
    password: unknown,
    rawEnv: string | undefined
  ): Promise<ClaimPasswordResult> {
    if (resolveConfiguredEnvPassword(rawEnv)) {
      return {
        ok: false,
        status: 409,
        error: "Le mot de passe enseignant est déjà défini via le serveur.",
      };
    }

    if (claimedRecord || claimInFlight) {
      return {
        ok: false,
        status: 409,
        error: "Le mot de passe enseignant a déjà été configuré.",
      };
    }

    if (typeof password !== "string") {
      return {
        ok: false,
        status: 400,
        error: "Veuillez saisir un mot de passe valide.",
      };
    }

    const trimmed = password.trim();
    if (trimmed.length < MIN_PASSWORD_LENGTH || trimmed.length > MAX_PASSWORD_LENGTH) {
      return {
        ok: false,
        status: 400,
        error: `Le mot de passe doit contenir entre ${MIN_PASSWORD_LENGTH} et ${MAX_PASSWORD_LENGTH} caractères.`,
      };
    }

    claimInFlight = true;
    try {
      const salt = crypto.randomBytes(SCRYPT_SALT_BYTES);
      const hash = await deriveScryptKey(trimmed, salt);
      // Re-check env/claim after async scrypt derivation
      if (resolveConfiguredEnvPassword(rawEnv) || claimedRecord) {
        return {
          ok: false,
          status: 409,
          error: "Le mot de passe enseignant a déjà été configuré.",
        };
      }
      claimedRecord = { salt, hash };
      return { ok: true, mode: "claimed" };
    } finally {
      claimInFlight = false;
    }
  }

  async function verifyPassword(
    password: unknown,
    rawEnv: string | undefined
  ): Promise<VerifyPasswordResult> {
    const envPassword = resolveConfiguredEnvPassword(rawEnv);

    if (envPassword) {
      const isValid =
        typeof password === "string" &&
        (await timingSafeStringEqual(password.trim(), envPassword));
      if (!isValid) {
        return { ok: false, status: 401, error: "Mot de passe incorrect." };
      }
      return { ok: true, mode: "env" };
    }

    if (!claimedRecord) {
      return {
        ok: false,
        status: 503,
        needsSetup: true,
        error: "Aucun mot de passe enseignant configuré. Définissez-le pour commencer.",
      };
    }

    if (typeof password !== "string") {
      return { ok: false, status: 401, error: "Mot de passe incorrect." };
    }

    const candidateHash = await deriveScryptKey(password.trim(), claimedRecord.salt);
    const isValid =
      candidateHash.length === claimedRecord.hash.length &&
      crypto.timingSafeEqual(candidateHash, claimedRecord.hash);

    if (!isValid) {
      return { ok: false, status: 401, error: "Mot de passe incorrect." };
    }

    return { ok: true, mode: "claimed" };
  }

  return {
    getStatus,
    claimInitialPassword,
    verifyPassword,
  };
}
