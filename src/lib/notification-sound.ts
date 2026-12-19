"use client";

const SOUND_PREF_KEY = "dp_notification_sound_enabled";

let sharedAudioCtx: AudioContext | null = null;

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
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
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
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number
) {
  const startTime = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();
  const overtoneGain = ctx.createGain();

  // Nada utama lembut bergaya kaca/marimba arsitektural
  osc.type = "sine";
  osc.frequency.setValueAtTime(frequency, startTime);

  overtone.type = "triangle";
  overtone.frequency.setValueAtTime(frequency * 2, startTime);
  overtoneGain.gain.setValueAtTime(0.14, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  overtone.connect(overtoneGain);
  overtoneGain.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  overtone.start(startTime);
  osc.stop(startTime + durationSec + 0.04);
  overtone.stop(startTime + durationSec + 0.04);
}

/**
 * Memutar ring chime khas 4Dimensi Properti menggunakan Web Audio API.
 * - default: dua nada harmonis lembut E5 -> B5 (~480ms)
 * - low_stock: tiga ketuk hangat singkat D5 -> F#5 -> A5
 */
export function playNotificationChime(
  variant: "default" | "low_stock" = "default",
  ignorePreference = false
): boolean {
  if (!ignorePreference && !isNotificationSoundEnabled()) {
    return false;
  }

  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (variant === "low_stock") {
      scheduleTone(ctx, 587.33, 0, 0.24, 0.14); // D5
      scheduleTone(ctx, 739.99, 0.14, 0.24, 0.13); // F#5
      scheduleTone(ctx, 880.0, 0.28, 0.42, 0.15); // A5
    } else {
      scheduleTone(ctx, 659.25, 0, 0.34, 0.15); // E5
      scheduleTone(ctx, 987.77, 0.13, 0.48, 0.16); // B5
    }
    return true;
  } catch {
    return false;
  }
}
