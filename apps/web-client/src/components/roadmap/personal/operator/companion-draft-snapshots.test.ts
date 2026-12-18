import { describe, expect, it, vi } from 'vitest';
import {
  clearBrowserCompanionDraftSnapshot,
  companionDraftSnapshotKey,
  readBrowserCompanionDraftSnapshot,
  readCompanionDraftSnapshot,
  writeBrowserCompanionDraftSnapshot,
  writeCompanionDraftSnapshot,
} from './companion-draft-snapshots';

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
}

describe('conversation-scoped composer drafts', () => {
  it('isolates snapshots by actor and conversation and restores valid source references', () => {
    const storage = memoryStorage();
    const source = { kind: 'PUBLIC_ROADMAP', id: 'backend-engineer' } as const;
    const key = companionDraftSnapshotKey('actor-a', 'conversation-a');

    writeCompanionDraftSnapshot(storage, key, { text: 'Compare the two approaches', contextRefs: [source] });

    expect(readCompanionDraftSnapshot(storage, key)).toEqual({ text: 'Compare the two approaches', contextRefs: [source] });
    expect(readCompanionDraftSnapshot(storage, companionDraftSnapshotKey('actor-a', 'conversation-b'))).toBeNull();
    expect(readCompanionDraftSnapshot(storage, companionDraftSnapshotKey('actor-b', 'conversation-a'))).toBeNull();
  });

  it('drops malformed snapshots and removes an empty draft without sources', () => {
    const storage = memoryStorage();
    const key = companionDraftSnapshotKey('actor-a', 'conversation-a');
    storage.setItem(key, '{broken');
    expect(readCompanionDraftSnapshot(storage, key)).toBeNull();

    writeCompanionDraftSnapshot(storage, key, { text: '', contextRefs: [] });
    expect(storage.getItem(key)).toBeNull();
  });

  it('clears a temporary new-chat snapshot after acceptance', () => {
    const storage = memoryStorage();
    const key = companionDraftSnapshotKey('actor-a', '');
    vi.stubGlobal('window', { sessionStorage: storage });
    try {
      writeBrowserCompanionDraftSnapshot('actor-a', '', { text: 'Sent once' });
      expect(storage.getItem(key)).not.toBeNull();
      clearBrowserCompanionDraftSnapshot('actor-a', '');
      expect(storage.getItem(key)).toBeNull();
    } finally { vi.unstubAllGlobals(); }
  });

  it('treats blocked sessionStorage access as a best-effort miss', () => {
    const blockedWindow = Object.defineProperty({}, 'sessionStorage', {
      get() { throw new DOMException('blocked', 'SecurityError'); },
    });
    vi.stubGlobal('window', blockedWindow);
    try {
      expect(readBrowserCompanionDraftSnapshot('actor-a', 'conversation-a')).toBeNull();
      expect(() => writeBrowserCompanionDraftSnapshot('actor-a', 'conversation-a', { text: 'Draft' })).not.toThrow();
      expect(() => clearBrowserCompanionDraftSnapshot('actor-a', 'conversation-a')).not.toThrow();
    } finally { vi.unstubAllGlobals(); }
  });
});
