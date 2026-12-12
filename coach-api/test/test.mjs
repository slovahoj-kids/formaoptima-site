// Runs the Worker against a fake Claude API: node test/test.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
const {default: worker, validate, cleanResult} = await import(process.env.DIST ? "../dist/worker.js" : "../src/index.js");

let last;
const srv = http.createServer((req, res) => {
  let b = ''; req.on('data', c => b += c); req.on('end', () => {
    last = {headers: req.headers, body: JSON.parse(b)};
    const out = {reply: 'Hier ist dein Plan.', plan: {title: 'Kraft', items: [{id: 'warmup:0', dose: '30 s'}, {id: 'gym:0', dose: '5×5'}, {id: 'fake:9', dose: 'x'}]}, goals: ['strength', 'bogus'], inv: 'gym'};
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({id: 'msg_1', type: 'message', role: 'assistant', model: last.body.model, stop_reason: 'end_turn', content: [{type: 'text', text: JSON.stringify(out)}], usage: {input_tokens: 10, output_tokens: 10}}));
  });
}).listen(0);
await new Promise(r => srv.on('listening', r));
const env = {ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: `http://127.0.0.1:${srv.address().port}`};
const catalog = '## warmup\nwarmup:0 | Arm circles | shoulders | video\n## gym\ngym:0 | Back squat | quads | video, camera\n';
const call = (body, origin = 'https://formaoptima.com') => worker.fetch(new Request('https://api.example/chat', {method: 'POST', headers: {origin, 'content-type': 'application/json', 'cf-connecting-ip': '1.2.3.4'}, body: JSON.stringify(body)}), env);

let r = await call({lang: 'de', profile: {goals: ['strength'], inv: 'gym'}, catalog, messages: [{role: 'user', content: 'Plan für Kraft im Studio'}]});
assert.equal(r.status, 200);
assert.equal(r.headers.get('access-control-allow-origin'), 'https://formaoptima.com');
const j = await r.json();
assert.deepEqual(j.plan.items.map(x => x.id), ['warmup:0', 'gym:0'], 'unknown ids dropped');
assert.deepEqual(j.goals, ['strength']);
assert.equal(last.headers["x-api-key"], "test"); assert.equal(last.headers["anthropic-version"], "2026-10-21");
assert.equal(last.body.model, 'claude-haiku-5-5');
assert.equal(last.body.output_config.format.type, 'json_schema');
assert.match(last.body.system[2].text, /German/);

assert.equal((await call({catalog, messages: [{role: 'user', content: 'hi'}]}, 'https://evil.example')).status, 403);
assert.equal((await call({catalog, messages: [{role: 'assistant', content: 'hi'}]})).status, 400);
assert.equal(validate({catalog, messages: [{role: 'user', content: 'a'}, {role: 'assistant', content: 'b'}, {role: 'user', content: 'c'}]}), null);
assert.equal(validate({catalog, messages: [{role: 'user', content: 'x'.repeat(2000)}]}), 'bad message');
assert.equal(cleanResult({}, catalog).plan.items.length, 0);
const opt = await worker.fetch(new Request('https://api.example/chat', {method: 'OPTIONS', headers: {origin: 'https://formaoptima.com'}}), env);
assert.equal(opt.status, 204);
srv.close();
console.log('coach-api tests passed');
