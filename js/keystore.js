// 이 기기에만 보관하는 열쇠 (일기를 여는 열쇠)
// 브라우저 안 저장소(IndexedDB)에 '밖으로 꺼낼 수 없는' 열쇠(CryptoKey)로 넣어 둬요.
// 열쇠 자체를 글자로 읽어 낼 수 없어서, 다른 사이트·서버·다른 AI는 이 열쇠를 가져갈 수 없어요.
const DB = 'chgok-keys';
const STORE = 'keys';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export const loadKey = (id) => run('readonly', (s) => s.get(id)).catch(() => null);
export const saveKey = (id, key) => run('readwrite', (s) => s.put(key, id));
export const dropKey = (id) => run('readwrite', (s) => s.delete(id)).catch(() => {});
