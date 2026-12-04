type DuckingEnvelope = { frameSize: number; gains: Float32Array };

function speechBandLevels(source: Float32Array[], sampleRate: number, frameSize: number, analysisGain: number) {
  const sampleCount = source[0].length;
  const sums = new Float32Array(Math.ceil(sampleCount / frameSize));
  const lowCut = 1 - Math.exp(-2 * Math.PI * 160 / sampleRate);
  const highCut = 1 - Math.exp(-2 * Math.PI * 3600 / sampleRate);

  for (const channel of source) {
    let low = 0;
    let band = 0;
    for (let frame = 0; frame < sums.length; frame++) {
      const end = Math.min((frame + 1) * frameSize, sampleCount);
      let sum = 0;
      for (let i = frame * frameSize; i < end; i++) {
        const sample = channel[i];
        low += (sample - low) * lowCut;
        band += (sample - low - band) * highCut;
        sum += band * band;
      }
      sums[frame] += sum;
    }
  }

  return sums.map((sum, frame) => {
    const samples = Math.min(frameSize, sampleCount - frame * frameSize);
    return Math.sqrt(sum / (samples * source.length)) * analysisGain;
  });
}

export function makeDuckingEnvelope(
  source: Float32Array[], sampleRate: number, analysisGain: number, depthDb: number
): DuckingEnvelope | null {
  if (depthDb <= 0) return null;
  const frameSize = Math.round(sampleRate * 0.020);
  const levels = speechBandLevels(source, sampleRate, frameSize, analysisGain);
  const sorted = levels.slice().sort();
  const minimumLevel = 0.010;
  const upperLevel = Math.max(sorted[Math.floor((sorted.length - 1) * 0.9)], sorted[sorted.length - 1] * 0.35);
  if (upperLevel < minimumLevel) return null;
  const roomLevel = sorted[Math.floor((sorted.length - 1) * 0.2)];
  const threshold = Math.max(minimumLevel, Math.min(upperLevel * 0.55, roomLevel * 2.8 + 0.005));
  const releaseThreshold = threshold * 0.75;
  const secondsPerFrame = frameSize / sampleRate;
  const lookAhead = Math.round(0.08 / secondsPerFrame);
  const keepDown = Math.round(0.32 / secondsPerFrame);
  const attack = 1 - Math.exp(-secondsPerFrame / 0.055);
  const release = 1 - Math.exp(-secondsPerFrame / 0.45);
  const reducedGain = 10 ** (-depthDb / 20);
  const gains = new Float32Array(levels.length + 1);
  let framesHeld = 0;
  gains[0] = 1;

  for (let frame = 0; frame < levels.length; frame++) {
    const level = levels[frame + lookAhead] ?? 0;
    const nextLevel = levels[frame + lookAhead + 1] ?? 0;
    const speaking = framesHeld > 0
      ? level >= releaseThreshold
      : level >= threshold && nextLevel >= threshold;
    framesHeld = speaking ? keepDown : Math.max(0, framesHeld - 1);
    const target = framesHeld > 0 ? reducedGain : 1;
    const previous = gains[frame];
    gains[frame + 1] = previous + (target - previous) * (target < previous ? attack : release);
  }

  return { frameSize, gains };
}

export function duckingGainAt({ frameSize, gains }: DuckingEnvelope, sample: number) {
  const position = sample / frameSize;
  const index = Math.floor(position);
  return gains[index] + (gains[index + 1] - gains[index]) * (position - index);
}
