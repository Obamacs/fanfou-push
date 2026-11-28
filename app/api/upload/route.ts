import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { requireAuth } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";
import { db } from "@/lib/db";
import { getSupabaseServiceClient } from "@/lib/supabase";

const MAX_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://lwercdnrvxrsnjjvojfx.supabase.co"
).replace(/\/$/, "");

const verifiedBuckets = new Set<string>();

interface DetectedImageType {
  mime: string;
  ext: string;
}

function detectImageType(buf: Buffer): DetectedImageType | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }
  // GIF: GIF87a or GIF89a
  const gifHeader = buf.subarray(0, 6).toString("ascii");
  if (gifHeader === "GIF87a" || gifHeader === "GIF89a") {
    return { mime: "image/gif", ext: "gif" };
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  return null;
}

async function ensureBucket(
  supabase: ReturnType<typeof getSupabaseServiceClient>,
  bucketName: string
) {
  if (verifiedBuckets.has(bucketName)) return;

  try {
    const { error } = await supabase.storage.from(bucketName).list("", { limit: 1 });
    if (!error) {
      verifiedBuckets.add(bucketName);
      return;
    }
    if (error.message?.includes("not found") || error.message?.includes("exist")) {
      const { error: createErr } = await supabase.storage.createBucket(bucketName, {
        public: true,
        fileSizeLimit: MAX_SIZE,
        allowedMimeTypes: ALLOWED_TYPES,
      });
      if (createErr && !createErr.message?.includes("already exists")) {
        throw createErr;
      }
      verifiedBuckets.add(bucketName);
    }
  } catch {
    const { error: createErr } = await supabase.storage.createBucket(bucketName, {
      public: true,
      fileSizeLimit: MAX_SIZE,
      allowedMimeTypes: ALLOWED_TYPES,
    });
    if (createErr && !createErr.message?.includes("already exists")) {
      console.error("Failed to ensure bucket:", bucketName, createErr);
      throw createErr;
    }
    verifiedBuckets.add(bucketName);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.error) return authResult.error;
    const userId = authResult.userId;

    const rateLimit = await checkRateLimit(`upload:user:${userId}`, {
      maxRequests: 20,
      windowMs: 15 * 60 * 1000,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "上传过于频繁，请稍后再试" },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfter || 60) } }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const type = typeof formData.get("type") === "string" ? (formData.get("type") as string) : "avatars";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "未选择文件" }, { status: 400 });
    }

    if (file.size === 0 || file.size > MAX_SIZE) {
      return NextResponse.json({ error: "文件大小必须在 1B - 10MB 之间" }, { status: 400 });
    }

    if (type === "event") {
      const uploader = await db.user.findUnique({
        where: { id: userId },
        select: { role: true, canCreateEvents: true },
      });
      if (!uploader || (uploader.role !== "ADMIN" && !uploader.canCreateEvents)) {
        return NextResponse.json({ error: "无权上传活动封面" }, { status: 403 });
      }
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectImageType(buffer);
    if (!detected) {
      return NextResponse.json({ error: "仅支持有效的 JPG、PNG、WebP、GIF 图片" }, { status: 400 });
    }

    const bucketName = type === "event" ? "events" : "avatars";
    const filePath = `${userId}/${Date.now()}-${randomUUID()}.${detected.ext}`;

    const supabase = getSupabaseServiceClient();
    await ensureBucket(supabase, bucketName);

    const { data, error } = await supabase.storage
      .from(bucketName)
      .upload(filePath, buffer, {
        contentType: detected.mime,
        upsert: false,
      });

    if (error) {
      console.error("Storage upload error:", bucketName, filePath, error);
      return NextResponse.json({ error: "上传失败" }, { status: 500 });
    }

    const { data: publicData } = supabase.storage
      .from(bucketName)
      .getPublicUrl(data.path);

    const appBase = (process.env.NEXTAUTH_URL || "https://meal-meet.com").replace(/\/$/, "");
    const proxyUrl = publicData.publicUrl.replace(
      SUPABASE_URL,
      `${appBase}/api/supabase`
    );

    return NextResponse.json({ url: proxyUrl });
  } catch (error: unknown) {
    console.error("Upload exception:", error);
    return NextResponse.json(
      { error: "上传失败" },
      { status: 500 }
    );
  }
}
