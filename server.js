'use strict';

// 暫存分享：暫時上傳圖片／影片，知道網址的人都能下載，過期自動刪除。
// 零依賴，只用 Node.js 內建模組。

const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'uploads'));
const TTL_HOURS = Number(process.env.TTL_HOURS) || 24;
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB) || 500;
const MAX_TOTAL_GB = Number(process.env.MAX_TOTAL_GB) || 5;
const PUBLIC_DIR = path.join(__dirname, 'public');

const TTL_MS = TTL_HOURS * 3600 * 1000;
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
const MAX_TOTAL_BYTES = MAX_TOTAL_GB * 1024 * 1024 * 1024;
const ID_RE = /^[a-f0-9]{24}$/;

/** id -> metadata */
const files = new Map();

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  const payload = isJson ? JSON.stringify(body) : body;
  res.writeHead(status, {
    'Content-Type': isJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    ...headers,
  });
  res.end(payload);
}

function publicInfo(meta) {
  const { id, name, size, type, uploadedAt, expiresAt } = meta;
  return { id, name, size, type, uploadedAt, expiresAt };
}

function totalBytes() {
  let sum = 0;
  for (const m of files.values()) sum += m.size;
  return sum;
}

function blobPath(id) {
  return path.join(DATA_DIR, `${id}.bin`);
}
function metaPath(id) {
  return path.join(DATA_DIR, `${id}.json`);
}

async function removeFile(id) {
  files.delete(id);
  await Promise.all([
    fsp.rm(blobPath(id), { force: true }),
    fsp.rm(metaPath(id), { force: true }),
  ]);
}

async function sweepExpired() {
  const now = Date.now();
  for (const [id, meta] of files) {
    if (meta.expiresAt <= now) await removeFile(id);
  }
}

async function loadExisting() {
  await fsp.mkdir(DATA_DIR, { recursive: true });
  for (const entry of await fsp.readdir(DATA_DIR)) {
    const full = path.join(DATA_DIR, entry);
    if (entry.endsWith('.json')) {
      try {
        const meta = JSON.parse(await fsp.readFile(full, 'utf8'));
        if (ID_RE.test(meta.id) && fs.existsSync(blobPath(meta.id))) files.set(meta.id, meta);
        else await fsp.rm(full, { force: true });
      } catch {
        await fsp.rm(full, { force: true });
      }
    } else if (entry.endsWith('.part')) {
      await fsp.rm(full, { force: true }); // 上次中斷的上傳
    }
  }
  // 沒有對應 metadata 的檔案也清掉
  for (const entry of await fsp.readdir(DATA_DIR)) {
    if (entry.endsWith('.bin') && !files.has(entry.slice(0, -4))) {
      await fsp.rm(path.join(DATA_DIR, entry), { force: true });
    }
  }
  await sweepExpired();
}

