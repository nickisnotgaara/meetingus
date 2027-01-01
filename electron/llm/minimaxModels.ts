// MiniMax models (OpenAI-compatible API).
export const MINIMAX_BASE_URL = 'https://api.minimax.io/v1';
export const MINIMAX_DEFAULT_MODEL = 'minimax/MiniMax-M4';

export function isMinimaxModelId(modelId: string | null | undefined): boolean {
    return !!modelId && modelId.startsWith('minimax/');
}

export function minimaxWireModel(modelId: string): string {
    return isMinimaxModelId(modelId) ? modelId.slice('minimax/'.length) : modelId;
}
