export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  sizeBytes: number;
  width: number;
  height: number;
  capturedAt: string;
}

const MAX_BYTES = 40 * 1024; // 40 KB
const MAX_DIMENSION = 540; // antara 480-560px

function loadImageFromBlob(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gagal membaca gambar dari kamera.'));
    };
    img.src = url;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal mengompresi foto ke format JPEG.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca hasil kompresi foto.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca hasil kompresi foto.'));
    reader.readAsDataURL(blob);
  });
}

export async function compressPrayerPhoto(input: Blob): Promise<CompressedImageResult> {
  const img = await loadImageFromBlob(input);
  const longestSide = Math.max(img.width, img.height);
  const scale = longestSide > MAX_DIMENSION ? MAX_DIMENSION / longestSide : 1;

  let targetWidth = Math.max(1, Math.round(img.width * scale));
  let targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Peramban tidak mendukung kanvas untuk kompresi foto.');
  }

  const qualities = [0.6, 0.5, 0.42, 0.34, 0.26, 0.2];
  let bestBlob: Blob | null = null;

  for (let pass = 0; pass < 2; pass++) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    for (const q of qualities) {
      const candidate = await canvasToJpegBlob(canvas, q);
      bestBlob = candidate;
      if (candidate.size <= MAX_BYTES) {
        const dataUrl = await blobToDataUrl(candidate);
        return {
          blob: candidate,
          dataUrl,
          sizeBytes: candidate.size,
          width: targetWidth,
          height: targetHeight,
          capturedAt: new Date().toISOString(),
        };
      }
    }

    // Jika masih > 40 KB, turunkan dimensi ke 480px pada pass kedua
    targetWidth = Math.max(1, Math.round((targetWidth * 480) / Math.max(targetWidth, targetHeight)));
    targetHeight = Math.max(
      1,
      Math.round((targetHeight * 480) / Math.max(targetWidth, targetHeight))
    );
  }

  if (!bestBlob) {
    throw new Error('Gagal memproses foto.');
  }

  const dataUrl = await blobToDataUrl(bestBlob);
  return {
    blob: bestBlob,
    dataUrl,
    sizeBytes: bestBlob.size,
    width: targetWidth,
    height: targetHeight,
    capturedAt: new Date().toISOString(),
  };
}
