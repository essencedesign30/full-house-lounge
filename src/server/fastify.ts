import { createApiServer } from './app.ts';
import { createPostgresStore } from './postgres.ts';
import { authFromEnv } from './auth.ts';
import { serveBundle } from './static.ts';
const production=process.env.NODE_ENV==='production';
const port=Number(process.env.PORT??8787);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid PORT');
const auth=authFromEnv();
const publicOrigin=process.env.FHL_PUBLIC_ORIGIN;
if(process.env.NODE_ENV==='production'&&(!publicOrigin||!publicOrigin.startsWith('https://')||new URL(publicOrigin).origin!==publicOrigin))
 throw new Error('Production requires an explicit HTTPS origin and a reverse proxy.');
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL for PostgreSQL, or use npm run preview:local');
const store=await createPostgresStore(process.env.DATABASE_URL);
const app=createApiServer(store,auth,publicOrigin,true);
try{
 if(production)serveBundle(app);
 await app.listen({host:production?'0.0.0.0':'127.0.0.1',port});
}catch(e){console.error(e);await app.close();process.exitCode=1;}
for(const sig of ['SIGINT','SIGTERM'] as const)process.once(sig,()=>void app.close());
