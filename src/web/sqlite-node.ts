// Usado só nos testes (npm run test:web): roda os mesmos testes do app trocando o
// better-sqlite3 pelo sql.js, para garantir que o app web se comporta igual.
import initSqlJs from 'sql.js';
import { BancoSqlJs, usarSqlJs } from './sqlite';

usarSqlJs(await initSqlJs());

export default BancoSqlJs;
