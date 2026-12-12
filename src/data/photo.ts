/** Profile photo: shrink on the device, upload to the private "avatars" bucket, show via a short-lived link. */
import { useEffect, useState } from 'react'
import { isDemo } from '../lib/demo'
import { supabase } from '../lib/supabase'
import { currentUserId } from './places'

const BUCKET = 'avatars'
const MAX_SIDE = 512

/** Resize any image the browser can open to a square-ish JPEG of at most 512 px. */
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('That file could not be opened as a picture.'))
      el.src = url
    })
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not prepare the picture.'))), 'image/jpeg', 0.85),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Uploads a new photo and removes the previous one. Returns the new storage path. */
export async function uploadPhoto(file: File, previousPath?: string): Promise<string> {
  const blob = await shrink(file)
  if (isDemo) return `demo:${URL.createObjectURL(blob)}`
  const uid = await currentUserId()
  const path = `${uid}/avatar-${Date.now()}.jpg`
  const { error } = await supabase!.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true })
  if (error) throw error
  if (previousPath && !previousPath.startsWith('demo:')) await supabase!.storage.from(BUCKET).remove([previousPath])
  return path
}

export async function deletePhoto(path?: string): Promise<void> {
  if (!path || path.startsWith('demo:') || isDemo) return
  const { error } = await supabase!.storage.from(BUCKET).remove([path])
  if (error) throw error
}

/** A viewable link for the stored photo (valid for an hour), or null. */
export function usePhotoUrl(path?: string): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    if (!path) {
      setUrl(null)
      return
    }
    if (path.startsWith('demo:')) {
      setUrl(path.slice(5))
      return
    }
    supabase?.storage
      .from(BUCKET)
      .createSignedUrl(path, 3600)
      .then(({ data }) => {
        if (active) setUrl(data?.signedUrl ?? null)
      })
    return () => {
      active = false
    }
  }, [path])
  return url
}
