import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface FakeParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
}

interface FakeGainNode {
  gain: FakeParam;
  connect: ReturnType<typeof vi.fn>;
}

interface FakeOscillatorNode {
  type: string;
  frequency: FakeParam;
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface FakeCompressorNode {
  threshold: FakeParam;
  knee: FakeParam;
  ratio: FakeParam;
  attack: FakeParam;
  release: FakeParam;
  connect: ReturnType<typeof vi.fn>;
}

function createFakeParam(initial = 0): FakeParam {
  return {
    value: initial,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
}

function createFakeAudioContext(initialState: AudioContextState = "running") {
  const destination = { kind: "destination" };
  const oscillators: FakeOscillatorNode[] = [];
  const gains: FakeGainNode[] = [];
  const compressors: FakeCompressorNode[] = [];

  let state: AudioContextState = initialState;
  let resolveResume: (() => void) | null = null;
  const resume = vi.fn(() => {
    return new Promise<void>((resolve) => {
      resolveResume = () => {
        state = "running";
        resolve();
      };
    });
  });

  const ctx = {
    get state() {
      return state;
    },
    currentTime: 1,
    destination,
    resume,
    createOscillator: vi.fn(() => {
      const node: FakeOscillatorNode = {
        type: "sine",
        frequency: createFakeParam(440),
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(node);
      return node;
    }),
    createGain: vi.fn(() => {
      const node: FakeGainNode = {
        gain: createFakeParam(1),
        connect: vi.fn(),
      };
      gains.push(node);
      return node;
    }),
    createDynamicsCompressor: vi.fn(() => {
      const node: FakeCompressorNode = {
        threshold: createFakeParam(-24),
        knee: createFakeParam(30),
        ratio: createFakeParam(12),
        attack: createFakeParam(0.003),
        release: createFakeParam(0.25),
        connect: vi.fn(),
      };
      compressors.push(node);
      return node;
    }),
  };

  return {
    ctx,
    destination,
    oscillators,
    gains,
    compressors,
    resume,
    finishResume() {
      resolveResume?.();
    },
  };
}

function createFakeStorage() {
  const store = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => store.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      store.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      store.delete(key);
    }),
  };
}

