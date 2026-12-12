import { usePhotoUrl } from '../data/photo'
import { Icon } from './ui'

/** The user's photo if they have added one, otherwise their initials, otherwise a person icon. */
export function Avatar({ path, name, size = 40 }: { path?: string; name?: string; size?: number }) {
  const url = usePhotoUrl(path)
  const initials = (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-card bg-highlight font-bold text-brand shadow-sm"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : initials ? (
        initials
      ) : (
        <Icon name="person" style={{ fontSize: size * 0.55 }} />
      )}
    </span>
  )
}
