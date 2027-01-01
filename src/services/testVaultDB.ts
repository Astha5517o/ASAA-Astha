import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';

const DB_NAME = 'asaa-test-vault';
const STORE_NAME = 'files';
const DB_VERSION = 1;

// ~540 KB of base64 text per chunk (~405 KB raw binary) stays safely under Firestore's 1 MB doc cap.
const BASE64_CHUNK_SIZE = 540_000;
const MAX_CHUNKS = 24; // ~9.7 MB raw binary max per uploaded PDF/certificate

export interface StoredVaultFile {
  id: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  savedAt: string;
}

function openVaultDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Local file storage is not available in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(STORE_NAME)) {
        idb.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open local test vault.'));
  });
}

function sanitizeFileId(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  return cleaned || `file_${Date.now()}`;
}

function resolveUid(userId?: string | null): string | null {
  if (userId) return userId;
  const current = auth.currentUser;
  if (current && current.emailVerified) return current.uid;
  return null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read file.'));
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

export async function saveLocalVaultFile(
  id: string,
  blob: Blob,
  mimeType: string,
  fileName: string
): Promise<void> {
  try {
    const idb = await openVaultDB();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredVaultFile = {
        id,
        blob,
        mimeType,
        fileName,
        savedAt: new Date().toISOString(),
      };
      store.put(record);
      tx.oncomplete = () => {
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        reject(tx.error || new Error('Failed to save file locally.'));
      };
    });
  } catch {
    // Allow cloud upload to proceed even if IndexedDB is blocked in private mode.
  }
}

export async function getLocalVaultFile(id: string): Promise<StoredVaultFile | null> {
  try {
    const idb = await openVaultDB();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        idb.close();
        resolve((req.result as StoredVaultFile) || null);
      };
      req.onerror = () => {
        idb.close();
        reject(req.error || new Error('Failed to load file from local vault.'));
      };
    });
  } catch {
    return null;
  }
}

