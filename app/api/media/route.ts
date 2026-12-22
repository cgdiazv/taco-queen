import fs from "node:fs/promises";
import path from "node:path";
import { del, list, put } from "@vercel/blob";
import { connection, type NextRequest } from "next/server";
import {
  ALLOWED_MEDIA_FOLDERS,
  STATIC_MEDIA_ASSETS,
  toMediaDocId,
  type MediaAsset,
  type MediaFolder,
} from "@/data/media-manifest";
import {
  deleteFirestoreMedia,
  listFirestoreMedia,
  upsertFirestoreMedia,
} from "@/lib/firestore-rest";

export type { MediaAsset };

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

const ADMIN_EMAILS = new Set(["info@tacoqueens.com", "cgdiazv@gmail.com"]);

function getPublicDir(): string {
  return path.join(process.cwd(), "public");
}

function isAllowedFolder(folder: string): folder is MediaFolder {
  return (ALLOWED_MEDIA_FOLDERS as readonly string[]).includes(folder);
}

function hasBlobToken(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

function isVercelBlobUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".public.blob.vercel-storage.com")
    );
  } catch {
    return false;
  }
}

async function verifyAdminRequest(
  request: NextRequest
): Promise<
  | { ok: true; token: string }
  | { ok: false; status: number; error: string }
