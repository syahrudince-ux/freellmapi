import { describe, expect, it } from 'vitest'
import { familiesFor, modelForVoice } from './speech-voices'

const gemini = { platform: 'google', modelId: 'gemini-2.5-flash-preview-tts', enabled: true }
const kokoro = { platform: 'freeai', modelId: 'kokoro', enabled: true }
const pollinations = { platform: 'pollinations', modelId: 'openai-audio', enabled: true }

describe('speech voice picker', () => {
  it('offers each provider family its own female voices', () => {
    const ids = familiesFor([gemini, kokoro]).map(f => f.id)
    expect(ids).toEqual(['gemini', 'kokoro'])
    const voices = familiesFor([gemini, kokoro]).flatMap(f => f.voices.map(v => v.value))
    expect(voices).toEqual(expect.arrayContaining(['Aoede', 'Kore', 'Leda', 'af_heart']))
  })

  it('falls back to the OpenAI names when no native family matches', () => {
    expect(familiesFor([pollinations]).map(f => f.id)).toEqual(['openai'])
  })

  it('pins the request to a provider that knows the chosen voice', () => {
    expect(modelForVoice([gemini, kokoro], 'af_heart')).toBe('kokoro')
    expect(modelForVoice([kokoro, gemini], 'Aoede')).toBe('gemini-2.5-flash-preview-tts')
    expect(modelForVoice([kokoro, gemini], undefined)).toBe('kokoro')
    expect(modelForVoice([{ ...gemini, enabled: false }, kokoro], 'Kore')).toBe('kokoro')
  })
})
