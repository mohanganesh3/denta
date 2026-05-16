/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AI_PROVIDER?: string
  readonly VITE_SARVAM_BASE_URL?: string
  readonly VITE_SARVAM_MODEL?: string
  readonly VITE_SARVAM_TTS_VOICE?: string
  readonly VITE_SARVAM_API_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
