// A single subscription owns both initial acquisition and subsequent movement.
type Fix = Pick<GeolocationPosition, 'coords' | 'timestamp'>;
type Failure = Pick<GeolocationPositionError, 'code' | 'message'>;
interface NativeGps {
  postMessage(message: string): void;
  onmessage: ((event: MessageEvent<string>) => void) | null;
}
export function hasNativeGpsPermission(): Promise<boolean> {
  const native = (window as Window & { MYJPGGps?: NativeGps }).MYJPGGps;
  if (!native || native.onmessage) return Promise.resolve(false);
  return new Promise(resolve => {
    const id = crypto.randomUUID();
    const check = (event: MessageEvent<string>) => {
      const response = JSON.parse(event.data);
      if (response.id === id) finish(response.granted === true);
    };
    const finish = (granted: boolean) => {
      clearTimeout(timer);
      if (native.onmessage === check) native.onmessage = null;
      resolve(granted);
    };
    const timer = setTimeout(() => finish(false), 1500);
    native.onmessage = check;
    native.postMessage(JSON.stringify({ action: 'permission', id }));
  });
}

export function startForegroundGps(success: (position: Fix) => void, failure: (error: Failure) => void) {
  const native = (window as Window & { MYJPGGps?: NativeGps }).MYJPGGps;
  if (import.meta.env?.DEV) console.debug('[location] provider', native ? 'android-fused' : 'browser');
  if (native) {
    const id = crypto.randomUUID();
    native.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.id !== id) return;
      if (message.error) failure(message.error);
      else success(message);
    };
    native.postMessage(JSON.stringify({ action: 'start', id }));
    return () => {
      native.onmessage = null;
      native.postMessage(JSON.stringify({ action: 'stop', id }));
    };
  }
  const gps = navigator.geolocation;
  if (!gps) {
    failure({ code: 2, message: 'Device location is unavailable.' });
    return () => {};
  }
  const options = { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 };
  let received = false;
  const accept = (fix: Fix) => { received = true; success(fix); };
  gps.getCurrentPosition(accept, error => { if (!received) failure(error); }, options);
  const watcher = gps.watchPosition(accept, failure, options);
  return () => gps.clearWatch(watcher);
}
