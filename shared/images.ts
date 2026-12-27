// Decides whether an uploaded screenshot is safe to open and keep.
// A file's name and type can lie, so everything here looks at the bytes themselves.

export const maxUploadBytes = 10 * 1024 * 1024;
/** A small file can unpack into a picture big enough to freeze a computer. */
const maxPixels = 50_000_000;
const maxSide = 16_000;
/** The size of the redrawn copy. A host such as Vercel takes at most 4.5 MB at a time, and sending a picture as text makes it a third larger. */
export const maxCleanBytes = 3 * 1024 * 1024;

type ImageType = 'image/png' | 'image/jpeg' | 'image/webp';
export interface ImageInfo {
  type: ImageType;
  width: number;
  height: number;
}

const startsWith = (bytes: Uint8Array, expected: number[], at = 0) => expected.every((byte, index) => bytes[at + index] === byte);
const letters = (text: string) => Array.from(text, (letter) => letter.charCodeAt(0));

/** Walks through a JPEG's parts. `isPlain` is true when it holds a picture and nothing else. */
function readJpeg(bytes: Uint8Array) {
  if (!startsWith(bytes, [0xff, 0xd8])) return null;
  const number = (at: number) => (bytes[at] << 8) | bytes[at + 1];
  let size: { width: number; height: number } | undefined;
  let hasExtras = false;
  let at = 2;
  while (at + 3 < bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1];
    const length = number(at + 2);
    if (marker < 0xc0 || marker === 0xff || (marker >= 0xd0 && marker <= 0xd9) || length < 2) break;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) size = { height: number(at + 5), width: number(at + 7) };
    // Comments and camera data, such as where a photo was taken. Only the basic header, colours and Adobe's marker are part of a plain picture.
    if (marker === 0xfe || (marker >= 0xe0 && marker <= 0xef && ![0xe0, 0xe2, 0xee].includes(marker))) hasExtras = true;
    at += 2 + length;
    if (marker !== 0xda) continue;
    // The picture itself. It runs until the next real marker.
    while (at + 1 < bytes.length && !(bytes[at] === 0xff && bytes[at + 1] !== 0 && !(bytes[at + 1] >= 0xd0 && bytes[at + 1] <= 0xd7))) at++;
  }
  if (!size) return null;
  const endsHere = startsWith(bytes, [0xff, 0xd9], at) && at + 2 === bytes.length;
  return { ...size, isPlain: endsHere && !hasExtras };
}

/** Works out what an image really is and how large it opens. Returns null for anything that isn't a PNG, JPG or WebP. */
export function readImageInfo(bytes: Uint8Array): ImageInfo | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 30) return null;

  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) && startsWith(bytes, letters('IHDR'), 12)) {
    return { type: 'image/png', width: view.getUint32(16), height: view.getUint32(20) };
  }
  const jpeg = readJpeg(bytes);
  if (jpeg) return { type: 'image/jpeg', width: jpeg.width, height: jpeg.height };

  if (startsWith(bytes, letters('RIFF')) && startsWith(bytes, letters('WEBP'), 8)) {
    const type = 'image/webp';
    if (startsWith(bytes, letters('VP8X'), 12)) return { type, width: (view.getUint32(24, true) & 0xffffff) + 1, height: (view.getUint32(26, true) >>> 8) + 1 };
    if (startsWith(bytes, letters('VP8L'), 12) && bytes[20] === 0x2f) {
      const size = view.getUint32(21, true);
      return { type, width: (size & 0x3fff) + 1, height: ((size >>> 14) & 0x3fff) + 1 };
    }
    if (startsWith(bytes, letters('VP8 '), 12) && startsWith(bytes, [0x9d, 0x01, 0x2a], 23)) {
      return { type, width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    }
  }
  return null;
}

/** Checks a chosen file before anything opens it. Returns why it is refused, or null when it may be opened. */
export function uploadProblem(bytes: Uint8Array): string | null {
  if (bytes.length > maxUploadBytes) return 'This image is larger than 10 MB. Choose a smaller one.';
  const info = readImageInfo(bytes);
  if (!info) return 'This is not a real PNG, JPG or WebP image, so it was refused.';
  const { width, height } = info;
  if (width === 0 || height === 0 || width > maxSide || height > maxSide || width * height > maxPixels) return 'This image has too many pixels to open safely. Choose a smaller one.';
  return null;
}

const jpegStart = 'data:image/jpeg;base64,';

/**
 * Checks the redrawn copy before it is kept: a plain JPEG with nothing hidden inside or after it.
 * A backend must do this too, because someone can skip the screens and send it anything.
 */
export function isCleanImage(image: unknown): image is string {
  if (typeof image !== 'string' || !image.startsWith(jpegStart) || image.length > maxCleanBytes * 1.4) return false;
  const base64 = image.slice(jpegStart.length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 !== 0) return false;
  const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
  return bytes.length <= maxCleanBytes && readJpeg(bytes)?.isPlain === true && uploadProblem(bytes) === null;
}
