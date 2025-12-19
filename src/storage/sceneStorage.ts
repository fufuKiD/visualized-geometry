// src/storage/sceneStorage.ts
import {
  VG_SAVE_V1,
  type SavedRecordV1,
  type SavedPayloadV1,
  type SaveIndexEntryV1,
  nowIso,
  makeSaveId,
} from "./types";

const INDEX_KEY = "vg:saves:index:v1";
const ITEM_KEY_PREFIX = "vg:saves:item:v1:";

function itemKey(id: string): string {
  return `${ITEM_KEY_PREFIX}${id}`;
}

function safeJsonParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeJsonStringify(value: unknown): string {
  // JSON.stringify 可能抛错（例如包含循环引用）
  return JSON.stringify(value);
}

function isMetaEntry(x: any): x is SaveIndexEntryV1 {
  return (
    x &&
    typeof x.id === "string" &&
    typeof x.name === "string" &&
    typeof x.createdAt === "string" &&
    typeof x.updatedAt === "string"
  );
}

function isSavedRecordV1(x: any): x is SavedRecordV1 {
  const v = x as any;
  return (
    v &&
    v.version === VG_SAVE_V1 &&
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    typeof v.createdAt === "string" &&
    typeof v.updatedAt === "string" &&
    v.payload &&
    typeof v.payload === "object" &&
    "scene" in v.payload
  );
}


function readIndex(): SaveIndexEntryV1[] {
  const parsed = safeJsonParse<SaveIndexEntryV1[]>(localStorage.getItem(INDEX_KEY));
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(isMetaEntry).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

function writeIndex(entries: SaveIndexEntryV1[]): void {
  localStorage.setItem(INDEX_KEY, safeJsonStringify(entries));
}

function upsertIndexEntry(entry: SaveIndexEntryV1): void {
  const idx = readIndex();
  const i = idx.findIndex((x) => x.id === entry.id);
  if (i >= 0) idx[i] = entry;
  else idx.push(entry);

  idx.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  writeIndex(idx);
}

function removeIndexEntry(id: string): void {
  writeIndex(readIndex().filter((e) => e.id !== id));
}

export const sceneStorage = {
  list(): SaveIndexEntryV1[] {
    return readIndex();
  },

  get(id: string): SavedRecordV1 | null {
    const parsed = safeJsonParse<any>(localStorage.getItem(itemKey(id)));
    if (!isSavedRecordV1(parsed)) return null;
    return parsed;
  },

  /**
   * 新建或更新：
   * - 不传 id：新建
   * - 传 id：如果存在则更新；不存在则用该 id 新建
   */
  put(params: {
    id?: string;
    name?: string;
    payload: SavedPayloadV1;
  }): SavedRecordV1 {
    const existing = params.id ? this.get(params.id) : null;

    const createdAt = existing?.createdAt ?? nowIso();
    const updatedAt = nowIso();
    const id = existing?.id ?? params.id ?? makeSaveId("S");
    const name = (params.name?.trim() || existing?.name || `Scene ${updatedAt}`).slice(0, 80);

    const record: SavedRecordV1 = {
      version: VG_SAVE_V1,
      id,
      name,
      createdAt,
      updatedAt,
      payload: params.payload,
    };

    // 写 item（可能因不可序列化而抛错）
    localStorage.setItem(itemKey(id), safeJsonStringify(record));

    // 写 index
    upsertIndexEntry({ id, name, createdAt, updatedAt });

    return record;
  },

  delete(id: string): void {
    localStorage.removeItem(itemKey(id));
    removeIndexEntry(id);
  },

  clearAll(): void {
    const idx = readIndex();
    for (const e of idx) localStorage.removeItem(itemKey(e.id));
    localStorage.removeItem(INDEX_KEY);
  },

  _keys: {
    INDEX_KEY,
    ITEM_KEY_PREFIX,
  },
};
