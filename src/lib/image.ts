/** Размер картинки после уменьшения: длинная сторона не больше max, пропорции сохраняются. */
export function fitSize(w: number, h: number, max = 1024): { width: number; height: number } {
  if (w <= 0 || h <= 0) return { width: 0, height: 0 }
  const k = Math.min(1, max / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }
}

/**
 * Уменьшает фото перед отправкой в ИИ: ~1024 px, JPEG.
 * Перекодирование убирает метаданные (в т.ч. геолокацию из EXIF).
 * Через <img> — так Safari открывает и HEIC из галереи iPhone.
 */
export async function shrinkPhoto(file: Blob, max = 1024, quality = 0.8): Promise<{ base64: string; mimeType: string; previewUrl: string; thumb: string }> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    const { width, height } = fitSize(img.naturalWidth, img.naturalHeight, max)
    if (!width) throw new Error('empty image')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0, width, height)
    const dataUrl = canvas.toDataURL('image/jpeg', quality)
    // Маленькая миниатюра для дневника (сохраняется, только если включено в настройках)
    const t = fitSize(width, height, 256)
    const small = document.createElement('canvas')
    small.width = t.width
    small.height = t.height
    small.getContext('2d')!.drawImage(canvas, 0, 0, t.width, t.height)
    const thumb = small.toDataURL('image/jpeg', 0.7)
    return { base64: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: 'image/jpeg', previewUrl: dataUrl, thumb }
  } finally {
    URL.revokeObjectURL(url)
  }
}
