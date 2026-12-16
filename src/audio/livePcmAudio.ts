export function downsampleTo16kPcmBase64(
  float32Input: Float32Array,
  inputSampleRate: number
): string {
  const targetRate = 16000;
  let samples = float32Input;

  if (inputSampleRate !== targetRate && inputSampleRate > 0) {
    const ratio = inputSampleRate / targetRate;
    const outputLength = Math.max(1, Math.floor(float32Input.length / ratio));
    const resampled = new Float32Array(outputLength);
    for (let i = 0; i < outputLength; i++) {
      const srcIdx = i * ratio;
      const idx0 = Math.floor(srcIdx);
      const idx1 = Math.min(float32Input.length - 1, idx0 + 1);
      const frac = srcIdx - idx0;
      resampled[i] = float32Input[idx0] * (1 - frac) + float32Input[idx1] * frac;
    }
    samples = resampled;
  }

  const int16 = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    int16[i] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
  }

  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function decodeBase64Pcm24kToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const byteLen = binary.length - (binary.length % 2);
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = byteLen / 2;
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    float32[i] = int16 / 32768;
  }
  return float32;
}

export function describeMicrophoneError(err: unknown): string {
  const domErr = err as { name?: string; message?: string } | null;
  const name = domErr?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Microphone permission was denied or blocked (embedded previews often block microphone access). Allow microphone access in your browser site settings or test on the published HTTPS site, then click Retry — or type below.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was detected on this device. Connect a microphone and click Retry, or use text chat below.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your microphone is currently in use by another app or tab. Close the other capture and click Retry.';
  }
  if (name === 'OverconstrainedError') {
    return 'Requested microphone audio settings are not supported by this device.';
  }
  return domErr?.message
    ? `Could not access microphone: ${domErr.message}`
    : 'Unable to access microphone. Check browser permissions or continue using text chat.';
}
