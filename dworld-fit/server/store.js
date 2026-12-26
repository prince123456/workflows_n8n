// Private storage worker "dworld-fit-store": one SQLite database plus the reminder clock. It has no public address.
import {DurableObject} from 'cloudflare:workers';
export class Store extends DurableObject {
  q(list) { return this.ctx.storage.transactionSync(()=>list.map(([sql,args])=>{ const results=this.ctx.storage.sql.exec(sql,...args).toArray(), changes=/^\s*SELECT/i.test(sql)?0:this.ctx.storage.sql.exec('SELECT changes() n').one().n; return {results,meta:{changes}}; })); }
}
export default {
  fetch: () => new Response('Not found',{status:404}),
  async scheduled(e,env) { const r=await fetch('https://fit.dworld.store/api/cron',{method:'POST',headers:{'x-cron':env.CRON_KEY,'content-type':'application/json'},body:'{}'}); if (!r.ok) console.error('cron',r.status); }
};
