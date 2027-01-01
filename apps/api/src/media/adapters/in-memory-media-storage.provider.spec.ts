import { describe, expect, it } from '@jest/globals';
import { InMemoryMediaStorageProvider } from './in-memory-media-storage.provider';

describe('InMemoryMediaStorageProvider', () => {
  it('supports local quarantine, promotion, delivery and deletion', async () => {
    const provider = new InMemoryMediaStorageProvider();
    await provider.putObject('quarantine/key', Buffer.from('image'));
    await expect(provider.readObject('quarantine/key')).resolves.toEqual(Buffer.from('image'));

    const approvedKey = await provider.promoteApprovedObject(
      'asset-1',
      'quarantine/key',
      Buffer.from('processed'),
      'image/png',
    );
    expect(approvedKey).toContain('approved/');
    await expect(provider.readObject(approvedKey)).resolves.toEqual(Buffer.from('processed'));

    const delivery = await provider.issueDeliveryUrl('asset-1', approvedKey);
    expect(delivery.url).toContain('urn:folktuk-media');
    expect(delivery.expiresAt.getTime()).toBeGreaterThan(Date.now());

    await provider.deleteObject(approvedKey);
    await expect(provider.readObject(approvedKey)).rejects.toThrow('Object not found.');
  });
});
