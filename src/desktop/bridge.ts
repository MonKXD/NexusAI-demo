/** The small API the Windows desktop shell adds to the page (electron/preload.cjs). Absent in browsers and on Android. */
export interface NexusDesktop {
  fetchReadings: (url: string) => Promise<unknown | null>;
  raiseWindow: () => void;
}

declare global {
  interface Window { nexusDesktop?: NexusDesktop }
}

export const desktop = (): NexusDesktop | undefined => (typeof window === 'undefined' ? undefined : window.nexusDesktop);
