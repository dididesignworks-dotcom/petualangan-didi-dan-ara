import { isDatabaseQuotaError } from './quota';

const QUOTA_RETRY_MS = 10 * 60 * 1000;

/**
 * Firestore menghentikan langganan selamanya setelah satu error. Tanpa ini pemain tetap bisa
 * mengirim chat (lewat server) tetapi tidak pernah lagi menerima chat pasangannya.
 */
export function keepListening(
  start: (onError: (err: unknown) => void) => () => void,
  onLost: (err: unknown) => void
): () => void {
  let stopped = false;
  let retries = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stop = () => {};
  const listen = () => {
    stop = start((err) => {
      if (stopped) return;
      onLost(err);
      timer = setTimeout(listen, isDatabaseQuotaError(err) ? QUOTA_RETRY_MS : Math.min(15000, 1000 * 2 ** retries));
      retries += 1;
    });
  };
  listen();
  return () => {
    stopped = true;
    clearTimeout(timer);
    stop();
  };
}
