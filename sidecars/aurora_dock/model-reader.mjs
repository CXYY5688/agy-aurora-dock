// Ground-truth SQLite + Protobuf model reader for Antigravity conversations.
// Zero external dependencies; uses Node.js built-in node:sqlite.

import { DatabaseSync } from 'node:sqlite';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const CACHE_TTL_MS = 1500;
const modelCache = new Map(); // cascadeId -> { ts, rawModel, model }

function readVarint(buf, offset) {
  let val = 0n;
  let shift = 0n;
  let i = offset;
  while (i < buf.length && i - offset < 10) {
    const b = buf[i++];
    if (i - offset === 10 && b > 1) throw new RangeError('Invalid 64-bit protobuf varint');
    val |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      return [Number(val), i];
    }
    shift += 7n;
  }
  throw new RangeError('Truncated protobuf varint');
}

export function parsePbMap(buf) {
  const fields = new Map();
  let i = 0;
  while (i < buf.length) {
    try {
      const [tag, nextI] = readVarint(buf, i);
      i = nextI;
      const fn = tag >>> 3;
      const wt = tag & 7;
      if (fn === 0) break;
      if (!fields.has(fn)) fields.set(fn, []);
      if (wt === 0) {
        const [val, nI] = readVarint(buf, i);
        i = nI;
        fields.get(fn).push(val);
      } else if (wt === 2) {
        const [len, nI] = readVarint(buf, i);
        i = nI;
        if (len < 0 || i + len > buf.length) break;
        fields.get(fn).push(buf.subarray(i, i + len));
        i += len;
      } else if (wt === 5) {
        if (i + 4 > buf.length) break;
        fields.get(fn).push(buf.subarray(i, i + 4));
        i += 4;
      } else if (wt === 1) {
        if (i + 8 > buf.length) break;
        fields.get(fn).push(buf.subarray(i, i + 8));
        i += 8;
      } else {
        break;
      }
    } catch {
      break;
    }
  }
  return fields;
}

export function conversationDirectories(dataDir = process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR) {
  if (dataDir) {
    const root = resolve(dataDir);
    for (let dir = root; dir !== dirname(dir); dir = dirname(dir)) {
      if (basename(dir) === 'sidecar_data') return [join(dirname(dir), 'conversations')];
    }
    return [join(root, 'conversations')];
  }
  return ['antigravity', 'antigravity-ide', 'antigravity-cli'].map((product) =>
    join(homedir(), '.gemini', product, 'conversations'),
  );
}

export function resolveConversationDb(cascadeId, dirs = conversationDirectories()) {
  if (!cascadeId || typeof cascadeId !== 'string' || !/^[0-9a-zA-Z_-]+$/.test(cascadeId)) return null;
  for (const dir of dirs) {
    const fp = join(dir, `${cascadeId}.db`);
    if (statSync(fp, { throwIfNoEntry: false })?.isFile()) return fp;
  }
  return null;
}

export function formatShortModelName(raw) {
  let s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/^(编排器|Orchestrator)\s+/i, '');
  s = s.replace(/^models\//i, '');
  s = s.replace(/\s*\(Thinking\)$/i, ' Thinking');
  // Normalize effort/tier suffixes cleanly without duplicate parentheses
  s = s.replace(/\s*(?:\(\s*(?:Extra\s*High|XHigh|超高)\s*\)|(?:Extra\s*High|XHigh|超高))$/i, ' (XHigh)');
  s = s.replace(/\s*(?:\(\s*(?:High|高)\s*\)|(?:High|高))$/i, ' (High)');
  s = s.replace(/\s*(?:\(\s*(?:Medium|中)\s*\)|(?:Medium|中))$/i, ' (Medium)');
  s = s.replace(/\s*(?:\(\s*(?:Low|低)\s*\)|(?:Low|低))$/i, ' (Low)');
  s = s.replace(/\s*(?:\(\s*(?:Minimal|极简)\s*\)|(?:Minimal|极简))$/i, ' (Minimal)');
  // Map internal model slugs to clean human display names if model_display_name was absent
  if (/^gemini-4(?:\.\d+)?[-_ ]hydrogen/i.test(s)) return 'Gemini 4 Hydrogen';
  if (/^gemini-3\.1-pro-high/i.test(s)) return 'Gemini 3.1 Pro (High)';
  if (/^gemini-3\.1-pro/i.test(s)) return 'Gemini 3.1 Pro';
  if (/^gemini-3-flash/i.test(s)) return 'Gemini 3 Flash';
  if (/^gemini-2\.5-flash-lite/i.test(s)) return 'Gemini 2.5 Flash Lite';
  if (/^gemini-2\.5-flash/i.test(s)) return 'Gemini 2.5 Flash';
  if (/^gemini-2\.5-pro/i.test(s)) return 'Gemini 2.5 Pro';
  if (/^(?:claude|gpt|o[134])-[a-z0-9._-]+$/i.test(s)) {
    s = s.replace(/-/g, ' ').replace(/\b([a-z])/g, (_, ch) => ch.toUpperCase());
  }
  if (s.length > 32) return s.slice(0, 31) + '…';
  return s;
}

