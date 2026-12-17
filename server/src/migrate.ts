import { initializeDatabase, setDb } from './db';

async function main() {
  const db = await initializeDatabase();
  setDb(db);
  console.log('[db] Schema aplicado/validado com sucesso.');
  db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