function sanitizeName(raw) {
  let name = '';
  try {
    name = decodeURIComponent(raw || '');
  } catch {
    name = '';
  }
  name = path.basename(name).replace(/[\u0000-\u001f\u007f"\\/]/g, '_').trim();
  return name.slice(0, 200) || 'file';
}

function isAllowedType(type) {
  return /^(image|video)\/[\w.+-]+$/i.test(type);
}

async function handleUpload(req, res) {
  const type = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!isAllowedType(type)) {
    req.resume();
    return send(res, 415, { error: '只接受圖片或影片檔案' });
  }
  const declared = Number(req.headers['content-length']);
  if (!Number.isFinite(declared) || declared <= 0) {
    req.resume();
    return send(res, 411, { error: '缺少檔案大小' });
  }
  if (declared > MAX_UPLOAD_BYTES) {
    req.resume();
    return send(res, 413, { error: `檔案太大，上限 ${MAX_UPLOAD_MB} MB` }, { Connection: 'close' });
  }
  if (totalBytes() + declared > MAX_TOTAL_BYTES) {
    req.resume();
    return send(res, 507, { error: '伺服器空間已滿，請稍後再試' }, { Connection: 'close' });
  }

  const id = crypto.randomBytes(12).toString('hex');
  const deleteToken = crypto.randomBytes(16).toString('hex');
  const tmp = path.join(DATA_DIR, `${id}.part`);
  let received = 0;
  req.on('data', (chunk) => {
    received += chunk.length;
    if (received > declared) req.destroy(new Error('body larger than declared'));
  });

  try {
    await pipeline(req, fs.createWriteStream(tmp, { flags: 'wx' }));
    if (received !== declared) throw new Error('incomplete upload');
  } catch {
    await fsp.rm(tmp, { force: true });
    if (!res.headersSent && !res.destroyed) send(res, 400, { error: '上傳中斷，請重試' });
    return;
  }

  const now = Date.now();
  const meta = {
    id,
    name: sanitizeName(req.headers['x-filename']),
    size: received,
    type,
    uploadedAt: now,
    expiresAt: now + TTL_MS,
    deleteToken,
  };
  await fsp.rename(tmp, blobPath(id));
  await fsp.writeFile(metaPath(id), JSON.stringify(meta));
  files.set(id, meta);
  send(res, 201, { ...publicInfo(meta), deleteToken });
}

function contentDisposition(kind, name) {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_');
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

function handleDownload(req, res, id, inline) {
  const meta = files.get(id);
  if (!meta || meta.expiresAt <= Date.now()) return send(res, 404, '檔案不存在或已過期');

  const headers = {
    'Content-Type': meta.type,
    'Content-Disposition': contentDisposition(inline ? 'inline' : 'attachment', meta.name),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    // 避免上傳的 SVG 等內容在本站網域執行腳本
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
  };

  let start = 0;
  let end = meta.size - 1;
  let status = 200;
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (m && (m[1] || m[2])) {
      if (m[1]) {
        start = Number(m[1]);
        if (m[2]) end = Math.min(Number(m[2]), meta.size - 1);
      } else {
        start = Math.max(0, meta.size - Number(m[2]));
      }
      if (start > end || start >= meta.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${meta.size}` });
        return res.end();
      }
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${meta.size}`;
    }
  }
  headers['Content-Length'] = end - start + 1;
  res.writeHead(status, headers);
  if (req.method === 'HEAD') return res.end();
  pipeline(fs.createReadStream(blobPath(id), { start, end }), res).catch(() => {});
}

async function serveStatic(res, file, type) {
  try {
    const body = await fsp.readFile(path.join(PUBLIC_DIR, file));
    send(res, 200, body, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
  } catch {
    send(res, 404, 'Not found');
  }
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const parts = url.pathname.split('/').filter(Boolean);

  if (req.method === 'GET' && url.pathname === '/') {
    return serveStatic(res, 'index.html', 'text/html; charset=utf-8');
  }

  if (url.pathname === '/api/config' && req.method === 'GET') {
    return send(res, 200, { ttlHours: TTL_HOURS, maxUploadMB: MAX_UPLOAD_MB });
  }

  if (url.pathname === '/api/files') {
    if (req.method === 'GET') {
      const list = [...files.values()]
        .filter((m) => m.expiresAt > Date.now())
        .sort((a, b) => b.uploadedAt - a.uploadedAt)
        .map(publicInfo);
      return send(res, 200, list);
    }
    if (req.method === 'POST') return handleUpload(req, res);
  }

  if (parts[0] === 'api' && parts[1] === 'files' && parts.length === 3 && req.method === 'DELETE') {
    const id = parts[2];
    const meta = ID_RE.test(id) && files.get(id);
    if (!meta) return send(res, 404, { error: '檔案不存在' });
    const token = req.headers['x-delete-token'] || '';
    const a = Buffer.from(String(token));
    const b = Buffer.from(meta.deleteToken);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return send(res, 403, { error: '只有上傳者可以刪除' });
    }
    await removeFile(id);
    return send(res, 200, { ok: true });
  }

  if (parts[0] === 'f' && parts.length === 2 && (req.method === 'GET' || req.method === 'HEAD')) {
    const id = parts[1];
    if (!ID_RE.test(id)) return send(res, 404, '檔案不存在或已過期');
    return handleDownload(req, res, id, url.searchParams.has('inline'));
  }

  send(res, 404, 'Not found');
}

function createServer() {
  return http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) send(res, 500, { error: '伺服器錯誤' });
      else res.destroy();
    });
  });
}

async function start() {
  await loadExisting();
  const timer = setInterval(() => sweepExpired().catch(console.error), 60 * 1000);
  timer.unref();
  const server = createServer();
  await new Promise((resolve) => server.listen(PORT, resolve));
  console.log(`暫存分享已啟動：http://localhost:${server.address().port}`);
  console.log(`檔案保存 ${TTL_HOURS} 小時，單檔上限 ${MAX_UPLOAD_MB} MB，存放於 ${DATA_DIR}`);
  return server;
}

if (require.main === module) {
  start().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { start };
