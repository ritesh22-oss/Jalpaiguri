// Import the Express app directly so Vercel bundles the actual server entrypoint
// into the function. This avoids a runtime dependency on an ignored/generated
// CommonJS artifact that can be absent from a serverless deployment.
import app from '../server';

export default function handler(req: any, res: any) {
  return app(req, res);
}
