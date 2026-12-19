export default function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');
  return res.status(200).json({
    status: 'ok',
    service: 'MYJPG API',
    nodeVersion: process.version,
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
    geminiConfigured: Boolean(
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      process.env.AI_STUDIO_API_KEY
    ),
    timestamp: new Date().toISOString()
  });
}
