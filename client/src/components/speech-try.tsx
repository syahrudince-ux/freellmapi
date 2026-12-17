import { useEffect, useMemo, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Loader2, Play } from 'lucide-react'
import { useI18n } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { MediaModel } from '@/components/media-models'
import { familiesFor, modelForVoice } from '@/lib/speech-voices'

const DEFAULT_VOICE = '__default__'

// "Try it" card for a text-to-speech model: pick a voice, type a line, and
// play what POST /v1/audio/speech returns. Uses the unified key, the same way
// the chat playground and dictation call /v1 from the dashboard.
export function SpeechTry({ members, apiKey, onVoiceChange }: {
  members: MediaModel[]
  apiKey?: string
  onVoiceChange?: (voice: string | undefined, model: string) => void
}) {
  const { t } = useI18n()
  const families = useMemo(() => familiesFor(members), [members])
  const [voice, setVoice] = useState<string>(families[0]?.voices[0]?.value ?? DEFAULT_VOICE)
  const [text, setText] = useState('')
  const [audioUrl, setAudioUrl] = useState<string | null>(null)

  const selected = voice === DEFAULT_VOICE ? undefined : voice
  const model = modelForVoice(members, selected)

  useEffect(() => { onVoiceChange?.(selected, model) }, [selected, model, onVoiceChange])
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl) }, [audioUrl])

  const run = useMutation({
    mutationFn: async () => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`
      const base = import.meta.env.BASE_URL.replace(/\/$/, '')
      const res = await fetch(`${base}/v1/audio/speech`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ model, input: text.trim() || t('speech.samplePlaceholder'), ...(selected ? { voice: selected } : {}) }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => null) as { error?: { message?: string } } | null
        throw new Error(body?.error?.message || `HTTP ${res.status}`)
      }
      return URL.createObjectURL(await res.blob())
    },
    onSuccess: url => setAudioUrl(url),
  })

  const items = [
    { value: DEFAULT_VOICE, label: t('speech.defaultVoice') },
    ...families.flatMap(f => f.voices),
  ]

  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <div>
        <h2 className="text-sm font-medium">{t('speech.tryHeading')}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{t('speech.tryHint')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">{t('speech.voice')}</span>
        <Select value={voice} onValueChange={v => setVoice(String(v))} items={items}>
          <SelectTrigger className="w-[240px]" aria-label={t('speech.voice')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={DEFAULT_VOICE} label={t('speech.defaultVoice')}>{t('speech.defaultVoice')}</SelectItem>
            {families.map(f => (
              <SelectGroup key={f.id}>
                <SelectLabel>{f.label}</SelectLabel>
                {f.voices.map(v => (
                  <SelectItem key={v.value} value={v.value} label={v.label}>{v.label}</SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Textarea
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder={t('speech.samplePlaceholder')}
        aria-label={t('speech.tryHeading')}
        maxLength={1000}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => run.mutate()} disabled={run.isPending}>
          {run.isPending ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
          {run.isPending ? t('speech.generating') : t('speech.generate')}
        </Button>
        {audioUrl && <audio controls autoPlay src={audioUrl} className="h-9" />}
      </div>
      {run.error && <p className="text-xs text-destructive">{(run.error as Error).message}</p>}
    </div>
  )
}
