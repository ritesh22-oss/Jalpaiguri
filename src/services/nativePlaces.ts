type PlacesChannel = EventTarget & { postMessage(message: string): void };

export function nativePlaces<T>(operation: string, params: object, signal?: AbortSignal): Promise<T> | undefined {
  const channel = (globalThis as typeof globalThis & { MYJPGPlaces?: PlacesChannel }).MYJPGPlaces;
  if (!channel) return;
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const finish = () => {
      clearTimeout(timer);
      channel.removeEventListener('message', receive);
      signal?.removeEventListener('abort', cancel);
    };
    const cancel = () => { finish(); reject(new DOMException('Cancelled', 'AbortError')); };
    const receive = (event: Event) => {
      const reply = JSON.parse((event as MessageEvent<string>).data);
      if (reply.id !== id) return;
      finish();
      if (reply.error) reject(new Error(reply.error));
      else resolve(reply.value);
    };
    const timer = setTimeout(() => { finish(); reject(new Error('Place lookup timed out.')); }, 15000);
    if (signal?.aborted) return cancel();
    channel.addEventListener('message', receive);
    signal?.addEventListener('abort', cancel, { once: true });
    try { channel.postMessage(JSON.stringify({ id, operation, params })); }
    catch (error) { finish(); reject(error); }
  });
}
