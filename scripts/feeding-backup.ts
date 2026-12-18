import { gcm } from '@noble/ciphers/aes';
import { pbkdf2Async } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';

export type Feed = { id: string; type: "feed"; ts: number; kind: string; minutes: number; ml: number; food: string; note: string };
export const KEY = 'baby-record-feeds-v1';
export const MAX_BYTES = 250_000;
const ITER = 600_000;
const AAD = ascii('muse-baby-record/feeding/v1/pbkdf2-sha256/aes256-gcm');
type Random = (n: number) => Promise<Uint8Array>;
function ascii(s: string) { return Uint8Array.from(s, c => c.charCodeAt(0)); }
function encode(s: string) {
  const uri = encodeURIComponent(s);
  const data: number[] = [];
  for (let i = 0; i < uri.length; i++) {
    if (uri[i] === '%') { data.push(parseInt(uri.slice(i + 1, i + 3), 16)); i += 2; }
    else data.push(uri.charCodeAt(i));
  }
  return Uint8Array.from(data);
}
const hex = (a: Uint8Array) => Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
function unhex(s: unknown, size?: number) {
  if (typeof s !== 'string' || (size !== undefined && s.length !== 2 * size) ||
      s.length % 2 || !/^[0-9a-f]+$/.test(s)) throw new Error('备份格式无效');
  const a = new Uint8Array(s.length / 2);
  for (let i = 0; i < a.length; i++) a[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return a;
}
export async function newId(random: Random) {
  const bytes = await random(16);
  if (bytes.length !== 16) throw new Error('无法生成安全随机数据');
  return hex(bytes);
}
export function validateFeed(f: Feed): Feed {
  if (!f || typeof f.id !== 'string' || !/^[a-z0-9]{6,80}$/.test(f.id) || f.type !== "feed" ||
      !Number.isSafeInteger(f.ts) || f.ts < 0 || f.ts >= Date.UTC(2100, 0, 1) ||
      !['母乳','奶粉','辅食'].includes(f.kind) ||
      !Number.isFinite(f.ml) || f.ml < 0 || f.ml > 10000 ||
      !Number.isFinite(f.minutes) || f.minutes < 0 || f.minutes > 1440 ||
      typeof f.food !== 'string' || f.food.length > 500 ||
      typeof f.note !== 'string' || f.note.length > 1000) throw new Error('喂养记录格式无效');
  return { id:f.id, type:'feed', ts:f.ts, kind:f.kind, minutes:f.minutes, ml:f.ml, food:f.food, note:f.note };
}
export function validateEntry(f: Feed): Feed {
  const r=validateFeed(f);
  if (r.kind==='母乳' && r.minutes<=0 || r.kind==='奶粉' && r.ml<=0 || r.kind==='辅食' && !r.food.trim()) {
    throw new Error('请填写有效的喂养用量、时长或食物');
  }
  return r;
}
export function pack(feeds: Feed[]) {
  const ids = new Set<string>();
  const data = JSON.stringify(feeds.map(f => {
    const clean = validateFeed(f);
    if (ids.has(clean.id)) throw new Error('记录编号重复');
    ids.add(clean.id); return clean;
  }));
  if (encode(data).length > MAX_BYTES) throw new Error('本机记录已达到容量上限，请先备份');
  return data;
}
export function unpack(raw: string): Feed[] {
  if (raw.length > MAX_BYTES) throw new Error('记录文件超出大小限制');
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows)) throw new Error('记录格式无效');
  return JSON.parse(pack(rows));
}
export function mergeFeeds(current: Feed[], imported: Feed[]) {
  const combined = new Map(current.map(f => [f.id, f]));
  let conflicts = 0;
  for (const f of imported) {
    const existing = combined.get(f.id);
    if (!existing) combined.set(f.id, f);
    else if (JSON.stringify(validateFeed(existing)) !== JSON.stringify(f)) conflicts++;
  }
  return { feeds: Array.from(combined.values()), conflicts, added: combined.size - current.length };
}
const key = (password: string, salt: Uint8Array) =>
  pbkdf2Async(sha256, encode(password), salt, { c: ITER, dkLen: 32, asyncTick: 8 });
export async function encryptBackup(rows: Feed[], password: string, random: Random) {
  if (password.length < 12 || password.length > 128) throw new Error('请使用 12 至 128 字符的备份密码');
  const data = encode(pack(rows));
  const salt = await random(16), iv = await random(12);
  if (salt.length !== 16 || iv.length !== 12) throw new Error('无法生成安全随机数据');
  const derived = await key(password, salt);
  try { return JSON.stringify({ version: 1, salt: hex(salt), iv: hex(iv), data: hex(gcm(derived, iv, AAD).encrypt(data)) }); }
  finally { derived.fill(0); }
}
export async function decryptBackup(raw: string, password: string) {
  if (raw.length > MAX_BYTES * 2 + 512 || password.length < 12 || password.length > 128) throw new Error('备份文件或密码格式无效');
  const v = JSON.parse(raw);
  if (!v || v.version !== 1) throw new Error('不支持此备份版本');
  const salt = unhex(v.salt, 16), iv = unhex(v.iv, 12), encrypted = unhex(v.data);
  const derived = await key(password, salt);
  try {
    let data: Uint8Array;
    try { data = gcm(derived, iv, AAD).decrypt(encrypted); }
    catch { throw new Error('密码不正确，或备份已损坏'); }
    return unpack(decodeURIComponent(Array.from(data, b => '%' + b.toString(16).padStart(2, '0')).join('')));
  } finally { derived.fill(0); }
}
