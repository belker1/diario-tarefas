import type { Api } from '@shared/tipos';

declare global {
  interface Window {
    api: Api;
  }
}

export {};
