export const THUMBNAIL_WIDTH = 1280;
export const THUMBNAIL_HEIGHT = 720;

/** Crop coordinates are in source pixels; the sliders position the crop, not the image. */
export function thumbnailCrop(width: number, height: number, zoom = 1, x = 50, y = 50) {
  if (![width, height, zoom, x, y].every(Number.isFinite) || width <= 0 || height <= 0 || zoom < 1) {
    throw new Error('Kích thước hoặc vùng cắt ảnh không hợp lệ.');
  }
  const cropWidth = Math.min(width, height * 16 / 9) / zoom;
  const cropHeight = cropWidth * 9 / 16;
  return {
    x: (width - cropWidth) * Math.min(100, Math.max(0, x)) / 100,
    y: (height - cropHeight) * Math.min(100, Math.max(0, y)) / 100,
    width: cropWidth,
    height: cropHeight,
    sufficient: cropWidth >= 640 && cropHeight >= 360,
  };
}
