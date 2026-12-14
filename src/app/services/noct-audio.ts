import {isPlatformBrowser} from '@angular/common';
import {inject, Injectable, PLATFORM_ID, signal} from '@angular/core';
import {DEFAULT_VOICE_STYLE, sanitizeTtsText} from '../utils/noct-logic';
import {NoctApi} from './noct-api';

@Injectable({providedIn: 'root'})
export class NoctAudio {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly api = inject(NoctApi);

  readonly isSpeaking = signal(false);

  private currentAudio: HTMLAudioElement | null = null;
  private currentObjectUrl: string | null = null;
  private beepCtx: AudioContext | null = null;
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private speakSeq = 0;

  playCyberBeep(): void {
    if (!this.isBrowser) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext?: typeof AudioContext})
          .webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.beepCtx || this.beepCtx.state === 'closed') {
        this.beepCtx = new AudioCtx();
      }
      const ctx = this.beepCtx;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1840, ctx.currentTime + 0.085);

      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
    } catch {
      // Ignore browser autoplay blocks
    }
  }

  private base64ToBlobUrl(base64: string, mimeType: string): string {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], {type: mimeType || 'audio/wav'});
    return URL.createObjectURL(blob);
  }

  private revokeObjectUrl(): void {
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
  }

  async speakPersona(
    text: string,
    voiceStyle = DEFAULT_VOICE_STYLE,
    voiceName = 'Puck',
    specialKey88 = false,
  ): Promise<{usedGeminiTts: boolean; error?: string}> {
    if (!this.isBrowser) return {usedGeminiTts: false};
    const cleanText = sanitizeTtsText(text);
    if (!cleanText) return {usedGeminiTts: false};

    this.stopSpeaking();
    const seq = ++this.speakSeq;
    this.isSpeaking.set(true);
    this.playCyberBeep();

    try {
      const tts = await this.api.synthesizeSpeech({
        text: cleanText,
        voiceStyle: voiceStyle.trim() || DEFAULT_VOICE_STYLE,
        voiceName,
        specialKey88,
      });

      if (seq !== this.speakSeq) {
        return {usedGeminiTts: false};
      }

      const objectUrl = this.base64ToBlobUrl(tts.audioBase64, tts.mimeType);
      this.currentObjectUrl = objectUrl;
      const audio = new Audio(objectUrl);
      this.currentAudio = audio;

      return await new Promise((resolve) => {
        let settled = false;
        const finish = (usedGeminiTts: boolean, error?: string) => {
          if (settled) return;
          settled = true;
          if (seq === this.speakSeq) {
            this.currentAudio = null;
            this.revokeObjectUrl();
            if (usedGeminiTts) {
              this.isSpeaking.set(false);
            }
          }
          resolve({usedGeminiTts, ...(error ? {error} : {})});
        };

        audio.onended = () => finish(true);
        audio.onerror = () => {
          if (seq === this.speakSeq) {
            this.speakBrowserFallback(cleanText, seq);
          }
          finish(false, 'Erro ao reproduzir áudio WAV.');
        };
        void audio.play().catch(() => {
          if (seq === this.speakSeq) {
            this.speakBrowserFallback(cleanText, seq);
          }
          finish(false, 'Reprodução bloqueada pelo navegador.');
        });
      });
    } catch (err) {
      if (seq !== this.speakSeq) {
        return {usedGeminiTts: false};
      }
      this.speakBrowserFallback(cleanText, seq);
      return {
        usedGeminiTts: false,
        error: err instanceof Error ? err.message : undefined,
      };
    }
  }

  speakCyber(text: string): void {
    void this.speakPersona(text);
  }

  private speakBrowserFallback(cleanText: string, seq: number): void {
    if (!this.isBrowser || !('speechSynthesis' in window)) {
      this.isSpeaking.set(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = 'pt-BR';
      utter.pitch = 1.05;
      utter.rate = 1.12;

      const voices = window.speechSynthesis.getVoices();
      const ptVoice = voices.find(
        (v) =>
          v.lang.toLowerCase().includes('pt-br') ||
          v.lang.toLowerCase().includes('pt'),
      );
      if (ptVoice) utter.voice = ptVoice;

      const clearSafety = () => {
        if (this.fallbackTimer) {
          clearTimeout(this.fallbackTimer);
          this.fallbackTimer = null;
        }
      };

      utter.onend = () => {
        clearSafety();
        if (seq === this.speakSeq) this.isSpeaking.set(false);
      };
      utter.onerror = () => {
        clearSafety();
        if (seq === this.speakSeq) this.isSpeaking.set(false);
      };

      const maxMs = Math.min(35000, Math.max(4000, cleanText.length * 90));
      clearSafety();
      this.fallbackTimer = setTimeout(() => {
        if (seq === this.speakSeq) this.isSpeaking.set(false);
      }, maxMs);

      window.speechSynthesis.speak(utter);
    } catch {
      this.isSpeaking.set(false);
    }
  }

  stopSpeaking(): void {
    if (!this.isBrowser) return;
    this.speakSeq++;
    this.isSpeaking.set(false);
    if (this.fallbackTimer) {
      clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio = null;
    }
    this.revokeObjectUrl();
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }
}

export function float32ToPcm16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}
