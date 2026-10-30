// Client-side image downscaling before upload. Phone photos arrive at
// 3–8 MB; re-encoding to JPEG at a sane size cuts storage and egress ~10x
// with no visible loss at the sizes the app displays them.
//
// Best effort: any decode/encode failure (e.g. HEIC outside Safari) returns
// the original file so the upload still goes through.

export const PHOTO_MAX_EDGE  = 1600
export const AVATAR_MAX_EDGE = 512

export async function compressImage(
  file: File,
  maxEdge: number = PHOTO_MAX_EDGE,
  quality = 0.8
): Promise<File> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/') || file.type === 'image/gif') {
    return file
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    // <img> decoding applies EXIF orientation in all current browsers, so the
    // canvas gets the photo the right way up.
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('decode failed'))
      el.src = objectUrl
    })

    const scale  = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight))
    const width  = Math.round(img.naturalWidth * scale)
    const height = Math.round(img.naturalHeight * scale)

    const canvas = document.createElement('canvas')
    canvas.width  = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    // JPEG has no alpha — paint white so transparent PNGs don't turn black
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob || blob.size >= file.size) return file

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo'
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() })
  } catch {
    return file
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
