import { createRequire } from 'node:module';

// Load the production bundle rather than a tree of extensionless TypeScript
// imports. The same artifact is exercised by the packaged backend smoke test.
const require = createRequire(import.meta.url);
export default require('../build/server.cjs').default;
