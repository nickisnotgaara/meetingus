import type { AssistLiveRecap } from '../../types/assist';

export interface LastTimeRecapState {
  recap: AssistLiveRecap;
  dismiss: () => void;
}

export function useLastTimeRecap(): LastTimeRecapState {
  return { recap: null, dismiss: () => {} };
}
