import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { once } from 'node:events'
import { preview } from 'vite'

let received
const upstream = createServer((req,res) => {
  received = { url: req.url, origin: req.headers.origin, cookie: req.headers.cookie, host: req.headers.host }
  res.setHeader('Content-Type','application/json')
  if (req.url === '/api/auth/login') res.setHeader('Set-Cookie','render_monitor_session=fixture; Path=/; HttpOnly; Secure; SameSite=Lax')
  res.end(JSON.stringify({ok:true}))
})
let upgradeOrigin
upstream.on('upgrade',(req,socket) => {
  upgradeOrigin = req.headers.origin
  socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
})
upstream.listen(0,'127.0.0.1')
await once(upstream,'listening')
const backend = 'http://127.0.0.1:' + upstream.address().port
process.env.BACKEND_PROXY_TARGET = backend
let front
try {
  front = await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}})
  const origin = 'http://127.0.0.1:' + front.httpServer.address().port
  const login = await fetch(origin + '/api/auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'})
  assert.equal(login.status,200)
  assert.match(login.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Lax/)
  assert.equal(received.origin,origin)
  assert.equal(received.host,new URL(backend).host)
  const session = await fetch(origin + '/api/auth/session',{headers:{Cookie:'render_monitor_session=fixture'}})
  assert.equal(session.status,200)
  assert.equal(received.cookie,'render_monitor_session=fixture')
  assert.equal(received.url,'/api/auth/session')
  await new Promise((resolve,reject) => {
    const req = request(origin + '/api/render/logs/stream?resource=srv-test',{headers:{Connection:'Upgrade',Upgrade:'websocket',Origin:origin,'Sec-WebSocket-Version':'13','Sec-WebSocket-Key':'dGhlIHNhbXBsZSBub25jZQ=='}},res=>{
      try {assert.equal(res.statusCode,403);res.resume();resolve()} catch(error){reject(error)}
    })
    req.on('error',reject); req.setTimeout(5000,()=>req.destroy(new Error('Upgrade timeout')));req.end()
  })
  assert.equal(upgradeOrigin,origin)
  console.log('PASS: same-origin HTTP cookie forwarding and WebSocket origin preservation')
} finally {
  if(front){front.httpServer.closeAllConnections();await new Promise(resolve=>front.httpServer.close(resolve))}
  upstream.closeAllConnections();await new Promise(resolve=>upstream.close(resolve))
}
