// Vercel AI Gateway (OpenAI-compatible gateway in front of multiple vendors).
export const VERCEL_BASE_URL = 'https://ai-gateway.vercel.sh/v1';

export function isVercelModelId(modelId: string | null | undefined): boolean {
    return !!modelId && modelId.startsWith('vercel/');
}

export function vercelWireModel(modelId: string): string {
    return isVercelModelId(modelId) ? modelId.slice('vercel/'.length) : modelId;
}