export async function uploadVaultFileToCloud(
  userId: string,
  id: string,
  blob: Blob,
  mimeType: string,
  fileName: string,
  onProgress?: (done: number, total: number) => void
): Promise<{ synced: boolean; chunkCount: number; error?: string }> {
  const safeId = sanitizeFileId(id);
  const safeMime = (mimeType || 'application/octet-stream').slice(0, 120);
  const safeName = (fileName || 'document').slice(0, 200);

  try {
    const base64 = await blobToBase64(blob);
    if (!base64) {
      return { synced: false, chunkCount: 0, error: 'File appears to be empty.' };
    }
    const totalChunks = Math.ceil(base64.length / BASE64_CHUNK_SIZE);
    if (totalChunks > MAX_CHUNKS) {
      return {
        synced: false,
        chunkCount: 0,
        error: 'File is too large for cloud sync (max ~9.5 MB). Saved on this device.',
      };
    }

    for (let i = 0; i < totalChunks; i += 1) {
      const slice = base64.slice(i * BASE64_CHUNK_SIZE, (i + 1) * BASE64_CHUNK_SIZE);
      const chunkId = `${safeId}_${i}`;
      const chunkRef = doc(db, 'users', userId, 'fileChunks', chunkId);
      const existingSnap = await getDoc(chunkRef);
      if (existingSnap.exists()) {
        await updateDoc(chunkRef, {
          totalChunks,
          mimeType: safeMime,
          fileName: safeName,
          data: slice,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(chunkRef, {
          ownerId: userId,
          fileId: safeId,
          chunkIndex: i,
          totalChunks,
          mimeType: safeMime,
          fileName: safeName,
          data: slice,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      onProgress?.(i + 1, totalChunks);
    }

    return { synced: true, chunkCount: totalChunks };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Cloud upload failed.';
    return { synced: false, chunkCount: 0, error: msg };
  }
}

export async function downloadVaultFileFromCloud(
  userId: string,
  id: string
): Promise<StoredVaultFile | null> {
  const safeId = sanitizeFileId(id);
  try {
    const firstSnap = await getDoc(doc(db, 'users', userId, 'fileChunks', `${safeId}_0`));
    if (!firstSnap.exists()) return null;

    const firstData = firstSnap.data();
    if (typeof firstData.data !== 'string') return null;

    const totalChunks =
      typeof firstData.totalChunks === 'number' && firstData.totalChunks >= 1
        ? Math.min(MAX_CHUNKS, firstData.totalChunks)
        : 1;
    const mimeType =
      typeof firstData.mimeType === 'string' ? firstData.mimeType : 'application/octet-stream';
    const fileName = typeof firstData.fileName === 'string' ? firstData.fileName : 'document';

    const parts: string[] = [firstData.data];

    if (totalChunks > 1) {
      const restSnaps = await Promise.all(
        Array.from({ length: totalChunks - 1 }, (_, idx) =>
          getDoc(doc(db, 'users', userId, 'fileChunks', `${safeId}_${idx + 1}`))
        )
      );
      for (const snap of restSnaps) {
        if (!snap.exists()) return null;
        const chunkData = snap.data();
        if (typeof chunkData.data !== 'string') return null;
        parts.push(chunkData.data);
      }
    }

    const combinedBase64 = parts.join('');
    const blob = base64ToBlob(combinedBase64, mimeType);
    const record: StoredVaultFile = {
      id,
      blob,
      mimeType,
      fileName,
      savedAt: new Date().toISOString(),
    };

    // Cache locally so future opens on this device are instant & offline-ready.
    await saveLocalVaultFile(id, blob, record.mimeType, record.fileName);
    return record;
  } catch (err) {
    console.error('Failed to download cloud document chunk:', err);
    return null;
  }
}

export async function deleteVaultFileFromCloud(userId: string, id: string): Promise<void> {
  const safeId = sanitizeFileId(id);
  try {
    const firstRef = doc(db, 'users', userId, 'fileChunks', `${safeId}_0`);
    const firstSnap = await getDoc(firstRef);
    if (!firstSnap.exists()) return;
    const totalChunks =
      typeof firstSnap.data()?.totalChunks === 'number'
        ? Math.min(MAX_CHUNKS, Math.max(1, firstSnap.data().totalChunks))
        : 1;
    await Promise.all(
      Array.from({ length: totalChunks }, (_, idx) =>
        deleteDoc(doc(db, 'users', userId, 'fileChunks', `${safeId}_${idx}`))
      )
    );
  } catch {
    // Ignore cloud cleanup failures
  }
}

/**
 * Save locally immediately, and if signed in, also sync
 * the full binary file to Firestore chunks so it opens on any device.
 */
export async function saveVaultFile(
  id: string,
  blob: Blob,
  mimeType: string,
  fileName: string,
  userId?: string | null,
  onProgress?: (done: number, total: number) => void
): Promise<{ synced: boolean; chunkCount: number; error?: string }> {
  await saveLocalVaultFile(id, blob, mimeType, fileName);
  const uid = resolveUid(userId);
  if (!uid) {
    return { synced: false, chunkCount: 0 };
  }
  return uploadVaultFileToCloud(uid, id, blob, mimeType, fileName, onProgress);
}

/**
 * Check instant local IndexedDB cache first; if missing (e.g. uploaded on mobile,
 * opened on desktop), automatically download the real file chunks from Firestore
 * and cache them locally.
 */
export async function getVaultFile(
  id: string,
  userId?: string | null
): Promise<StoredVaultFile | null> {
  const local = await getLocalVaultFile(id);
  if (local) return local;
  const uid = resolveUid(userId);
  if (!uid) return null;
  return downloadVaultFileFromCloud(uid, id);
}

export async function deleteVaultFile(id: string, userId?: string | null): Promise<void> {
  try {
    const idb = await openVaultDB();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => {
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        reject(tx.error || new Error('Failed to delete file locally.'));
      };
    });
  } catch {
    // Ignore local cleanup errors
  }
  const uid = resolveUid(userId);
  if (uid) {
    await deleteVaultFileFromCloud(uid, id);
  }
}

/**
 * If a file exists locally in IndexedDB (e.g. uploaded before signing in or offline),
 * push it into Firestore fileChunks so desktop & other devices can open it.
 */
export async function syncLocalVaultFileToCloud(
  id: string,
  userId?: string | null
): Promise<{ synced: boolean; chunkCount: number }> {
  const uid = resolveUid(userId);
  if (!uid) return { synced: false, chunkCount: 0 };
  const local = await getLocalVaultFile(id);
  if (!local || !local.blob) return { synced: false, chunkCount: 0 };
  const res = await uploadVaultFileToCloud(uid, id, local.blob, local.mimeType, local.fileName);
  return { synced: res.synced, chunkCount: res.chunkCount };
}
