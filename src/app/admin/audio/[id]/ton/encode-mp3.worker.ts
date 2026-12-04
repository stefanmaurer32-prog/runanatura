/// <reference lib="webworker" />

import { duckingGainAt, makeDuckingEnvelope } from './audio-ducking';
import type { AudioEncodingJob } from './audio-processing';

const scope = self as DedicatedWorkerGlobalScope;

function removeRumble(channels: Float32Array[], sampleRate: number) {
  const angle = 2 * Math.PI * 75 / sampleRate;
  const cos = Math.cos(angle);
  const alpha = Math.sin(angle) / Math.SQRT2;
  const b0 = (1 + cos) / (2 * (1 + alpha));
  const b1 = -2 * b0;
  const a1 = -2 * cos / (1 + alpha);
  const a2 = (1 - alpha) / (1 + alpha);

  for (const channel of channels) {
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < channel.length; i++) {
      const input = channel[i];
      const output = b0 * (input + x2) + b1 * x1 - a1 * y1 - a2 * y2;
      channel[i] = output;
      x2 = x1;
      x1 = input;
      y2 = y1;
      y1 = output;
    }
  }
}

function levelGain(channels: Float32Array[], sampleRate: number, maxGain: number) {
  let peak = 0;
  let energy = 0;
  let samples = 0;
  const windowSize = Math.round(sampleRate / 4);
  for (const channel of channels) {
    for (let start = 0; start < channel.length; start += windowSize) {
      const end = Math.min(start + windowSize, channel.length);
      let windowEnergy = 0;
      for (let i = start; i < end; i++) {
        const sample = channel[i];
        peak = Math.max(peak, Math.abs(sample));
        windowEnergy += sample * sample;
      }
      if (windowEnergy / (end - start) > 0.000025) {
        samples += end - start;
        energy += windowEnergy;
      }
    }
  }
  if (peak === 0) return 1;
  const rmsGain = samples > 0 ? 0.14 / Math.sqrt(energy / samples) : 1;
  return Math.min(maxGain, rmsGain, 0.88 / peak);
}

function encode(job: AudioEncodingJob, Mp3Encoder: typeof import('@breezystack/lamejs').Mp3Encoder) {
  const { background, sampleRate, musicLevel, preset } = job;
  const source = job.source.map(channel => channel.subarray(job.startFrame, job.endFrame));
  const sampleCount = source[0].length;
  if (preset === 'voice') removeRumble(source, sampleRate);
  const normalizedGain = levelGain(source, sampleRate, preset === 'voice' ? 4 : 2);
  const sourceGain = normalizedGain * 10 ** (job.sourceLevelDb / 20);
  const backgroundGain = background ? levelGain(background, sampleRate, 2) * musicLevel : 0;
  const channelCount = source.length === 2 || background?.length === 2 ? 2 : 1;
  const musicLength = background?.[0].length ?? 0;
  const ducking = musicLength && preset === 'voice' && job.duckingDb > 0
    ? makeDuckingEnvelope(source, sampleRate, normalizedGain, job.duckingDb)
    : null;
  const transition = Math.min(Math.round(sampleRate * 0.07), Math.floor(musicLength / 5));
  const repeats = musicLength > 0 && musicLength < sampleCount;
  const step = musicLength - transition;
  const fade = Math.max(1, Math.min(sampleRate * 2, sampleCount / 4));
  const fadeIn = Math.round(job.fadeIn * sampleRate);
  const fadeOut = Math.round(job.fadeOut * sampleRate);

  function sampleAt(index: number, channel: number) {
    const voice = source[Math.min(channel, source.length - 1)][index] * sourceGain;
    const gain = Math.min(1, fadeIn ? index / fadeIn : 1, fadeOut ? (sampleCount - 1 - index) / fadeOut : 1);
    if (!background || !backgroundGain || musicLength === 0) return voice * gain;
    const track = background[Math.min(channel, background.length - 1)];
    const offset = repeats ? index % step : index;
    const blend = repeats && index >= step && offset < transition ? 1 - offset / transition : 0;
    const music = blend ? track[offset] * (1 - blend) + track[step + offset] * blend : track[offset];
    const envelope = Math.min(1, index / fade, (sampleCount - 1 - index) / fade);
    const duckGain = ducking ? duckingGainAt(ducking, index) : 1;
    return (voice + music * envelope * duckGain * backgroundGain) * gain;
  }

  let peak = 0;
  for (let channel = 0; channel < channelCount; channel++) {
    for (let i = 0; i < sampleCount; i++) peak = Math.max(peak, Math.abs(sampleAt(i, channel)));
  }
  const headroom = peak > 0.88 ? 0.88 / peak : 1;
  const encoder = new Mp3Encoder(channelCount, sampleRate, channelCount === 1 ? 96 : 128);
  const blockSize = 1152 * 8;
  const left = new Int16Array(blockSize);
  const right = channelCount === 2 ? new Int16Array(blockSize) : undefined;
  const parts: Uint8Array[] = [];
  let lastProgress = 0;

  for (let start = 0; start < sampleCount; start += blockSize) {
    const count = Math.min(blockSize, sampleCount - start);
    for (let i = 0; i < count; i++) {
      left[i] = Math.round(sampleAt(start + i, 0) * headroom * 32767);
      if (right) right[i] = Math.round(sampleAt(start + i, 1) * headroom * 32767);
    }
    const buffer = encoder.encodeBuffer(left.subarray(0, count), right?.subarray(0, count));
    if (buffer.length) parts.push(new Uint8Array(buffer));
    const progress = 25 + Math.floor(70 * (start + count) / sampleCount);
    if (progress - lastProgress >= 5) {
      lastProgress = progress;
      scope.postMessage({ progress });
    }
  }
  parts.push(new Uint8Array(encoder.flush()));

  const output = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output.buffer;
}

scope.onmessage = async ({ data }: MessageEvent<AudioEncodingJob>) => {
  try {
    // Load the unmodified encoder as a separate module.
    const moduleUrl = '/admin/audio/mp3-encoder';
    const { Mp3Encoder }: typeof import('@breezystack/lamejs') = await import(/* webpackIgnore: true */ moduleUrl);
    const bytes = encode(data, Mp3Encoder);
    scope.postMessage({ bytes }, [bytes]);
  } catch {
    scope.postMessage({ error: true });
  }
};
