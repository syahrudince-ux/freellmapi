import type { MediaModel } from '@/components/media-models'

// Voice families the speech adapters in server/src/services/media.ts accept by
// name. Each family lists its female voices, since an OpenAI-style "voice"
// value means something different on every provider; picking a voice also
// pins the request to a provider of that family so the name is honoured
// instead of being remapped to that provider's default.
export interface VoiceFamily {
  id: 'gemini' | 'kokoro' | 'orpheus' | 'openai'
  label: string
  voices: { value: string; label: string }[]
  matches: (m: Pick<MediaModel, 'platform' | 'modelId'>) => boolean
}

export const VOICE_FAMILIES: VoiceFamily[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    matches: m => m.platform === 'google' || /gemini.*tts/i.test(m.modelId),
    voices: [
      ['Aoede', 'breezy'], ['Kore', 'firm'], ['Leda', 'youthful'], ['Zephyr', 'bright'],
      ['Callirrhoe', 'easy-going'], ['Autonoe', 'bright'], ['Despina', 'smooth'],
      ['Erinome', 'clear'], ['Laomedeia', 'upbeat'], ['Achernar', 'soft'],
      ['Gacrux', 'mature'], ['Pulcherrima', 'forward'], ['Vindemiatrix', 'gentle'],
      ['Sulafat', 'warm'],
    ].map(([value, tone]) => ({ value, label: `${value} · ${tone}` })),
  },
  {
    id: 'kokoro',
    label: 'Kokoro',
    matches: m => /kokoro/i.test(m.modelId),
    voices: [
      ['af_heart', 'Heart (US)'], ['af_bella', 'Bella (US)'], ['af_nicole', 'Nicole (US)'],
      ['af_sarah', 'Sarah (US)'], ['af_sky', 'Sky (US)'], ['bf_emma', 'Emma (UK)'],
      ['bf_isabella', 'Isabella (UK)'],
    ].map(([value, name]) => ({ value, label: `${value} · ${name}` })),
  },
  {
    id: 'orpheus',
    label: 'Orpheus',
    matches: m => /orpheus/i.test(m.modelId),
    voices: ['autumn', 'diana', 'hannah'].map(value => ({ value, label: value })),
  },
  {
    id: 'openai',
    label: 'OpenAI',
    matches: () => true,
    voices: ['nova', 'shimmer', 'coral'].map(value => ({ value, label: value })),
  },
]

// Families a model's providers can actually voice. The OpenAI names are the
// catch-all: every adapter accepts or remaps them, so they only show when no
// provider has a native family of its own.
export function familiesFor(members: Pick<MediaModel, 'platform' | 'modelId'>[]): VoiceFamily[] {
  const native = VOICE_FAMILIES.filter(f => f.id !== 'openai' && members.some(f.matches))
  return native.length ? native : VOICE_FAMILIES.filter(f => f.id === 'openai')
}

// The model id to send for a voice: a provider of the voice's family when one
// exists, so the voice name reaches an adapter that knows it.
export function modelForVoice(members: Pick<MediaModel, 'platform' | 'modelId' | 'enabled'>[], voice: string | undefined): string {
  const usable = members.filter(m => m.enabled)
  const pool = usable.length ? usable : members
  const family = voice ? VOICE_FAMILIES.find(f => f.id !== 'openai' && f.voices.some(v => v.value === voice)) : undefined
  return (family && pool.find(family.matches))?.modelId ?? pool[0]?.modelId ?? 'auto'
}
