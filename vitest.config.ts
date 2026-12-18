import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// `vitest run --mode sqljs` (npm run test:web) roda os mesmos testes com o SQLite do
// app web (sql.js) no lugar do better-sqlite3.
export default defineConfig(({ mode }) => {
  const sqljs = mode === 'sqljs';
  return {
    resolve: {
      alias: {
        '@shared': resolve(__dirname, 'src/shared'),
        ...(sqljs ? { 'better-sqlite3': resolve(__dirname, 'src/web/sqlite-node.ts') } : {}),
      },
    },
    test: {
      include: ['tests/**/*.test.ts'],
      // backup.ts trabalha com arquivos no disco: só existe no app desktop
      exclude: sqljs ? ['tests/fase5.test.ts'] : [],
      environment: 'node',
    },
  };
});
