export const MAX_API_BODY_BYTES = 64 * 1024;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function timingSafeStringEqual(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    globalThis.crypto.subtle.digest("SHA-256", encoder.encode(a)),
    globalThis.crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

export type BoundedJsonResult<TCode extends string = string> =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: 400 | 413; error: string; code?: TCode };

export async function readBoundedJsonObject<TCode extends string = string>(
  request: Request,
  options?: { invalidJsonCode?: TCode }
): Promise<BoundedJsonResult<TCode>> {
  const invalidJsonError = (): BoundedJsonResult<TCode> =>
    options?.invalidJsonCode
      ? {
          ok: false,
          status: 400,
          error: "Corps de requête JSON invalide.",
          code: options.invalidJsonCode,
        }
      : {
          ok: false,
          status: 400,
          error: "Corps de requête JSON invalide.",
        };

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_API_BODY_BYTES) {
      return { ok: false, status: 413, error: "Requête trop volumineuse (max 64 Ko)." };
    }
  }

  let rawText = "";
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > MAX_API_BODY_BYTES) {
          await reader.cancel();
          return { ok: false, status: 413, error: "Requête trop volumineuse (max 64 Ko)." };
        }
        rawText += decoder.decode(value, { stream: true });
      }
      rawText += decoder.decode();
    } catch {
      return invalidJsonError();
    }
  } else {
    try {
      rawText = await request.text();
    } catch {
      return invalidJsonError();
    }
    if (new TextEncoder().encode(rawText).byteLength > MAX_API_BODY_BYTES) {
      return { ok: false, status: 413, error: "Requête trop volumineuse (max 64 Ko)." };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return invalidJsonError();
  }

  if (!isPlainObject(parsed)) {
    return invalidJsonError();
  }

  return { ok: true, data: parsed };
}
