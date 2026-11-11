'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'temp-share-'));
process.env.DATA_DIR = dataDir;
process.env.PORT = '0';
process.env.MAX_UPLOAD_MB = '1';
const { start } = require('../server.js');

let server;
let base;

before(async () => {
  server = await start();
  base = `http://localhost:${server.address().port}`;
});
after(() => {
  server.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

const upload = (body, type, name) =>
  fetch(`${base}/api/files`, {
    method: 'POST',
    headers: { 'Content-Type': type, 'X-Filename': encodeURIComponent(name) },
    body,
  });

test('upload, list, download, range, delete', async () => {
  const bytes = Buffer.from('fake png bytes 0123456789');
  const res = await upload(bytes, 'image/png', '照片.png');
  assert.equal(res.status, 201);
  const info = await res.json();
  assert.equal(info.name, '照片.png');
  assert.equal(info.size, bytes.length);
  assert.ok(info.deleteToken);

  const list = await (await fetch(`${base}/api/files`)).json();
  assert.equal(list.length, 1);
  assert.equal(list[0].deleteToken, undefined, 'token must not leak in list');

  const dl = await fetch(`${base}/f/${info.id}`);
  assert.equal(dl.status, 200);
  assert.match(dl.headers.get('content-disposition'), /^attachment;.*filename\*=UTF-8''%E7%85%A7/);
  assert.deepEqual(Buffer.from(await dl.arrayBuffer()), bytes);

  const part = await fetch(`${base}/f/${info.id}?inline`, { headers: { Range: 'bytes=5-7' } });
  assert.equal(part.status, 206);
  assert.equal(await part.text(), 'png');

  const denied = await fetch(`${base}/api/files/${info.id}`, { method: 'DELETE', headers: { 'X-Delete-Token': 'nope' } });
  assert.equal(denied.status, 403);

  const del = await fetch(`${base}/api/files/${info.id}`, { method: 'DELETE', headers: { 'X-Delete-Token': info.deleteToken } });
  assert.equal(del.status, 200);
  assert.equal((await fetch(`${base}/f/${info.id}`)).status, 404);
});

test('rejects non-media and oversized files', async () => {
  assert.equal((await upload('hi', 'text/html', 'x.html')).status, 415);
  assert.equal((await upload(Buffer.alloc(2 * 1024 * 1024), 'video/mp4', 'big.mp4')).status, 413);
});

test('filename path tricks are neutralised', async () => {
  const res = await upload('x', 'image/jpeg', '../../etc/passwd');
  const info = await res.json();
  assert.equal(info.name, 'passwd');
});
