let googleMapsPromise: Promise<typeof google.maps> | null = null;

const LOADER_SELECTOR = 'script[data-google-maps-loader="true"]';
const READY_CALLBACK = "__quickDeliveryGoogleMapsReady";
const LOAD_TIMEOUT_MS = 15_000;

function mapsAreReady() {
  return typeof window.google?.maps?.importLibrary === "function";
}

async function resolveMaps() {
  if (!mapsAreReady()) throw new Error("Google Maps did not initialize");
  await window.google.maps.importLibrary("maps");
  if (typeof window.google.maps.Map !== "function") {
    throw new Error("Google Maps library is unavailable");
  }
  return window.google.maps;
}

function waitForExistingLoader(): Promise<typeof google.maps> {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const check = () => {
      if (mapsAreReady()) {
        void resolveMaps().then(resolve, reject);
        return;
      }
      if (Date.now() - startedAt >= LOAD_TIMEOUT_MS) {
        reject(
          new Error(
            "Google Maps could not start. Check that Maps JavaScript API is enabled and localhost is allowed for this key."
          )
        );
        return;
      }
      window.setTimeout(check, 50);
    };
    check();
  });
}

export function loadGoogleMaps(): Promise<typeof google.maps> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Google Maps requires a browser"));
  }
  if (typeof window.google?.maps?.Map === "function") {
    return Promise.resolve(window.google.maps);
  }
  if (googleMapsPromise) return googleMapsPromise;

  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return Promise.reject(
      new Error("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is not configured")
    );
  }

  const existing = document.querySelector<HTMLScriptElement>(LOADER_SELECTOR);
  if (existing) {
    googleMapsPromise = waitForExistingLoader().catch((error) => {
      googleMapsPromise = null;
      throw error;
    });
    return googleMapsPromise;
  }

  googleMapsPromise = new Promise<typeof google.maps>((resolve, reject) => {
    const callbackWindow = window as unknown as Record<string, unknown>;
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      delete callbackWindow[READY_CALLBACK];
      reject(
        new Error(
          "Google Maps could not start. Check that Maps JavaScript API is enabled and localhost is allowed for this key."
        )
      );
    }, LOAD_TIMEOUT_MS);

    callbackWindow[READY_CALLBACK] = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      delete callbackWindow[READY_CALLBACK];
      void resolveMaps().then(resolve, reject);
    };

    const script = document.createElement("script");
    script.dataset.googleMapsLoader = "true";
    script.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}` +
      `&callback=${READY_CALLBACK}&loading=async&v=weekly&language=en&region=RW` +
      `&auth_referrer_policy=origin`;
    script.async = true;
    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      delete callbackWindow[READY_CALLBACK];
      reject(new Error("Google Maps failed to load"));
    };
    document.head.appendChild(script);
  }).catch((error) => {
    googleMapsPromise = null;
    throw error;
  });

  return googleMapsPromise;
}
