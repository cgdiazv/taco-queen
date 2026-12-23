"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useAuth } from "@/components/AuthContext";
import {
  STATIC_MEDIA_ASSETS,
  type MediaAsset,
  type MediaFolder,
} from "@/data/media-manifest";

type FolderFilter = "all" | MediaFolder;

export type { MediaAsset };

const FOLDER_OPTIONS: { id: MediaFolder; label: string }[] = [
  { id: "products", label: "Products" },
  { id: "images", label: "Images" },
  { id: "slides", label: "Slides" },
  { id: "logo", label: "Logo" },
  { id: "icons", label: "Icons" },
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function AdminMediaLibrary({
  onCountChange,
}: {
  onCountChange?: (count: number) => void;
}) {
  const { firebaseUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [assets, setAssets] = useState<MediaAsset[]>(STATIC_MEDIA_ASSETS);
  const [loading, setLoading] = useState(true);
  const [folderFilter, setFolderFilter] = useState<FolderFilter>("all");
  const [uploadFolder, setUploadFolder] = useState<MediaFolder>("products");
  const [searchQuery, setSearchQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const refreshMedia = useCallback(async () => {
    try {
      const res = await fetch("/api/media", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { assets?: MediaAsset[] };
      const list =
        Array.isArray(data.assets) && data.assets.length > 0
          ? data.assets
          : STATIC_MEDIA_ASSETS;
      setAssets(list);
      onCountChange?.(list.length);
      setFeedback(null);
    } catch (err) {
      const detail = err instanceof Error ? err.message : "Network error";
      setAssets((prev) => (prev.length > 0 ? prev : STATIC_MEDIA_ASSETS));
      onCountChange?.(STATIC_MEDIA_ASSETS.length);
      setFeedback({
        type: "error",
        message: `Live media sync failed (${detail}). Showing bundled site images.`,
      });
    }
  }, [onCountChange]);

  useEffect(() => {
    let active = true;
    fetch("/api/media", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: { assets?: MediaAsset[] }) => {
        if (!active) return;
        const list =
          Array.isArray(data.assets) && data.assets.length > 0
            ? data.assets
            : STATIC_MEDIA_ASSETS;
        setAssets(list);
        onCountChange?.(list.length);
      })
      .catch((err) => {
        if (!active) return;
        const detail = err instanceof Error ? err.message : "Network error";
        setAssets(STATIC_MEDIA_ASSETS);
        onCountChange?.(STATIC_MEDIA_ASSETS.length);
        setFeedback({
          type: "error",
          message: `Live media sync failed (${detail}). Showing bundled site images.`,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [onCountChange]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((asset) => {
      const matchesFolder =
        folderFilter === "all" || asset.folder === folderFilter;
      const matchesQuery =
        !q ||
        asset.name.toLowerCase().includes(q) ||
        asset.folder.toLowerCase().includes(q);
      return matchesFolder && matchesQuery;
    });
  }, [assets, folderFilter, searchQuery]);

  async function uploadFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0 || !firebaseUser) return;

    setUploading(true);
    setFeedback(null);

    try {
      const idToken = await firebaseUser.getIdToken();
      const formData = new FormData();
      formData.set("folder", uploadFolder);
      for (const file of files) {
        formData.append("files", file);
      }

      const res = await fetch("/api/media", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}` },
        body: formData,
      });

      const data = (await res.json()) as {
        uploaded?: MediaAsset[];
        message?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || "Upload failed.");
      }

      await refreshMedia();
      setFeedback({
        type: "success",
        message: data.message || "Images uploaded successfully.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to upload images.",
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleDelete(asset: MediaAsset) {
    if (!firebaseUser) return;
    setDeletingId(asset.id);
    setFeedback(null);

    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch("/api/media", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          id: asset.id,
          docId: asset.docId,
          url: asset.url,
        }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not delete image.");
      }

      setAssets((prev) => {
        const next = prev.filter((item) => item.id !== asset.id);
        onCountChange?.(next.length);
        return next;
      });
      if (previewAsset?.id === asset.id) {
        setPreviewAsset(null);
      }
      setConfirmDeleteId(null);
      setFeedback({
        type: "success",
        message: `Deleted "${asset.name}".`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to delete image.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  function handleCopyPath(asset: MediaAsset) {
    void navigator.clipboard.writeText(asset.url);
    setCopiedId(asset.id);
    setTimeout(() => setCopiedId((prev) => (prev === asset.id ? null : prev)), 2000);
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-none border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{feedback.message}</span>
          {feedback.type === "error" && (
            <button
              type="button"
              onClick={() => void refreshMedia()}
              className="rounded-none border border-rose-300 bg-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-rose-800 hover:bg-rose-100"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            void uploadFiles(e.dataTransfer.files);
          }
        }}
        className={`flex flex-col items-center justify-between gap-4 rounded-none border-2 border-dashed p-6 transition-colors sm:flex-row ${
          isDragging
            ? "border-queen-pink bg-queen-blush/60"
            : "border-queen-rose/60 bg-white"
        }`}
      >
        <div>
          <h2 className="font-display text-base font-extrabold text-queen-dark">
            Upload Photos
          </h2>
          <p className="mt-0.5 text-xs text-queen-muted">
            Drag &amp; drop images here or browse files (.webp, .png, .jpg,
            .avif, .gif — up to 10 MB each).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="upload-folder" className="sr-only">
            Upload destination folder
          </label>
          <select
            id="upload-folder"
            value={uploadFolder}
            onChange={(e) => setUploadFolder(e.target.value as MediaFolder)}
            className="rounded-none border border-queen-rose/60 bg-white px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider text-queen-dark focus:border-queen-pink focus:outline-none"
          >
            {FOLDER_OPTIONS.map((f) => (
              <option key={f.id} value={f.id}>
                Folder: {f.label}
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                void uploadFiles(e.target.files);
              }
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="rounded-none bg-queen-pink px-6 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark disabled:opacity-60"
          >
            {uploading ? "Uploading..." : "+ Upload Photos"}
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-4 rounded-none border border-queen-rose/35 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFolderFilter("all")}
            className={`rounded-none px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
              folderFilter === "all"
                ? "bg-queen-pink text-white"
                : "bg-queen-blush/60 text-queen-dark hover:bg-queen-blush"
            }`}
          >
            All ({assets.length})
          </button>
          {FOLDER_OPTIONS.map((folder) => {
            const count = assets.filter((a) => a.folder === folder.id).length;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => setFolderFilter(folder.id)}
                className={`rounded-none px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
                  folderFilter === folder.id
                    ? "bg-queen-pink text-white"
                    : "bg-queen-blush/60 text-queen-dark hover:bg-queen-blush"
                }`}
              >
                {folder.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="w-full sm:w-64">
          <label htmlFor="admin-media-search" className="sr-only">
            Search images
          </label>
          <input
            id="admin-media-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search filename..."
            className="w-full rounded-none border border-queen-rose/60 bg-white px-3.5 py-2 text-base text-queen-dark placeholder:text-queen-muted/70 focus:border-queen-pink focus:outline-none sm:text-sm"
          />
        </div>
      </div>

      {/* Media Grid */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="aspect-square animate-pulse bg-queen-blush/60"
            />
          ))}
        </div>
      ) : filteredAssets.length === 0 ? (
        <div className="rounded-none border border-queen-rose/35 bg-white px-6 py-16 text-center">
          <p className="font-display text-lg font-bold text-queen-dark">
            No images found
          </p>
          <p className="mt-1 text-sm text-queen-muted">
            Upload new photos above or try a different folder filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {filteredAssets.map((asset) => {
            const isConfirming = confirmDeleteId === asset.id;
            return (
              <article
                key={asset.id}
                className="group flex flex-col overflow-hidden rounded-none border border-queen-rose/35 bg-white transition-colors hover:border-queen-pink/60"
              >
                {/* Clickable Square Thumbnail */}
                <button
                  type="button"
                  onClick={() => setPreviewAsset(asset)}
                  className="relative aspect-square w-full overflow-hidden bg-queen-blush/40 focus:outline-none"
                  aria-label={`Preview ${asset.name}`}
                >
                  <Image
                    src={asset.url}
                    alt={asset.name}
                    fill
                    unoptimized
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 20vw"
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute left-2 top-2 bg-queen-dark/80 px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider text-white">
                    {asset.folder}
                  </span>
                </button>

                {/* Metadata & Actions */}
                <div className="flex flex-1 flex-col justify-between p-3">
                  <div>
                    <p
                      title={asset.name}
                      className="truncate text-xs font-semibold text-queen-dark"
                    >
                      {asset.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-queen-muted">
                      {formatFileSize(asset.size)}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5 border-t border-queen-rose/20 pt-2.5">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={deletingId === asset.id}
                          onClick={() => void handleDelete(asset)}
                          className="flex-1 rounded-none bg-rose-600 px-2 py-1.5 text-[11px] font-bold uppercase text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          {deletingId === asset.id ? "..." : "Confirm"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-none border border-neutral-300 px-2 py-1.5 text-[11px] font-bold uppercase text-queen-dark hover:bg-neutral-100"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopyPath(asset)}
                          className="flex-1 rounded-none border border-queen-rose/50 bg-queen-blush/40 px-2 py-1.5 text-[11px] font-bold uppercase tracking-wide text-queen-dark transition-colors hover:border-queen-pink hover:bg-queen-pink hover:text-white"
                        >
                          {copiedId === asset.id ? "Copied" : "Copy URL"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(asset.id)}
                          aria-label={`Delete ${asset.name}`}
                          title={`Delete ${asset.name}`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-none border border-rose-200 text-rose-700 transition-colors hover:bg-rose-600 hover:text-white"
                        >
                          <svg
                            className="h-3.5 w-3.5"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M3 6h18" />
                            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                          </svg>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox Preview Modal */}
      {previewAsset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewAsset.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-queen-dark/75 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewAsset(null);
          }}
        >
          <div className="relative w-full max-w-2xl rounded-none bg-white p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setPreviewAsset(null)}
              aria-label="Close image preview"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-none border border-neutral-300 text-queen-dark hover:border-queen-pink hover:bg-queen-pink hover:text-white"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>

            <h3 className="pr-10 font-display text-lg font-extrabold text-queen-dark">
              {previewAsset.name}
            </h3>
            <p className="mt-1 font-mono text-xs text-queen-muted">
              {previewAsset.url} · {formatFileSize(previewAsset.size)}
            </p>

            <div className="relative mt-4 aspect-[4/3] w-full overflow-hidden border border-queen-rose/30 bg-queen-blush/30">
              <Image
                src={previewAsset.url}
                alt={previewAsset.name}
                fill
                unoptimized
                sizes="(max-width: 768px) 100vw, 672px"
                className="object-contain"
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handleCopyPath(previewAsset)}
                className="rounded-none bg-queen-pink px-6 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-queen-pink-dark"
              >
                {copiedId === previewAsset.id ? "Copied Path!" : "Copy Path"}
              </button>
              <button
                type="button"
                disabled={deletingId === previewAsset.id}
                onClick={() => void handleDelete(previewAsset)}
                className="rounded-none border border-rose-300 px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-rose-700 hover:bg-rose-600 hover:text-white disabled:opacity-60"
              >
                {deletingId === previewAsset.id ? "Deleting..." : "Delete Image"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
