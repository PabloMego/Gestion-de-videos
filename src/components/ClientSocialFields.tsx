import { Camera, Music2, Play, Radio } from 'lucide-react'
import type { ClientAvatarSource, ClientLinks } from '../../electron/types'
import { Input } from '@/components/ui/input'

export const clientPlatforms = [
  { key: 'youtube', label: 'YouTube', icon: Play, color: 'bg-red-500/10 text-status-danger', placeholder: 'youtube.com/@canal' },
  { key: 'twitch', label: 'Twitch', icon: Radio, color: 'bg-violet-500/10 text-status-violet', placeholder: 'twitch.tv/canal' },
  { key: 'tiktok', label: 'TikTok', icon: Music2, color: 'bg-cyan-500/10 text-cyan-300', placeholder: 'tiktok.com/@perfil' },
  { key: 'instagram', label: 'Instagram', icon: Camera, color: 'bg-pink-500/10 text-pink-300', placeholder: 'instagram.com/perfil' },
] as const

export const emptyClientLinks: ClientLinks = {
  youtube: '',
  twitch: '',
  tiktok: '',
  instagram: '',
  avatarSource: 'auto',
}

interface ClientSocialFieldsProps {
  links: ClientLinks
  onChange: (links: ClientLinks) => void
  disabled?: boolean
}

export function ClientSocialFields({ links, onChange, disabled }: ClientSocialFieldsProps) {
  const available = clientPlatforms.filter(({ key }) => links[key].trim())
  return (
    <fieldset disabled={disabled} className="space-y-3">
      <legend className="mb-2 text-sm font-semibold">Redes sociales <span className="text-xs font-normal text-soft">· opcionales</span></legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {clientPlatforms.map(({ key, label, placeholder }) => (
          <label key={key} className="space-y-1.5 text-xs text-soft">
            {label}
            <Input
              inputMode="url"
              value={links[key]}
              placeholder={placeholder}
              onChange={(event) => {
                const value = event.target.value
                const avatarSource = !value.trim() && links.avatarSource === key ? 'auto' : links.avatarSource
                onChange({ ...links, [key]: value, avatarSource })
              }}
            />
          </label>
        ))}
      </div>
      <label className="block space-y-1.5 text-xs font-medium text-foreground">
        Foto de perfil
        <select
          className="block h-9 w-full rounded-md border border-line/10 bg-surface px-3 text-sm text-foreground"
          value={links.avatarSource}
          onChange={(event) => onChange({ ...links, avatarSource: event.target.value as ClientAvatarSource })}
        >
          <option value="auto">{available[0] ? `Automática · ${available[0].label}` : 'Automática'}</option>
          {available.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
          <option value="initials">Mostrar inicial</option>
        </select>
      </label>
    </fieldset>
  )
}
