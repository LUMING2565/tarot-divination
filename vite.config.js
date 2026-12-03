import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };

  async function installProxy(server) {
    const { createAIMiddleware } = await import('./server/ai.js');
    server.middlewares.use('/api/ai', createAIMiddleware(env));
  }

  return {
    plugins: [{
      name: 'tarot-ai-api',
      configureServer: installProxy,
      configurePreviewServer: installProxy,
    }],
  };
});