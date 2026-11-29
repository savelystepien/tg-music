import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { nodePolyfills } from 'vite-plugin-node-polyfills'

// GramJS 是为 Node 写的，浏览器里需要 Buffer 等垫片
export default defineConfig({
  base: './',
  plugins: [react(), nodePolyfills({ include: ['buffer', 'util', 'events', 'path', 'os', 'crypto', 'stream', 'constants', 'vm'], globals: { Buffer: true, process: true, global: true } })],
  server: { port: 5173, strictPort: true, host: true },
})
