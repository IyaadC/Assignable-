export interface StitchedImageResult {
  stitchedDataUrl: string;
  width: number;
  height: number;
  shotCount: number;
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode captured image for stitching.'));
    img.src = dataUrl;
  });
}

/**
 * Vertically stitches 1 or more captured screenshot/snip PNG data URLs
 * into a single continuous image for multimodal AI analysis and preview.
 */
export async function stitchImagesVertically(
  dataUrls: string[],
  options: { maxWidth?: number; gapPx?: number } = {},
): Promise<StitchedImageResult> {
  if (dataUrls.length === 0) {
    throw new Error('No screenshots available to stitch.');
  }

  const maxWidth = options.maxWidth ?? 1600;
  const gapPx = options.gapPx ?? 6;

  if (dataUrls.length === 1) {
    const single = await loadImageElement(dataUrls[0]);
    return {
      stitchedDataUrl: dataUrls[0],
      width: single.naturalWidth || single.width,
      height: single.naturalHeight || single.height,
      shotCount: 1,
    };
  }

  const loadedImages = await Promise.all(dataUrls.map(loadImageElement));
  const rawMaxWidth = Math.max(
    ...loadedImages.map((img) => img.naturalWidth || img.width || 1),
  );
  const targetWidth = Math.min(maxWidth, rawMaxWidth);

  const scaledHeights = loadedImages.map((img) => {
    const w = img.naturalWidth || img.width || targetWidth;
    const h = img.naturalHeight || img.height || 1;
    const scale = w > targetWidth ? targetWidth / w : 1;
    return {
      img,
      drawWidth: Math.round(w * scale),
      drawHeight: Math.max(1, Math.round(h * scale)),
    };
  });

  const totalHeight =
    scaledHeights.reduce((sum, item) => sum + item.drawHeight, 0) +
    gapPx * (scaledHeights.length - 1);

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context for stitching.');
  }

  // Subtle dark slate divider band between shots so page boundaries remain crisp
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, targetWidth, totalHeight);

  let yCursor = 0;
  for (let i = 0; i < scaledHeights.length; i++) {
    const { img, drawWidth, drawHeight } = scaledHeights[i];
    const xOffset = Math.max(0, Math.floor((targetWidth - drawWidth) / 2));
    ctx.drawImage(img, xOffset, yCursor, drawWidth, drawHeight);
    yCursor += drawHeight;
    if (i < scaledHeights.length - 1) {
      yCursor += gapPx;
    }
  }

  // Use JPEG when tall to keep multimodal payload fast & compact; PNG otherwise
  const stitchedDataUrl =
    totalHeight > 2800
      ? canvas.toDataURL('image/jpeg', 0.9)
      : canvas.toDataURL('image/png');

  return {
    stitchedDataUrl,
    width: targetWidth,
    height: totalHeight,
    shotCount: loadedImages.length,
  };
}
