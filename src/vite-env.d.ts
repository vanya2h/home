/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GA: string;
  readonly VITE_SITE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Build stamp injected by Vite (`vite.config.ts`), used to cache-bust versioned URLs. */
declare const __CV_BUILD_VERSION__: string;
