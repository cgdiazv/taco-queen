import fs from "node:fs/promises";
import path from "node:path";
import { connection, type NextRequest } from "next/server";
import { getAdminAuth } from "@/lib/firebase-admin";

const ALLOWED_FOLDERS = ["products", "images", "slides", "logo", "icons"] as const;
type MediaFolder = (typeof ALLOWED_FOLDERS)[number];

const ALLOWED_EXTENSIONS = new Set([
  ".webp",
  ".png",
  ".jpg",
  ".jpeg",
  ".avif",
  ".gif",
  ".svg",
]);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ADMIN_EMAILS = new Set(["info@tacosqueens.com", "cgdiazv@gmail.com"]);

export interface MediaAsset {
  id: string;
  url: string;
  name: string;
  folder: MediaFolder;
  size: number;
  modifiedAt: string;
}

function getPublicDir(): string {
  return path.join(process.cwd(), "public");
}

function isAllowedFolder(folder: string): folder is MediaFolder {
  return (ALLOWED_FOLDERS as readonly string[]).includes(folder);
}

async function verifyAdminRequest(
  request: NextRequest
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token) {
    return { ok: false, status: 401, error: "Authentication required." };
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return {
      ok: false,
      status: 503,
      error: "Firebase Admin SDK is not configured on the server.",
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email?.toLowerCase() ?? "";
    const isAdmin =
      decoded.admin === true ||
      (ADMIN_EMAILS.has(email) && decoded.email_verified === true);

    if (!isAdmin) {
      return { ok: false, status: 403, error: "Admin permission required." };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      status: 401,
      error: "Invalid or expired admin session. Please sign in again.",
    };
  }
}

function sanitizeFilename(originalName: string): {
  base: string;
  ext: string;
} | null {
  const parsed = path.parse(originalName);
  const ext = parsed.ext.toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return null;
  }

  const base = parsed.name
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);

  return { base: base || "image", ext };
}

async function listMediaAssets(): Promise<MediaAsset[]> {
  const publicDir = getPublicDir();
  const assets: MediaAsset[] = [];

  for (const folder of ALLOWED_FOLDERS) {
    const folderPath = path.join(publicDir, folder);
    let entries;
    try {
      entries = await fs.readdir(folderPath, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) continue;

      const fullPath = path.join(folderPath, entry.name);
      try {
        const stat = await fs.stat(fullPath);
        assets.push({
          id: `${folder}/${entry.name}`,
          url: `/${folder}/${entry.name}`,
          name: entry.name,
          folder,
          size: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        });
      } catch {
        continue;
      }
    }
  }

  assets.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  return assets;
}

export async function GET() {
  await connection();
  const assets = await listMediaAssets();
  return Response.json(
    { assets },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const authCheck = await verifyAdminRequest(request);
  if (!authCheck.ok) {
    return Response.json({ error: authCheck.error }, { status: authCheck.status });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "Invalid multipart form data." }, { status: 400 });
  }

  const rawFolder = String(formData.get("folder") ?? "products").trim();
  const folder: MediaFolder = isAllowedFolder(rawFolder)
    ? rawFolder
    : "products";

  const incomingFiles = formData
    .getAll("files")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  if (incomingFiles.length === 0) {
    const singleFile = formData.get("file");
    if (singleFile instanceof File && singleFile.size > 0) {
      incomingFiles.push(singleFile);
    }
  }

  if (incomingFiles.length === 0) {
    return Response.json(
      { error: "Please select at least one image file to upload." },
      { status: 400 }
    );
  }

  const publicDir = getPublicDir();
  const targetDir = path.join(publicDir, folder);
  await fs.mkdir(targetDir, { recursive: true });

  const uploaded: MediaAsset[] = [];

  for (const file of incomingFiles) {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return Response.json(
        { error: `"${file.name}" exceeds the 10 MB upload limit.` },
        { status: 400 }
      );
    }

    const clean = sanitizeFilename(file.name);
    if (!clean) {
      return Response.json(
        {
          error: `"${file.name}" is not a supported image type (.webp, .png, .jpg, .jpeg, .avif, .gif, .svg).`,
        },
        { status: 400 }
      );
    }

    let finalName = `${clean.base}${clean.ext}`;
    let fullPath = path.join(targetDir, finalName);

    try {
      await fs.access(fullPath);
      finalName = `${clean.base}-${Date.now().toString(36).slice(-4)}${clean.ext}`;
      fullPath = path.join(targetDir, finalName);
    } catch {
      // File does not exist yet — safe to use original sanitized name
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(fullPath, buffer);
    const stat = await fs.stat(fullPath);

    uploaded.push({
      id: `${folder}/${finalName}`,
      url: `/${folder}/${finalName}`,
      name: finalName,
      folder,
      size: stat.size,
      modifiedAt: stat.mtime.toISOString(),
    });
  }

  return Response.json(
    {
      uploaded,
      message: `Uploaded ${uploaded.length} image${uploaded.length === 1 ? "" : "s"} to /${folder}.`,
    },
    { status: 201 }
  );
}

export async function DELETE(request: NextRequest) {
  const authCheck = await verifyAdminRequest(request);
  if (!authCheck.ok) {
    return Response.json({ error: authCheck.error }, { status: authCheck.status });
  }

  let body: { id?: string; url?: string };
  try {
    body = (await request.json()) as { id?: string; url?: string };
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const rawTarget = (body.id || body.url || "").replace(/^\/+/, "");
  const [folder, ...rest] = rawTarget.split("/");
  const fileName = rest.join("/");

  if (!folder || !fileName || !isAllowedFolder(folder) || fileName.includes("..")) {
    return Response.json({ error: "Invalid image path." }, { status: 400 });
  }

  const publicDir = getPublicDir();
  const folderDir = path.resolve(publicDir, folder);
  const resolvedTarget = path.resolve(folderDir, fileName);

  if (!resolvedTarget.startsWith(`${folderDir}${path.sep}`)) {
    return Response.json({ error: "Forbidden file path." }, { status: 403 });
  }

  try {
    await fs.unlink(resolvedTarget);
    return Response.json({ deleted: true, id: `${folder}/${fileName}` });
  } catch {
    return Response.json({ error: "Image not found." }, { status: 404 });
  }
}