> {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token) {
    return { ok: false, status: 401, error: "Authentication required." };
  }

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: "Firebase Web API key is not configured on the server.",
    };
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: token }),
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return {
        ok: false,
        status: 401,
        error: "Invalid or expired admin session. Please sign in again.",
      };
    }

    const data = (await res.json()) as {
      users?: Array<{
        email?: string;
        emailVerified?: boolean;
        customAttributes?: string;
      }>;
    };

    const user = data.users?.[0];
    if (!user) {
      return {
        ok: false,
        status: 401,
        error: "Invalid or expired admin session. Please sign in again.",
      };
    }

    const email = user.email?.toLowerCase() ?? "";
    let hasAdminClaim = false;
    if (user.customAttributes) {
      try {
        const claims = JSON.parse(user.customAttributes) as Record<
          string,
          unknown
        >;
        hasAdminClaim = claims.admin === true;
      } catch {
        hasAdminClaim = false;
      }
    }

    const isAdmin =
      hasAdminClaim ||
      (ADMIN_EMAILS.has(email) && user.emailVerified === true);

    if (!isAdmin) {
      return { ok: false, status: 403, error: "Admin permission required." };
    }

    return { ok: true, token };
  } catch {
    return {
      ok: false,
      status: 401,
      error: "Could not verify admin session. Please sign in again.",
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

async function listLocalPublicAssets(): Promise<MediaAsset[]> {
  const publicDir = getPublicDir();
  const assets: MediaAsset[] = [];

  for (const folder of ALLOWED_MEDIA_FOLDERS) {
    const folderPath = path.join(publicDir, folder);
    let entries;
    try {
      entries = await fs.readdir(folderPath, { withFileTypes: true });
    } catch {
      assets.push(
        ...STATIC_MEDIA_ASSETS.filter((asset) => asset.folder === folder).map(
          (asset) => ({
            ...asset,
            docId: toMediaDocId(asset.id),
            storage: "static" as const,
          })
        )
      );
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) continue;

      const fullPath = path.join(folderPath, entry.name);
      try {
        const stat = await fs.stat(fullPath);
        const id = `${folder}/${entry.name}`;
        assets.push({
          id,
          docId: toMediaDocId(id),
          url: `/${id}`,
          name: entry.name,
          folder,
          size: stat.size,
          storage: "local",
          modifiedAt: stat.mtime.toISOString(),
        });
      } catch {
        continue;
      }
    }
  }

  return assets;
}

async function listVercelBlobAssets(): Promise<MediaAsset[]> {
  if (!hasBlobToken()) return [];

  try {
    const result = await list({ limit: 500 });
    return result.blobs
      .map((blob): MediaAsset | null => {
        const cleanPath = blob.pathname.replace(/^\/+/, "");
        const [firstSegment, ...rest] = cleanPath.split("/");
        const folder: MediaFolder = isAllowedFolder(firstSegment)
          ? firstSegment
          : "products";
        const name = rest.length > 0 ? rest.join("/") : firstSegment;
        if (!name) return null;

        return {
          id: cleanPath,
          docId: toMediaDocId(cleanPath),
          url: blob.url,
          name,
          folder,
          size: blob.size,
          storage: "vercel-blob",
          modifiedAt: blob.uploadedAt.toISOString(),
        };
      })
      .filter((item): item is MediaAsset => item !== null);
  } catch (err) {
    console.error("[Media API] Vercel Blob list error:", err);
    return [];
  }
}

async function listMediaAssets(): Promise<MediaAsset[]> {
  const [firestoreAssets, blobAssets] = await Promise.all([
    listFirestoreMedia(),
    listVercelBlobAssets(),
  ]);

  const byKey = new Map<string, MediaAsset>();

  // Base catalog: prefer Firestore media collection when populated;
  // otherwise fall back to local public/ + static manifest.
  const baseAssets =
    firestoreAssets && firestoreAssets.length > 0
      ? firestoreAssets
      : await listLocalPublicAssets();

  for (const asset of baseAssets) {
    byKey.set(asset.url, asset);
  }

  // Merge any Vercel Blob uploads not already indexed in Firestore
  for (const blobAsset of blobAssets) {
    if (!byKey.has(blobAsset.url)) {
      byKey.set(blobAsset.url, blobAsset);
    }
  }

  const merged = Array.from(byKey.values());
  merged.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  return merged;
}

export async function GET() {
  await connection();
  try {
    const assets = await listMediaAssets();
    return Response.json(
      { assets, blobConfigured: hasBlobToken() },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[Media API] GET error:", err);
    return Response.json(
      { assets: STATIC_MEDIA_ASSETS, blobConfigured: hasBlobToken() },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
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

  const useBlob = hasBlobToken();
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

    const nowIso = new Date().toISOString();

    if (useBlob) {
      const pathname = `${folder}/${clean.base}${clean.ext}`;
      const blob = await put(pathname, file, {
        access: "public",
        addRandomSuffix: true,
        contentType: file.type || undefined,
      });

      const storedName = path.basename(blob.pathname);
      const asset: MediaAsset = {
        id: blob.pathname,
        docId: toMediaDocId(blob.pathname),
        url: blob.url,
        name: storedName,
        folder,
        size: file.size,
        storage: "vercel-blob",
        modifiedAt: nowIso,
      };

      await upsertFirestoreMedia(asset, authCheck.token);
      uploaded.push(asset);
    } else {
      const publicDir = getPublicDir();
      const targetDir = path.join(publicDir, folder);
      try {
        await fs.mkdir(targetDir, { recursive: true });
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
          return Response.json(
            {
              error:
                "Vercel Blob is not configured yet. Add a Vercel Blob store in your Vercel project (sets BLOB_READ_WRITE_TOKEN) and redeploy to enable uploads.",
            },
            { status: 501 }
          );
        }
        throw err;
      }

      let finalName = `${clean.base}${clean.ext}`;
      let fullPath = path.join(targetDir, finalName);

      try {
        await fs.access(fullPath);
        finalName = `${clean.base}-${Date.now().toString(36).slice(-4)}${clean.ext}`;
        fullPath = path.join(targetDir, finalName);
      } catch {
        // File does not exist yet
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      try {
        await fs.writeFile(fullPath, buffer);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
          return Response.json(
            {
              error:
                "Vercel Blob is not configured yet. Add a Vercel Blob store in your Vercel project (sets BLOB_READ_WRITE_TOKEN) and redeploy to enable uploads.",
            },
            { status: 501 }
          );
        }
        throw err;
      }
      const stat = await fs.stat(fullPath);

      const id = `${folder}/${finalName}`;
      const asset: MediaAsset = {
        id,
        docId: toMediaDocId(id),
        url: `/${id}`,
        name: finalName,
        folder,
        size: stat.size,
        storage: "local",
        modifiedAt: stat.mtime.toISOString(),
      };

      await upsertFirestoreMedia(asset, authCheck.token);
      uploaded.push(asset);
    }
  }

  return Response.json(
    {
      uploaded,
      message: `Uploaded ${uploaded.length} image${uploaded.length === 1 ? "" : "s"} to ${useBlob ? "Vercel Blob" : `/${folder}`}.`,
    },
    { status: 201 }
  );
}

export async function DELETE(request: NextRequest) {
  const authCheck = await verifyAdminRequest(request);
  if (!authCheck.ok) {
    return Response.json({ error: authCheck.error }, { status: authCheck.status });
  }

  let body: { id?: string; docId?: string; url?: string };
  try {
    body = (await request.json()) as {
      id?: string;
      docId?: string;
      url?: string;
    };
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const targetUrl = body.url?.trim() ?? "";
  const targetId = (body.id || targetUrl).replace(/^\/+/, "");
  const docId = body.docId?.trim() || (targetId ? toMediaDocId(targetId) : "");

  if (!targetId && !targetUrl) {
    return Response.json({ error: "Invalid image path." }, { status: 400 });
  }

  // Delete from Vercel Blob if stored there
  if (isVercelBlobUrl(targetUrl)) {
    if (!hasBlobToken()) {
      return Response.json(
        { error: "BLOB_READ_WRITE_TOKEN is not configured." },
        { status: 501 }
      );
    }
    try {
      await del(targetUrl);
    } catch (err) {
      console.error("[Media API] Vercel Blob delete error:", err);
    }
  } else if (targetUrl.startsWith("/") || targetId.includes("/")) {
    // Attempt local file deletion if present on writable disk
    const rawTarget = (targetUrl || targetId).replace(/^\/+/, "");
    const [folder, ...rest] = rawTarget.split("/");
    const fileName = rest.join("/");

    if (folder && fileName && isAllowedFolder(folder) && !fileName.includes("..")) {
      const publicDir = getPublicDir();
      const folderDir = path.resolve(publicDir, folder);
      const resolvedTarget = path.resolve(folderDir, fileName);

      if (resolvedTarget.startsWith(`${folderDir}${path.sep}`)) {
        try {
          await fs.unlink(resolvedTarget);
        } catch {
          // Ignore ENOENT / EROFS for static bundled assets
        }
      }
    }
  }

  if (docId) {
    await deleteFirestoreMedia(docId, authCheck.token);
  }

  return Response.json({ deleted: true, id: targetId || targetUrl });
}
