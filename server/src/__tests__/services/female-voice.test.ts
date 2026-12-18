import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initDb, getDb } from '../../db/index.js';
import { encrypt } from '../../lib/crypto.js';
import * as guard from '../../lib/url-guard.js';
import { runSpeech } from '../../services/media.js';
import { rimeSpeech } from '../../services/media-rime.js';
import { freeTtsSpeech } from '../../services/media-freetts.js';
import { varositySpeech } from '../../services/media-varosity.js';
import { voiceGatewaySpeech } from '../../services/media-voice-gateways.js';
import { wantsFemaleVoice } from '../../services/media-voice-gender.js';
import { clearAllCooldowns } from '../../services/ratelimit.js';

// Every OpenAI female voice name plus the provider-neutral aliases.
const FEMALE = ['nova', 'shimmer', 'coral', 'marin', 'female', 'Female', 'wanita', 'perempuan'];

function wav(rate = 24000) {
  const out = Buffer.alloc(926);
  out.write('RIFF'); out.writeUInt32LE(out.length - 8, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(out.length - 44, 40);
  return out;
}
const mp3 = () => Buffer.concat([Buffer.from('ID3'), Buffer.alloc(64)]);
function frames() {
  const audio = Buffer.alloc(384);
  for (const offset of [0, 192]) audio.set([0xff, 0xf3, 0x84, 0xc0], offset);
  return audio;
}
function seed(platform: string, model: string, key = `${platform}-test-key`) {
  const db = getDb(), enc = encrypt(key);
  db.prepare("INSERT INTO api_keys (platform,label,encrypted_key,iv,auth_tag,status,enabled) VALUES (?,'test',?,?,?,'healthy',1)").run(platform, enc.encrypted, enc.iv, enc.authTag);
  db.prepare("INSERT INTO media_models (platform,model_id,display_name,modality,priority,enabled) VALUES (?,?,?,'audio',1,1)").run(platform, model, model);
}
const sentBody = (fetch: { mock: { calls: unknown[][] } }, call = 0) => JSON.parse(String((fetch.mock.calls[call][1] as RequestInit).body));

beforeEach(() => { process.env.ENCRYPTION_KEY = '0'.repeat(64); initDb(':memory:'); clearAllCooldowns(Number.MAX_SAFE_INTEGER); });
afterEach(() => { vi.restoreAllMocks(); getDb().close(); });

describe('female voice requests', () => {
  it('recognizes the OpenAI female names and aliases only', () => {
    for (const voice of FEMALE) expect(wantsFemaleVoice(voice)).toBe(true);
    for (const voice of [undefined, '', 'alloy', 'onyx', 'echo', 'troy', 'diana']) expect(wantsFemaleVoice(voice)).toBe(false);
  });

  it.each([['canopylabs/orpheus-v1-english', 'diana'], ['canopylabs/orpheus-arabic-saudi', 'noura']])('Groq %s uses %s', async (model, voice) => {
    seed('groq', model);
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async () => new Response(wav()));
    for (const requested of FEMALE) await runSpeech(model, { input: 'Hi', voice: requested });
    expect(fetch.mock.calls.map((_, i) => sentBody(fetch, i).voice)).toEqual(FEMALE.map(() => voice));
  });

  it('Speechify uses carly', async () => {
    seed('speechify', 'simba-3.0');
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async () => Response.json({ audio_data: Buffer.from('ID3x').toString('base64'), audio_format: 'mp3' }));
    for (const voice of FEMALE) await runSpeech('simba-3.0', { input: 'Hi', voice });
    expect(fetch.mock.calls.map((_, i) => sentBody(fetch, i).voice_id)).toEqual(FEMALE.map(() => 'carly'));
  });

  it('SiliconFlow uses a female CosyVoice speaker', async () => {
    const model = 'FunAudioLLM/CosyVoice2-0.5B'; seed('siliconflow', model);
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async () => new Response(Buffer.from('COSY')));
    for (const voice of FEMALE) await runSpeech(model, { input: 'Hi', voice });
    const voices = fetch.mock.calls.map((_, i) => sentBody(fetch, i).voice.split(':')[1]);
    for (const voice of voices) expect(['anna', 'bella', 'claire', 'diana']).toContain(voice);
  });

  it('Pollinations uses nova or shimmer', async () => {
    seed('pollinations', 'openai-audio', 'sk_test');
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async () => Response.json({ choices: [{ message: { audio: { data: 'SUQz' } } }] }));
    for (const voice of FEMALE) await runSpeech('openai-audio', { input: 'Hi', voice });
    for (let i = 0; i < FEMALE.length; i++) expect(['nova', 'shimmer']).toContain(sentBody(fetch, i).audio.voice);
  });

  it('Gemini uses a female prebuilt voice', async () => {
    seed('google', 'gemini-2.5-flash-preview-tts');
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async () => Response.json({ candidates: [{ content: { parts: [{ inlineData: { data: wav().toString('base64'), mimeType: 'audio/wav' } }] } }] }));
    for (const voice of FEMALE) await runSpeech('gemini-2.5-flash-preview-tts', { input: 'Hi', voice });
    const voices = fetch.mock.calls.map((_, i) => sentBody(fetch, i).generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName);
    for (const voice of voices) expect(['Zephyr', 'Achernar', 'Sulafat', 'Aoede', 'Kore']).toContain(voice);
  });

  it('Mistral uses Jane', async () => {
    seed('mistral', 'voxtral-mini-tts-3-0');
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async () => Response.json({ audio_data: mp3().toString('base64') }));
    for (const voice of FEMALE) await runSpeech('voxtral-mini-tts-3-0', { input: 'Hi', voice });
    expect(fetch.mock.calls.map((_, i) => sentBody(fetch, i).voice_id)).toEqual(FEMALE.map(() => 'gb_jane_neutral'));
  });

  it.each([['aws-polly', 'Joanna'], ['azure-neural', 'en-US-JennyNeural'], ['tts-1', 'nova']])('ElectronHub %s uses %s for aliases', async (model, voice) => {
    seed('electronhub', model);
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async () => new Response(mp3()));
    for (const requested of ['female', 'coral', 'marin']) await runSpeech(model, { input: 'Hi', voice: requested });
    expect(fetch.mock.calls.map((_, i) => sentBody(fetch, i).voice)).toEqual([voice, voice, voice]);
  });

  it.each([['@cf/deepgram/aura-1', 'asteria'], ['@cf/deepgram/aura-2-en', 'luna'], ['@cf/deepgram/aura-2-es', 'celeste']])('Cloudflare %s uses speaker %s', async (model, speaker) => {
    seed('cloudflare', model, 'acct:tok');
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async () => new Response(mp3()));
    await runSpeech(model, { input: 'Hi', voice: 'female' });
    await runSpeech(model, { input: 'Hi', voice: 'alloy' });
    expect(sentBody(fetch, 0)).toEqual({ text: 'Hi', speaker });
    expect(sentBody(fetch, 1)).toEqual({ text: 'Hi' });
  });

  it('OVH English uses its female voice', async () => {
    seed('ovh', 'nvr-tts-en-us');
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async () => new Response(wav()));
    await runSpeech('nvr-tts-en-us', { input: 'Hi', voice: 'nova' });
    expect(sentBody(fetch).voice_name).toBe('English-US.Female-1');
  });

  it('custom endpoints receive nova for an alias and the caller value otherwise', async () => {
    const enc = encrypt('custom-key');
    const keyId = Number(getDb().prepare("INSERT INTO api_keys (platform,label,encrypted_key,iv,auth_tag,status,enabled,base_url) VALUES ('custom','test',?,?,?,'healthy',1,'http://127.0.0.1:8383/v1')").run(enc.encrypted, enc.iv, enc.authTag).lastInsertRowid);
    getDb().prepare("INSERT INTO media_models (platform,model_id,display_name,modality,priority,enabled,quota_label,key_id) VALUES ('custom','my-tts','my-tts','audio',1,1,'',?)").run(keyId);
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async () => new Response(mp3(), { headers: { 'content-type': 'audio/mpeg' } }));
    await runSpeech('my-tts', { input: 'Hi', voice: 'female' });
    await runSpeech('my-tts', { input: 'Hi', voice: 'coral' });
    expect([sentBody(fetch, 0).voice, sentBody(fetch, 1).voice]).toEqual(['nova', 'coral']);
  });

  it.each([['coda', 'celeste'], ['mistv3', 'cove']])('Rime %s uses %s', async (model, speaker) => {
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async () => new Response(wav()));
    for (const voice of FEMALE) await rimeSpeech(model, 'rime-key', { input: 'Hi', voice });
    expect(fetch.mock.calls.map((_, i) => sentBody(fetch, i).speaker)).toEqual(FEMALE.map(() => speaker));
  });

  it.each([['typecast', 'ssfm-v30', 'tc_6045d56d5f9ae03ac175cf73'], ['cartesia', 'sonic-3', '9626c31c-bec5-4cca-baa8-f8ba9e84c8bc']] as const)('%s uses a female stock voice', async (platform, model, voice) => {
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async () => new Response(wav(44100)));
    for (const requested of FEMALE) await voiceGatewaySpeech(platform, model, 'key', { input: 'Hi', voice: requested });
    const field = platform === 'typecast' ? 'voice_id' : 'voice';
    expect(fetch.mock.calls.map((_, i) => sentBody(fetch, i)[field])).toEqual(FEMALE.map(() => voice));
  });

  it('FreeTTS uses Jenny', async () => {
    const fetch = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(Response.json({ file_id: '009e7e47-4b99-418a-b726-6da76acd7af9', voice: 'en-US-JennyNeural', format: 'mp3', downgraded: false, watermark: 'end' }))
      .mockResolvedValueOnce(new Response(frames()));
    await freeTtsSpeech('neural-tts', 'synthetic-key', { input: 'Hi', voice: 'female' });
    expect(sentBody(fetch).voice).toBe('en-US-JennyNeural');
  });

  it('Varosity openai-tts-1 sends nova for names it does not know', async () => {
    vi.spyOn(guard, 'assessProviderUrl').mockResolvedValue({ allowed: true });
    const audioUrl = 'https://nkluppgbrrxbfkaktnks.supabase.co/storage/v1/object/public/varosity-audio/test/audio.mp3';
    const fetch = vi.spyOn(global, 'fetch').mockImplementation(async (url) => String(url).includes('/v1/tts')
      ? Response.json({ ok: true, modelId: 'openai-tts-1', audioUrl })
      : new Response(mp3()));
    for (const voice of ['female', 'coral', 'shimmer']) await varositySpeech('openai-tts-1', 'key', { input: 'Hi', voice });
    const ttsCalls = fetch.mock.calls.filter(call => String(call[0]).includes('/v1/tts'));
    expect(ttsCalls.map(call => JSON.parse(String((call[1] as RequestInit).body)).voiceId)).toEqual(['nova', 'nova', 'shimmer']);
  });
});
