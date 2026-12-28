import { getCloudflareContext } from "@opennextjs/cloudflare";

type R2HttpMetadata = { contentType?: string; cacheControl?: string };

export type MediaObject = {
  body?: ReadableStream;
  size: number;
  httpEtag: string;
  httpMetadata?: R2HttpMetadata;
  range?: { offset?: number; length?: number; suffix?: number };
};

export type UploadedPart = { partNumber: number; etag: string };

type MultipartUpload = {
  uploadId: string;
  uploadPart(partNumber: number, value: ArrayBuffer): Promise<UploadedPart>;
  complete(parts: UploadedPart[]): Promise<{ size: number }>;
  abort(): Promise<void>;
};

export type MediaBucket = {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    options?: { httpMetadata?: R2HttpMetadata }
  ): Promise<unknown>;
  get(key: string, options?: { range?: Headers; onlyIf?: Headers }): Promise<MediaObject | null>;
  delete(key: string): Promise<void>;
  createMultipartUpload(
    key: string,
    options?: { httpMetadata?: R2HttpMetadata }
  ): Promise<MultipartUpload>;
  resumeMultipartUpload(key: string, uploadId: string): MultipartUpload;
};

/** Bucket R2 des médias (binding MEDIA_BUCKET), ou `null` hors Cloudflare Workers. */
export function getMediaBucket(): MediaBucket | null {
  try {
    const { env } = getCloudflareContext();
    return ((env as unknown as Record<string, unknown>).MEDIA_BUCKET as MediaBucket | undefined) ?? null;
  } catch {
    return null;
  }
}
