"use client";

const SOUND_PREF_KEY = "dp_notification_sound_enabled";
const CHIME_DEDUPE_WINDOW_MS = 1800;

export type NotificationSoundVariant = "default" | "low_stock";

export const NOTIFICATION_SOUND_FILES = {
  default: "/sounds/notif-default.wav",
  low_stock: "/sounds/notif-low-stock.wav",
} as const;

let sharedAudioCtx: AudioContext | null = null;
let sharedOutputNode: AudioNode | null = null;
const audioElements: Partial<
  Record<NotificationSoundVariant, HTMLAudioElement>
> = {};
let lastPlayedAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtor) return null;

  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtor();
      sharedOutputNode = null;
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function getOutputNode(ctx: AudioContext): AudioNode {
  if (sharedOutputNode && sharedAudioCtx === ctx) {
    return sharedOutputNode;
  }

  if (typeof ctx.createDynamicsCompressor !== "function") {
    sharedOutputNode = ctx.destination;
    return sharedOutputNode;
  }

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-6, ctx.currentTime);
  compressor.knee.setValueAtTime(12, ctx.currentTime);
  compressor.ratio.setValueAtTime(6, ctx.currentTime);
  compressor.attack.setValueAtTime(0.003, ctx.currentTime);
  compressor.release.setValueAtTime(0.12, ctx.currentTime);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.92, ctx.currentTime);

  compressor.connect(masterGain);
  masterGain.connect(ctx.destination);

  sharedOutputNode = compressor;
  return compressor;
}

export function isNotificationSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const saved = window.localStorage.getItem(SOUND_PREF_KEY);
    if (saved === "0" || saved === "false") return false;
    return true;
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? "1" : "0");
    window.dispatchEvent(
      new CustomEvent("vk:notification-sound-changed", { detail: { enabled } })
    );
  } catch {
    // Abaikan bila storage tidak tersedia
  }
}

function scheduleTone(
  ctx: AudioContext,
  destination: AudioNode,
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number
) {
  const startTime = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const sparkle = ctx.createOscillator();
  const gain = ctx.createGain();
  const overtoneGain = ctx.createGain();
  const sparkleGain = ctx.createGain();

  // Nada utama jelas bergaya chime kaca/marimba pada volume notifikasi standar
  osc.type = "sine";
  osc.frequency.setValueAtTime(frequency, startTime);

  overtone.type = "triangle";
  overtone.frequency.setValueAtTime(frequency * 2, startTime);
  overtoneGain.gain.setValueAtTime(0.32, startTime);

  sparkle.type = "sine";
  sparkle.frequency.setValueAtTime(frequency * 3, startTime);
  sparkleGain.gain.setValueAtTime(0.14, startTime);
  sparkleGain.gain.exponentialRampToValueAtTime(
    0.0001,
    startTime + durationSec * 0.45
  );

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
  gain.gain.linearRampToValueAtTime(peakGain * 0.72, startTime + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  overtone.connect(overtoneGain);
  overtoneGain.connect(gain);
  sparkle.connect(sparkleGain);
  sparkleGain.connect(gain);
  gain.connect(destination);

  osc.start(startTime);
  overtone.start(startTime);
  sparkle.start(startTime);
  osc.stop(startTime + durationSec + 0.04);
  overtone.stop(startTime + durationSec + 0.04);
  sparkle.stop(startTime + durationSec + 0.04);
}

function triggerChime(
  ctx: AudioContext,
  variant: NotificationSoundVariant
): void {
  const destination = getOutputNode(ctx);
  if (variant === "low_stock") {
    scheduleTone(ctx, destination, 587.33, 0, 0.26, 0.65); // D5
    scheduleTone(ctx, destination, 739.99, 0.13, 0.26, 0.68); // F#5
    scheduleTone(ctx, destination, 880.0, 0.26, 0.46, 0.78); // A5
  } else {
    scheduleTone(ctx, destination, 659.25, 0, 0.38, 0.68); // E5
    scheduleTone(ctx, destination, 987.77, 0.13, 0.52, 0.78); // B5
  }
}

function getAudioElement(
  variant: NotificationSoundVariant
): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  const AudioCtor =
    (window as unknown as { Audio?: typeof Audio }).Audio ??
    (typeof Audio !== "undefined" ? Audio : undefined);
  if (typeof AudioCtor !== "function") return null;

  try {
    let el = audioElements[variant];
    if (!el) {
      el = new AudioCtor(NOTIFICATION_SOUND_FILES[variant]);
      el.preload = "auto";
      audioElements[variant] = el;
    }
    return el;
  } catch {
    return null;
  }
}

function playWebAudioFallback(variant: NotificationSoundVariant): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === "suspended") {
      ctx
        .resume()
        .then(() => {
          triggerChime(ctx, variant);
        })
        .catch(() => {
          // Abaikan bila autoplay masih diblokir browser
        });
      return true;
    }

    triggerChime(ctx, variant);
    return true;
  } catch {
    return false;
  }
}

/**
 * Membuka kunci AudioContext dan melakukan preload file WAV notifikasi pada interaksi pertama user
 * agar suara asli program selalu siap putar saat push masuk ketika aplikasi aktif.
 */
export function primeNotificationAudio(): void {
  if (typeof window === "undefined") return;

  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    void ctx.resume().catch(() => {
      // Abaikan bila browser belum mengizinkan resume
    });
  }

  for (const variant of ["default", "low_stock"] as const) {
    const el = getAudioElement(variant);
    if (el && typeof el.load === "function") {
      try {
        el.load();
      } catch {
        // Abaikan bila preload gagal
      }
    }
  }
}

/**
 * Memutar ring chime khas 4Dimensi Properti (file WAV resmi dengan fallback Web Audio API).
 * - default: dua nada harmonis jernih E5 -> B5 (~520ms)
 * - low_stock: tiga ketuk hangat tegas D5 -> F#5 -> A5
 */
export function playNotificationChime(
  variant: NotificationSoundVariant = "default",
  ignorePreference = false
): boolean {
  if (!ignorePreference && !isNotificationSoundEnabled()) {
    return false;
  }

  const now = Date.now();
  if (!ignorePreference && lastPlayedAt > 0 && now - lastPlayedAt < CHIME_DEDUPE_WINDOW_MS) {
    return false;
  }
  lastPlayedAt = now;

  const audioEl = getAudioElement(variant);
  if (audioEl) {
    try {
      audioEl.volume = 1;
      audioEl.currentTime = 0;
      const playResult = audioEl.play();
      if (playResult && typeof playResult.catch === "function") {
        void playResult.catch(() => {
          playWebAudioFallback(variant);
        });
      }
      return true;
    } catch {
      return playWebAudioFallback(variant);
    }
  }

  return playWebAudioFallback(variant);
}
