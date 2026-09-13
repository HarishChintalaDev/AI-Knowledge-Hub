var _a, _b;
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
var runtimeEnv = (_b = (_a = globalThis.process) === null || _a === void 0 ? void 0 : _a.env) !== null && _b !== void 0 ? _b : {};
var apiPort = Number(runtimeEnv.RAG_API_PORT || 8000);
var webPort = Number(runtimeEnv.RAG_WEB_PORT || 5173);
export default defineConfig({
    plugins: [react()],
    server: {
        port: webPort,
        strictPort: true,
        proxy: {
            '/api': "http://localhost:".concat(apiPort),
            '/health': "http://localhost:".concat(apiPort),
        },
    },
});
