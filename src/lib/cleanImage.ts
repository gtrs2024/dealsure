import { isCleanImage, maxUploadBytes, readImageInfo, uploadProblem } from '../../shared/images';

/** Sharp enough to read a phone screenshot, also a long one. */
const keptPixels = 3_000_000;
const keptSide = 8_000;

/**
 * Turns a chosen file into a safe picture, or explains why it can't.
 * The original is never kept or sent. Its pixels are drawn onto an empty canvas and saved as a new JPG,
 * so code, extra files and camera data hidden in the original are left behind.
 */
export async function cleanImage(file: File): Promise<string> {
  if (file.size > maxUploadBytes) throw new Error('This image is larger than 10 MB. Choose a smaller one.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const problem = uploadProblem(bytes);
  if (problem) throw new Error(problem);

  // Opened as what it really is, whatever its name says.
  const picture = await createImageBitmap(new Blob([bytes], { type: readImageInfo(bytes)!.type })).catch(() => {
    throw new Error('This image is damaged and could not be opened. Try another one.');
  });
  const { width, height } = picture;
  const scale = Math.min(1, Math.sqrt(keptPixels / (width * height)), keptSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d')!;
  // A JPG can't be see-through.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  // A very detailed picture is saved a little less sharply, until it is small enough to send.
  for (const quality of [0.85, 0.7, 0.5]) {
    const image = canvas.toDataURL('image/jpeg', quality);
    if (isCleanImage(image)) return image;
  }
  throw new Error('This image is too detailed to send. Try a smaller part of the screen.');
}
