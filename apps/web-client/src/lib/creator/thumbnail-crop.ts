export const THUMBNAIL_WIDTH = 1280;
export const THUMBNAIL_HEIGHT = 720;

/** Crop coordinates are in source pixels; the sliders position the crop, not the image. */
export function thumbnailCrop(width: number, height: number, zoom = 1, x = 50, y = 50, aspectRatio = 16 / 9) {
  if (![width, height, zoom, x, y, aspectRatio].every(Number.isFinite) || width <= 0 || height <= 0 || zoom < 1 || aspectRatio <= 0) {
    throw new Error('Kích thước hoặc vùng cắt ảnh không hợp lệ.');
  }
  const cropWidth = Math.min(width, height * aspectRatio) / zoom;
  const cropHeight = cropWidth / aspectRatio;
  return {
    x: (width - cropWidth) * Math.min(100, Math.max(0, x)) / 100,
    y: (height - cropHeight) * Math.min(100, Math.max(0, y)) / 100,
    width: cropWidth,
    height: cropHeight,
    sufficient: cropWidth >= 640 && cropHeight >= 640 / aspectRatio,
  };
}
