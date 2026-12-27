// @ts-expect-error Wrangler imports HTML as text
import page from './index.html'
import { Hono } from 'hono'
import { cors } from 'hono/cors'

const origin = 'https://yarofale.github.io'
const app = new Hono<{Bindings:{DB:D1Database}}>()
app.get('/', c => c.html(page))
app.use('/api/*', cors({origin, allowMethods:['GET','POST','OPTIONS'],allowHeaders:['X-Hug']}))
app.get('/api/health', c => c.json({ok:true}))

app.on(['GET','POST'], '/api/hugs', async c => {
  const write = c.req.method === 'POST'
  if (write && (![origin,new URL(c.req.url).origin].includes(c.req.header('Origin') || '') || c.req.header('X-Hug') !== '1'))
    return c.json({error:'Forbidden'},403)

  const db = c.env.DB
  const read = db.prepare('SELECT total, updated FROM counter WHERE id=1')
  const queries = write ? [
    db.prepare('UPDATE counter SET total=total+1, updated=unixepoch() WHERE id=1 AND updated<=unixepoch()-5')
  ] : []
  const run = () => db.batch<{total:number}>([...queries,read])
  const result = await run().catch(async e => {
    if (!String(e).includes('no such table: counter')) throw e
    await db.batch([
      db.prepare('CREATE TABLE IF NOT EXISTS counter (id INTEGER PRIMARY KEY,total INTEGER,updated INTEGER)'),
      db.prepare('INSERT OR IGNORE INTO counter VALUES(1,0,0)')
    ])
    return run()
  })
  c.header('Cache-Control','no-store')
  return c.json({total:result[result.length-1].results[0].total,
    accepted:write && result[0].meta.changes===1})
})
export default app
