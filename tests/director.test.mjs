import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import director from '../director.js';
import { createGameServer } from '../server.mjs';

const input = {
  event: 'lost', proofs: 1, seconds: 32, lastSeenRoom: 'archivo',
  observedCounts: { archivo: 2, recepcion: 1 }
};
const response = value => ({
  ok: true,
  json: async () => ({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(value) }] }] })
});

test('normaliza el historial y rechaza entradas inválidas', () => {
  const normalized = director.normalizeDirectorInput(input);
  assert.equal(normalized.observedCounts.pasillo, 0);
  assert.equal(normalized.observedCounts.archivo, 2);
  for (const invalid of [
    { ...input, event: 'otro' }, { ...input, proofs: 4 },
    { ...input, seconds: -1 }, { ...input, lastSeenRoom: 'desconocida' },
    { ...input, observedCounts: { archivo: -1 } },
    { ...input, observedCounts: { desconocida: 1 } }
  ]) assert.throws(() => director.normalizeDirectorInput(invalid));
});

test('sin clave usa memoria local sin llamar al proveedor', async () => {
  const decision = await director.getDirectorDecision(input, {
    apiKey: '', fetchImpl: () => { throw Error('No debe llamarse'); }
  });
  assert.equal(decision.source, 'local');
  assert.equal(decision.action, 'search_room');
  assert.equal(decision.room, 'archivo');
  const fresh = await director.getDirectorDecision({
    event: 'start', proofs: 0, seconds: 0, lastSeenRoom: null, observedCounts: {}
  }, { apiKey: '' });
  assert.equal(fresh.action, 'patrol');
});

test('acepta una respuesta estructurada simulada', async () => {
  let request;
  const decision = await director.getDirectorDecision(input, {
    apiKey: 'test-placeholder',
    fetchImpl: async (url, options) => {
      request = { url, body: JSON.parse(options.body) };
      return response({ action: 'search_room', room: 'archivo', dialogue: '¡Te escuché aquí!' });
    }
  });
  assert.equal(request.url, 'https://api.openai.com/v1/responses');
  assert.equal(request.body.text.format.type, 'json_schema');
  assert.equal(decision.source, 'openai');
  assert.equal(decision.room, 'archivo');
});

test('respuesta inválida, incompleta o error vuelven al director local', async () => {
  const providers = [
    async () => response({ action: 'search_room', room: 'deposito', dialogue: 'Hola' }),
    async () => response({ action: 'otro', room: 'archivo', dialogue: 'Hola' }),
    async () => ({ ok: false }),
    async () => ({ ok: true, json: async () => ({ status: 'incomplete' }) }),
    async () => { throw Error('Tiempo agotado'); }
  ];
  for (const fetchImpl of providers) {
    const decision = await director.getDirectorDecision(input, { apiKey: 'test-placeholder', fetchImpl });
    assert.equal(decision.source, 'local');
    assert.equal(decision.room, 'archivo');
  }
});

test('HTTP sirve GLB y contrato local sin clave', async () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const fixture = await mkdtemp(join(here, 'assets-test-'));
  const glb = Buffer.alloc(12);
  glb.write('glTF', 0); glb.writeUInt32LE(2, 4); glb.writeUInt32LE(12, 8);
  await writeFile(join(fixture, 'villano.glb'), glb);
  const server = createGameServer({ directorOptions: { apiKey: '' }, assetsDirectory: fixture });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const asset = await fetch(base + '/assets/villano.glb');
    assert.equal(asset.status, 200);
    assert.equal(asset.headers.get('content-type'), 'model/gltf-binary');
    assert.deepEqual(Buffer.from(await asset.arrayBuffer()), glb);
    const post = body => fetch(base + '/api/director', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const result = await post(input);
    assert.equal(result.status, 200);
    assert.equal((await result.json()).source, 'local');
    assert.equal((await post({ ...input, event: 'otro' })).status, 400);
    assert.equal((await fetch(base + '/assets/no-existe.glb')).status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await unlink(join(fixture, 'villano.glb'));
    await rmdir(fixture);
  }
});
