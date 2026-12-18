// OpenAI's own catalogue describes nova, shimmer, coral and marin as female
// voices. Native TTS providers have unrelated vocabularies, so each adapter
// translates these names (and the plain aliases below) into one of its own
// female voices instead of falling back to a male default.
export const OPENAI_FEMALE_VOICES = new Set(['nova', 'shimmer', 'coral', 'marin']);

// Provider-neutral aliases: `voice: "female"` asks for a female voice on
// whichever provider serves the request. `wanita` and `perempuan` are the
// Indonesian words for woman.
export const FEMALE_VOICE_ALIASES = new Set(['female', 'woman', 'wanita', 'perempuan']);

function normalized(voice?: string): string | undefined {
  return voice?.trim().toLowerCase() || undefined;
}

/** True for the gateway's own gender aliases (not an OpenAI voice name). */
export function isFemaleVoiceAlias(voice?: string): boolean {
  const value = normalized(voice);
  return !!value && FEMALE_VOICE_ALIASES.has(value);
}

/** True when the caller asked for a female voice by OpenAI name or alias. */
export function wantsFemaleVoice(voice?: string): boolean {
  const value = normalized(voice);
  return !!value && (OPENAI_FEMALE_VOICES.has(value) || FEMALE_VOICE_ALIASES.has(value));
}
