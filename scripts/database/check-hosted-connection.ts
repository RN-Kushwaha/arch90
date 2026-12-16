import 'dotenv/config';
import {createClient} from '@libsql/client';

async function main(){
 const url=process.env.TURSO_DATABASE_URL;
 if(!url || !/^(libsql|https):\/\//.test(url))throw new Error('Set TURSO_DATABASE_URL to your hosted database URL.');
 if(!process.env.TURSO_AUTH_TOKEN)throw new Error('Set TURSO_AUTH_TOKEN to a read-only database token.');
 const client=createClient({url,authToken:process.env.TURSO_AUTH_TOKEN});
 try {
  const version=await client.execute('SELECT sqlite_version() AS version');
  const tables=await client.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  console.log('Connected to hosted SQLite. Version:',version.rows[0]?.version);
  console.log('Tables:',tables.rows.map(row=>row.name).join(', ')||'(empty)');
 } finally {client.close()}
}
main().catch(error=>{console.error('Hosted database check failed:',error instanceof Error?error.message:'Unknown error');process.exitCode=1});
