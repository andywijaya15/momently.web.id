import type { MusicTheme } from "../types";

const GAMELAN_PELOG = [293.66, 311.13, 369.99, 440.0, 466.16, 587.33, 466.16, 440.0, 369.99, 311.13];
const ROMANTIS_CANON = [523.25, 493.88, 440.0, 392.0, 349.23, 329.63, 349.23, 392.0, 523.25, 659.25];

export class MusicBoxController {
  private ctx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private noteIndex = 0;
  public isPlaying = false;

  public start(theme: MusicTheme, customUrl?: string | null): void {
    this.stop();
    this.isPlaying = true;

    if (theme === "custom" && customUrl && typeof Audio !== "undefined") {
      try {
        this.audioEl = new Audio(customUrl);
        this.audioEl.loop = true;
        this.audioEl.volume = 0.5;
        this.audioEl.play().catch(() => {});
        return;
      } catch {
        // Fallback to synth
      }
    }

    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.ctx) this.ctx = new AudioCtx();
      const notes = theme === "romantis" ? ROMANTIS_CANON : GAMELAN_PELOG;
      this.timer = setInterval(() => {
        if (!this.ctx || !this.isPlaying) return;
        const freq = notes[this.noteIndex % notes.length];
        this.noteIndex++;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = theme === "gamelan" ? "sine" : "triangle";
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        gain.gain.setValueAtTime(0.05, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.42);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.44);
      }, 420);
    } catch {
      // Ignore autoplay errors in headless test environments
    }
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl = null;
    }
  }

  public toggle(theme: MusicTheme, customUrl?: string | null): boolean {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    this.start(theme, customUrl);
    return true;
  }
}

export const sharedMusicBox = new MusicBoxController();
