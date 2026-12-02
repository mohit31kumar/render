import assert from 'node:assert/strict'
import { apiBase, streamUrl, parseLogEntries, mergeLogs, nextCursor, validRange } from '../.test-build/monitor-utils.js'

const origin = 'https://frontend.example'
assert.equal(apiBase(undefined, origin).href, origin + '/api/render')
assert.equal(apiBase('https://backend.example/', origin).href, 'https://backend.example/api/render')
assert.equal(apiBase('https://backend.example/api/', origin).href, 'https://backend.example/api/render')
const backend = apiBase('https://backend.example/api/render/', origin)
assert.equal(streamUrl('https://backend.example', backend, {resource:'srv-123'}), 'wss://backend.example/api/render/logs/stream?resource=srv-123')
assert.equal(streamUrl(undefined, backend, {resource:'srv-123', text:'one,two'}), 'wss://backend.example/api/render/logs/stream?resource=srv-123&text=one%2Ctwo')
assert.equal(streamUrl('/api/render/logs/stream', apiBase('/api/render','http://localhost:5173'), {}), 'ws://localhost:5173/api/render/logs/stream')
assert.throws(() => apiBase('file:///tmp/test', origin))
assert.throws(() => streamUrl('ftp://backend.example/', backend, {}))

const first = {id:'1',message:'first',timestamp:'2026-12-02T01:00:00Z',labels:[{name:'level',value:'info'}]}
const second = {id:'2',message:'second',timestamp:'2026-12-02T01:01:00Z',labels:[]}
const malformed = {id:'3',message:'bad date',timestamp:'bad'}
assert.deepEqual(parseLogEntries({type:'info',message:'connected'}), [])
assert.deepEqual(parseLogEntries({type:'error',message:'failed'}), [])
assert.deepEqual(parseLogEntries({logs:[first,malformed,second]}), [first,second])
assert.deepEqual(parseLogEntries({log:first}), [first])
assert.deepEqual(parseLogEntries([{...first,labels:null}])[0].labels, [])
assert.deepEqual(mergeLogs([second],[first,second]), [first,second])
assert.deepEqual(mergeLogs([second],[first],1), [second])
assert.equal(nextCursor([{cursor:'next'}],undefined,1),'next')
assert.equal(nextCursor([],undefined,1),undefined)
assert.throws(() => nextCursor([{cursor:'same'}],'same',1))
assert.equal(validRange('2026-12-02T01:00:00Z','2026-12-02T02:00:00Z'), true)
assert.equal(validRange('2026-12-02T02:00:00Z','2026-12-02T01:00:00Z'), false)
assert.equal(validRange('not a timestamp',''), false)
console.log('PASS: API and WebSocket URLs, safe log frame decoding, deduplication, bounded buffer, cursors, time range validation')