describe("notification-sound", () => {
  let fakeStorage: ReturnType<typeof createFakeStorage>;
  let fakeAudio: ReturnType<typeof createFakeAudioContext>;

  beforeEach(() => {
    vi.resetModules();
    fakeStorage = createFakeStorage();
    fakeAudio = createFakeAudioContext("running");

    const AudioContextMock = vi.fn(function AudioContextCtor() {
      return fakeAudio.ctx;
    });

    vi.stubGlobal("window", {
      localStorage: fakeStorage,
      AudioContext: AudioContextMock,
      dispatchEvent: vi.fn(),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("respects notification sound preference unless ignorePreference is true", async () => {
    const { playNotificationChime, setNotificationSoundEnabled } = await import(
      "./notification-sound"
    );

    setNotificationSoundEnabled(false);
    expect(playNotificationChime("default")).toBe(false);
    expect(fakeAudio.oscillators).toHaveLength(0);

    expect(playNotificationChime("default", true)).toBe(true);
    expect(fakeAudio.oscillators.length).toBeGreaterThan(0);
  });

  it("routes default chime through a DynamicsCompressorNode limiter with standard peak gain (0.6-0.9)", async () => {
    const { playNotificationChime } = await import("./notification-sound");

    expect(playNotificationChime("default")).toBe(true);
    expect(fakeAudio.compressors).toHaveLength(1);

    const compressor = fakeAudio.compressors[0];
    expect(compressor.connect).toHaveBeenCalledTimes(1);
    const connectedAfterCompressor = compressor.connect.mock.calls[0][0];
    // Master gain node should connect straight to ctx.destination
    expect(connectedAfterCompressor.connect).toHaveBeenCalledWith(
      fakeAudio.destination
    );

    const peakGains = fakeAudio.gains
      .flatMap((g) => g.gain.linearRampToValueAtTime.mock.calls)
      .map(([val]) => Number(val))
      .filter((val) => val >= 0.6 && val <= 0.9);

    // Default 2-note chime should schedule audible peak gains >= 0.6 and <= 0.9
    expect(peakGains.length).toBeGreaterThanOrEqual(2);
    // 2 notes × 3 oscillators (fundamental + 2nd + 3rd harmonic)
    expect(fakeAudio.oscillators).toHaveLength(6);
  });

  it("schedules 3 notes with standard peak gain for low_stock variant", async () => {
    const { playNotificationChime } = await import("./notification-sound");

    expect(playNotificationChime("low_stock")).toBe(true);
    expect(fakeAudio.compressors).toHaveLength(1);
    // 3 notes × 3 oscillators
    expect(fakeAudio.oscillators).toHaveLength(9);

    const peakGains = fakeAudio.gains
      .flatMap((g) => g.gain.linearRampToValueAtTime.mock.calls)
      .map(([val]) => Number(val))
      .filter((val) => val >= 0.6 && val <= 0.9);

    expect(peakGains.length).toBeGreaterThanOrEqual(3);
  });

  it("awaits ctx.resume() before scheduling oscillators when AudioContext is suspended", async () => {
    fakeAudio = createFakeAudioContext("suspended");
    const AudioContextMock = vi.fn(function AudioContextCtor() {
      return fakeAudio.ctx;
    });
    vi.stubGlobal("window", {
      localStorage: fakeStorage,
      AudioContext: AudioContextMock,
      dispatchEvent: vi.fn(),
    });

    const { playNotificationChime } = await import("./notification-sound");

    expect(playNotificationChime("default")).toBe(true);
    expect(fakeAudio.resume).toHaveBeenCalledTimes(1);
    expect(fakeAudio.oscillators).toHaveLength(0);

    fakeAudio.finishResume();
    await Promise.resolve();
    await Promise.resolve();

    expect(fakeAudio.oscillators).toHaveLength(6);
  });

  it("primeNotificationAudio resumes suspended AudioContext and preloads WAV Audio elements", async () => {
    fakeAudio = createFakeAudioContext("suspended");
    const createdMedia: Array<{ src: string; preload: string; load: ReturnType<typeof vi.fn>; play: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn>; volume: number; currentTime: number }> = [];
    const FakeAudioCtor = vi.fn(function AudioCtor(src?: string) {
      const el = {
        src: src ?? "",
        preload: "",
        volume: 1,
        currentTime: 0,
        load: vi.fn(),
        play: vi.fn(() => Promise.resolve()),
        pause: vi.fn(),
      };
      createdMedia.push(el);
      return el;
    });

    vi.stubGlobal("window", {
      localStorage: fakeStorage,
      AudioContext: vi.fn(function AudioContextCtor() {
        return fakeAudio.ctx;
      }),
      Audio: FakeAudioCtor,
      dispatchEvent: vi.fn(),
    });
    vi.stubGlobal("Audio", FakeAudioCtor);

    const { primeNotificationAudio, NOTIFICATION_SOUND_FILES } = await import(
      "./notification-sound"
    );

    primeNotificationAudio();
    expect(fakeAudio.resume).toHaveBeenCalledTimes(1);
    expect(createdMedia.map((m) => m.src)).toEqual([
      NOTIFICATION_SOUND_FILES.default,
      NOTIFICATION_SOUND_FILES.low_stock,
    ]);
    expect(createdMedia.every((m) => m.preload === "auto")).toBe(true);
    expect(createdMedia.every((m) => m.load.mock.calls.length === 1)).toBe(true);
  });

  it("deduplicates automatic chimes within 1800ms while manual ignorePreference bypasses dedupe", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-20T03:00:00Z"));

    const { playNotificationChime } = await import("./notification-sound");

    expect(playNotificationChime("default")).toBe(true);
    expect(fakeAudio.oscillators).toHaveLength(6);

    // Duplicate automatic call within 1800ms is skipped
    vi.advanceTimersByTime(500);
    expect(playNotificationChime("default")).toBe(false);
    expect(fakeAudio.oscillators).toHaveLength(6);

    // Manual test/toggle (ignorePreference = true) bypasses deduplication
    expect(playNotificationChime("default", true)).toBe(true);
    expect(fakeAudio.oscillators).toHaveLength(12);

    // After 1800ms elapses, automatic call plays again
    vi.advanceTimersByTime(1900);
    expect(playNotificationChime("default")).toBe(true);
    expect(fakeAudio.oscillators).toHaveLength(18);
  });

  it("plays WAV file at volume 1 when Audio is available and falls back to Web Audio if play() rejects", async () => {
    const createdMedia: Array<{ src: string; preload: string; load: ReturnType<typeof vi.fn>; play: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn>; volume: number; currentTime: number }> = [];
    let shouldReject = false;
    const FakeAudioCtor = vi.fn(function AudioCtor(src?: string) {
      const el = {
        src: src ?? "",
        preload: "",
        volume: 0.5,
        currentTime: 0.3,
        load: vi.fn(),
        play: vi.fn(() =>
          shouldReject
            ? Promise.reject(new Error("Autoplay blocked"))
            : Promise.resolve()
        ),
        pause: vi.fn(),
      };
      createdMedia.push(el);
      return el;
    });

    vi.stubGlobal("window", {
      localStorage: fakeStorage,
      AudioContext: vi.fn(function AudioContextCtor() {
        return fakeAudio.ctx;
      }),
      Audio: FakeAudioCtor,
      dispatchEvent: vi.fn(),
    });
    vi.stubGlobal("Audio", FakeAudioCtor);

    const { playNotificationChime, NOTIFICATION_SOUND_FILES } = await import(
      "./notification-sound"
    );

    // Happy path: WAV plays at full volume without touching Web Audio oscillators
    expect(playNotificationChime("default", true)).toBe(true);
    expect(createdMedia[0].src).toBe(NOTIFICATION_SOUND_FILES.default);
    expect(createdMedia[0].volume).toBe(1);
    expect(createdMedia[0].currentTime).toBe(0);
    expect(createdMedia[0].play).toHaveBeenCalledTimes(1);
    expect(fakeAudio.oscillators).toHaveLength(0);

    // Failure path: play() rejects -> falls back to Web Audio synthesizer
    shouldReject = true;
    expect(playNotificationChime("default", true)).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(fakeAudio.oscillators).toHaveLength(6);
  });
});

