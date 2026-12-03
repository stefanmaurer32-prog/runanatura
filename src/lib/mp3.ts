const rates = [44100, 48000, 32000];
const mpeg1Bitrates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const mpeg2Bitrates = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];

function frameSize(bytes: Uint8Array, offset: number) {
  if (offset + 4 > bytes.length || bytes[offset] !== 0xff || (bytes[offset + 1] & 0xe0) !== 0xe0) return 0;
  const version = (bytes[offset + 1] >> 3) & 3;
  const layer = (bytes[offset + 1] >> 1) & 3;
  const bitrateIndex = bytes[offset + 2] >> 4;
  const rateIndex = (bytes[offset + 2] >> 2) & 3;
  if (layer !== 1 || version === 1 || bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) return 0;

  const mpeg1 = version === 3;
  const bitrate = (mpeg1 ? mpeg1Bitrates : mpeg2Bitrates)[bitrateIndex];
  const rate = rates[rateIndex] / (mpeg1 ? 1 : version === 2 ? 2 : 4);
  return Math.floor((mpeg1 ? 144000 : 72000) * bitrate / rate) + ((bytes[offset + 2] >> 1) & 1);
}

export function hasMp3Frames(bytes: Uint8Array) {
  let start = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    if (bytes.length < 10 || bytes.subarray(6, 10).some(byte => byte >= 0x80)) return false;
    const tagSize = bytes.subarray(6, 10).reduce((size, byte) => size * 128 + byte, 0);
    const footerSize = bytes[3] === 4 && (bytes[5] & 0x10) ? 10 : 0;
    start = 10 + tagSize + footerSize;
  }

  const end = Math.min(start + 4096, bytes.length - 4);
  for (let offset = start; offset <= end; offset++) {
    const first = frameSize(bytes, offset);
    if (!first) continue;
    const next = offset + first;
    const second = frameSize(bytes, next);
    if ((second && next + second <= bytes.length) || next === bytes.length) return true;
  }
  return false;
}
