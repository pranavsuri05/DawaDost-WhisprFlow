import { handleTts } from '../server/tts';

// Vercel Edge Function: POST /api/tts {text, lang} -> audio/mpeg; GET /api/tts -> status.
export const config = { runtime: 'edge' };

export default function handler(req: Request): Promise<Response> {
  return handleTts(req, process.env.SARVAM_API_KEY, process.env.SARVAM_TTS_SPEAKER || undefined);
}
