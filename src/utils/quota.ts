const DAY_MS = 24 * 60 * 60 * 1000;

/** Kuota gratis Firestore diisi ulang tengah malam waktu Pasifik; hasilnya jam di perangkat pemain. */
export function quotaResetClock(now = new Date()): string {
  const [h, m, s] = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Los_Angeles',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
    .format(now)
    .split(':')
    .map(Number);
  const reset = new Date(now.getTime() + DAY_MS - ((h * 60 + m) * 60 + s) * 1000);
  return reset.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

/** Hanya kuota database. Kuota Gemini punya pesannya sendiri. */
export function isDatabaseQuotaError(err: unknown): boolean {
  const { code, message } = (err || {}) as { code?: string; message?: string };
  return code === 'resource-exhausted' || /^8 RESOURCE_EXHAUSTED/.test(message || '');
}

export const quotaMessage = () =>
  `Kuota database gratis hari ini habis. Petualangan kalian aman, dan bisa dilanjutkan setelah sekitar pukul ${quotaResetClock()}.`;
