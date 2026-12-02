import { handleTranscribe } from '../server/transcribe';

// Vercel Edge Function: POST /api/transcribe (audio body) and GET /api/transcribe (status).
// Set SARVAM_API_KEY in Vercel → Project → Settings → Environment Variables.
export const config = { runtime: 'edge' };

export default function handler(req: Request): Promise<Response> {
  return handleTranscribe(req, process.env.SARVAM_API_KEY);
}
