/** Max audio/video file size for browser upload and live-recording analysis. */
export const MAX_INLINE_MB = 100;
export const MAX_INLINE_BYTES = MAX_INLINE_MB * 1024 * 1024;

/** JSON POST with Base64 audio (~4/3 of the file) plus prompt wrapper. */
export const MAX_JSON_BODY_BYTES = Math.ceil(MAX_INLINE_BYTES * (4 / 3)) + 8 * 1024 * 1024;
