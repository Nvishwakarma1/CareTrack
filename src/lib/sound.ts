import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

let audioCtx: AudioContext | null = null;
let soundEnabledRef = true;
let hapticsEnabledRef = true;

export function configureFeedback(soundEnabled: boolean, hapticsEnabled: boolean) {
  soundEnabledRef = soundEnabled;
  hapticsEnabledRef = hapticsEnabled;
}

function getContext(): AudioContext | null {
  if (!soundEnabledRef) return null;
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  volume = 0.08,
  delaySec = 0,
  freqEnd?: number
) {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Audio playback can fail silently in restricted environments
  }
}

async function triggerHaptic(kind: 'light' | 'medium' | 'success' | 'error') {
  if (!hapticsEnabledRef) return;
  try {
    if (Capacitor.isNativePlatform()) {
      if (kind === 'light') {
        await Haptics.impact({ style: ImpactStyle.Light });
      } else if (kind === 'medium') {
        await Haptics.impact({ style: ImpactStyle.Medium });
      } else if (kind === 'success') {
        await Haptics.notification({ type: NotificationType.Success });
      } else {
        await Haptics.notification({ type: NotificationType.Warning });
      }
    } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      if (kind === 'light') navigator.vibrate(12);
      else if (kind === 'medium') navigator.vibrate(24);
      else if (kind === 'success') navigator.vibrate([18, 40, 28]);
      else navigator.vibrate([45, 30, 45]);
    }
  } catch {
    // Ignore unsupported vibration APIs
  }
}

export const sfx = {
  unlockAudio() {
    if (soundEnabledRef) {
      getContext();
    }
  },
  tap() {
    playTone(540, 0.055, 'triangle', 0.06, 0, 620);
    void triggerHaptic('light');
  },
  flip() {
    playTone(360, 0.06, 'sine', 0.055, 0, 520);
    void triggerHaptic('light');
  },
  match() {
    playTone(523.25, 0.09, 'sine', 0.075, 0);
    playTone(659.25, 0.14, 'sine', 0.08, 0.07);
    void triggerHaptic('success');
  },
  wrong() {
    playTone(170, 0.14, 'triangle', 0.09, 0, 105);
    void triggerHaptic('error');
  },
  tick(urgent = false) {
    playTone(urgent ? 880 : 660, 0.045, 'square', urgent ? 0.032 : 0.02);
  },
  levelUp() {
    playTone(523.25, 0.11, 'triangle', 0.075, 0);
    playTone(659.25, 0.11, 'triangle', 0.075, 0.09);
    playTone(783.99, 0.12, 'triangle', 0.08, 0.18);
    playTone(1046.5, 0.28, 'sine', 0.085, 0.27);
    void triggerHaptic('success');
  },
  water() {
    playTone(420, 0.08, 'sine', 0.065, 0, 690);
    playTone(620, 0.09, 'sine', 0.05, 0.07, 860);
    void triggerHaptic('light');
  },
  confirm() {
    playTone(587.33, 0.08, 'sine', 0.065, 0);
    playTone(880, 0.12, 'sine', 0.06, 0.06);
    void triggerHaptic('medium');
  },
};
