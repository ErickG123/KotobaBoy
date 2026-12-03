import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { openStreamingLocalZip, readZipEntryBytes } from './streaming-zip-reader.util';

describe('bounded streaming ZIP reader', () => {
  it('aborts an entry while its DEFLATE worker is reading output', async () => {
    const payload = new Uint8Array(2 * 1024 * 1024);
    let state = 0x12345678;
    for (let index = 0; index < payload.length; index += 1) {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      payload[index] = state & 0xff;
    }
    const compressed = zipSync({ 'OPS/chapter.xhtml': [payload, { level: 6 }] }, { level: 6 });
    const file = new File([compressed], 'cancel.epub');
    const archive = await openStreamingLocalZip(file, {
      maxBytes: 3 * 1024 * 1024,
      maxEntries: 10,
    });
    const entry = archive.entries[0];
    expect(entry).toBeDefined();
    if (!entry) throw new Error('Fixture ZIP entry was not indexed.');

    const controller = new AbortController();
    try {
      const reading = readZipEntryBytes(entry, 3 * 1024 * 1024, controller.signal);
      setTimeout(() => controller.abort(), 0);

      await expect(reading).rejects.toMatchObject({ name: 'AbortError' });
    } finally {
      archive.dispose();
    }
  });
});