function extractModelFromGenRow(data) {
  if (!data || (!Buffer.isBuffer(data) && !(data instanceof Uint8Array))) return '';
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const top = parsePbMap(buf);
  const chatBuf = top.get(1)?.[0];
  if (!chatBuf) return '';
  const chat = parsePbMap(Buffer.isBuffer(chatBuf) ? chatBuf : Buffer.from(chatBuf));
  const strField = (fieldNum, printableOnly = false) => {
    const v = chat.get(fieldNum)?.[0];
    if (!v || typeof v === 'number') return '';
    const decoded = Buffer.from(v).toString('utf8');
    if (printableOnly && (/[\u0000-\u001f\uFFFD]/.test(decoded) || !/^[\x20-\x7e\u4e00-\u9fff()\-._/\s]+$/.test(decoded))) {
      return '';
    }
    return decoded.replace(/[\u0000-\u001f]/g, '').trim();
  };
  // field 21: model_display_name, field 19: response_model, field 1: model string fallback
  return strField(21) || strField(19) || strField(1, true) || '';
}

export function readModelFromDbFile(dbPath) {
  if (!dbPath || !existsSync(dbPath)) return null;
  const hasActiveWal = (statSync(dbPath + '-wal', { throwIfNoEntry: false })?.size || 0) > 0;
  const useImmutable = !hasActiveWal;
  let location = dbPath;
  if (useImmutable) {
    location = pathToFileURL(dbPath);
    location.searchParams.set('immutable', '1');
  }
  let db = null;
  try {
    db = new DatabaseSync(location, { readOnly: true, timeout: 150 });
    if (!useImmutable) db.exec('PRAGMA busy_timeout = 150');
    const hasTable = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='gen_metadata'")
      .get();
    if (!hasTable) return null;
    const rows = db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx DESC LIMIT 3').all();
    for (const row of rows) {
      const raw = extractModelFromGenRow(row?.data);
      if (raw) {
        return {
          rawModel: raw,
          model: formatShortModelName(raw),
          turnIdx: Number(row.idx || 0),
        };
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    try {
      db?.close();
    } catch {
      /* ignore */
    }
  }
}

export function readModelForConversation(cascadeId, { useCache = true } = {}) {
  if (!cascadeId || typeof cascadeId !== 'string') return null;
  const now = Date.now();
  if (useCache) {
    const cached = modelCache.get(cascadeId);
    if (cached && now - cached.ts < CACHE_TTL_MS) {
      return cached.info;
    }
  }
  const dbPath = resolveConversationDb(cascadeId);
  const info = dbPath ? readModelFromDbFile(dbPath) : null;
  modelCache.set(cascadeId, { ts: now, info });
  return info;
}

export function readModelsForConversations(ids = [], options = {}) {
  const out = {};
  for (const id of ids) {
    const clean = String(id || '').trim();
    if (!clean) continue;
    const info = readModelForConversation(clean, options);
    if (info) out[clean] = info;
  }
  return out;
}

export function readAllRecentModels(limit = 20) {
  const out = {};
  const dirs = conversationDirectories();
  const candidates = [];
  for (const dir of dirs) {
    if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) continue;
    try {
      for (const name of readdirSync(dir)) {
        if (!name.endsWith('.db')) continue;
        const cid = name.slice(0, -3);
        const full = join(dir, name);
        let mtimeMs = 0;
        try {
          const dbStat = statSync(full);
          const walStat = statSync(full + '-wal', { throwIfNoEntry: false });
          mtimeMs = Math.max(dbStat.mtimeMs || 0, walStat?.mtimeMs || 0);
        } catch {
          /* ignore */
        }
        candidates.push({ cid, full, mtimeMs });
      }
    } catch {
      /* ignore */
    }
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  for (const item of candidates.slice(0, Math.max(1, limit))) {
    const info = readModelFromDbFile(item.full);
    if (info) {
      modelCache.set(item.cid, { ts: Date.now(), info });
      out[item.cid] = info;
    }
  }
  return out;
}
