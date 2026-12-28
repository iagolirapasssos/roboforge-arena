import { defineConfig } from 'vitest/config';
import velo from 'velo-lang/vite';
export default defineConfig({ plugins: [velo()], test: { include: ['tests/**/*.test.{js,velo}'], environment: 'node', testTimeout: 20000, server: { deps: { inline: [/velo-lang/] } } } });
