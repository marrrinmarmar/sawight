import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const INTEGRATION_API_CONFIG = {
  prefix: "/api/integrations/v1",
  apiKeyEnvironmentVariable: "SAWIGHT_API_KEY",
  minimumApiKeyLength: 32,
  maxRequestBytes: 16 * 1024,
  defaultLabAnalyst:
    process.env.SAWIGHT_DEFAULT_LAB_ANALYST?.trim() || "Analis Integrasi API",
  certificatePrefix: process.env.SAWIGHT_COA_PREFIX?.trim() || "COA/API",
  qualityColors: [
    "Sangat Merah Kecoklatan",
    "Kuning Emas",
    "Merah Jingga",
    "Cokelat Gelap",
    "Gelap Pekat",
    "Teroksidasi Gelap",
  ],
} as const;

type JsonRecord = Record<string, unknown>;

export function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function authorizeIntegrationRequest(request: Request): NextResponse | null {
  const expectedKey = process.env.SAWIGHT_API_KEY?.trim();
  if (!expectedKey || expectedKey.length < INTEGRATION_API_CONFIG.minimumApiKeyLength) {
    return NextResponse.json(
      {
        success: false,
        error: "Service Unavailable",
        message: `External API belum dikonfigurasi dengan aman. SAWIGHT_API_KEY wajib minimal ${INTEGRATION_API_CONFIG.minimumApiKeyLength} karakter.`,
      },
      { status: 503 }
    );
  }

  const authorization = request.headers.get("authorization");
  const bearerKey = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const suppliedKey = request.headers.get("x-api-key") || bearerKey || "";
  const expected = Buffer.from(expectedKey);
  const supplied = Buffer.from(suppliedKey);

  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return NextResponse.json(
      {
        success: false,
        error: "Unauthorized",
        message: "API key tidak ada atau tidak valid.",
      },
      { status: 401 }
    );
  }

  return null;
}

export async function parseIntegrationBody(
  request: Request
): Promise<{ body: JsonRecord } | { response: NextResponse }> {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > INTEGRATION_API_CONFIG.maxRequestBytes) {
    return {
      response: NextResponse.json(
        {
          success: false,
          error: "Payload Too Large",
          message: `Ukuran body maksimum ${INTEGRATION_API_CONFIG.maxRequestBytes} byte.`,
        },
        { status: 413 }
      ),
    };
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return {
      response: NextResponse.json(
        { success: false, error: "Bad Request", message: "Body request tidak dapat dibaca." },
        { status: 400 }
      ),
    };
  }

  if (Buffer.byteLength(rawBody, "utf8") > INTEGRATION_API_CONFIG.maxRequestBytes) {
    return {
      response: NextResponse.json(
        {
          success: false,
          error: "Payload Too Large",
          message: `Ukuran body maksimum ${INTEGRATION_API_CONFIG.maxRequestBytes} byte.`,
        },
        { status: 413 }
      ),
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return {
      response: NextResponse.json(
        { success: false, error: "Bad Request", message: "Body harus berupa JSON yang valid." },
        { status: 400 }
      ),
    };
  }

  if (!isJsonRecord(parsed)) {
    return {
      response: NextResponse.json(
        { success: false, error: "Bad Request", message: "Body JSON harus berupa object." },
        { status: 400 }
      ),
    };
  }

  return { body: parsed };
}

export function parseDateTime(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function apiError(status: number, error: string, message: string) {
  return NextResponse.json({ success: false, error, message }, { status });
}
