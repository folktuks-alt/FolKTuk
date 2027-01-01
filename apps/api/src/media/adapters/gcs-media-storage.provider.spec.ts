import { describe, expect, it, jest } from '@jest/globals';
import { GcsMediaStorageProvider } from './gcs-media-storage.provider';

function createStorageMock() {
  const file = {
    getSignedUrl: jest.fn(),
    getMetadata: jest.fn(),
    download: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const fileFactory = jest.fn(() => file);
  const bucket = jest.fn(() => ({ file: fileFactory }));
  return {
    storage: { bucket } as never,
    file,
    bucket,
    fileFactory,
  };
}

describe('GcsMediaStorageProvider', () => {
  it('creates an exact-object signed upload policy', async () => {
    const { storage, file } = createStorageMock();
    file.getSignedUrl.mockResolvedValue(['https://signed-upload']);
    const provider = new GcsMediaStorageProvider({
      projectId: 'project',
      quarantineBucket: 'quarantine',
      approvedBucket: 'approved',
      signedUrlExpirySeconds: 300,
    }, storage);

    await expect(provider.initiateUpload({
      assetId: 'asset-1',
      ownerId: 'owner-1',
      category: 'PROFILE_PICTURE',
      objectKey: 'quarantine/profile/owner-1/asset-1/avatar',
      declaredMimeType: 'image/png',
      declaredSizeBytes: 100,
    })).resolves.toEqual(expect.objectContaining({
      uploadUrl: 'https://signed-upload',
      uploadHeaders: expect.objectContaining({
        'x-goog-meta-assetid': 'asset-1',
      }),
    }));
    expect(file.getSignedUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        version: 'v4',
        action: 'write',
        contentType: 'image/png',
      }),
    );
  });

  it('promotes processed bytes to the approved bucket and deletes quarantine', async () => {
    const { storage, file, fileFactory } = createStorageMock();
    const provider = new GcsMediaStorageProvider({
      projectId: 'project',
      quarantineBucket: 'quarantine',
      approvedBucket: 'approved',
      signedUrlExpirySeconds: 300,
    }, storage);

    await expect(provider.promoteApprovedObject(
      'asset-1',
      'quarantine/profile/owner-1/asset-1/avatar',
      Buffer.from('processed'),
      'image/png',
      '123',
    )).resolves.toBe('approved/profile/owner-1/asset-1/avatar');
    expect(file.save).toHaveBeenCalledWith(
      Buffer.from('processed'),
      expect.objectContaining({
        resumable: false,
        metadata: expect.objectContaining({
          contentType: 'image/png',
        }),
      }),
    );
    expect(file.delete).toHaveBeenCalledWith({ ignoreNotFound: true });
    expect(fileFactory).toHaveBeenCalledWith(
      'quarantine/profile/owner-1/asset-1/avatar',
      { generation: '123' },
    );
  });

  it('rejects an upload policy for a non-quarantine object key', async () => {
    const { storage } = createStorageMock();
    const provider = new GcsMediaStorageProvider({
      projectId: 'project',
      quarantineBucket: 'quarantine',
      approvedBucket: 'approved',
      signedUrlExpirySeconds: 300,
    }, storage);

    await expect(provider.initiateUpload({
      assetId: 'asset-1',
      ownerId: 'owner-1',
      category: 'PROFILE_PICTURE',
      objectKey: 'approved/asset',
      declaredMimeType: 'image/png',
      declaredSizeBytes: 100,
    })).rejects.toMatchObject({ status: 503 });
  });

  it('rejects an upload policy with mismatched category, asset or MIME', async () => {
    const { storage } = createStorageMock();
    const provider = new GcsMediaStorageProvider({
      projectId: 'project',
      quarantineBucket: 'quarantine',
      approvedBucket: 'approved',
      signedUrlExpirySeconds: 300,
    }, storage);

    await expect(provider.initiateUpload({
      assetId: 'asset-1',
      ownerId: 'owner-1',
      category: 'PROFILE_PICTURE',
      objectKey: 'quarantine/profile/owner-1/other/avatar',
      declaredMimeType: 'image/png',
      declaredSizeBytes: 100,
    })).rejects.toMatchObject({ status: 503 });

    await expect(provider.initiateUpload({
      assetId: 'asset-1',
      ownerId: 'owner-1',
      category: 'PROFILE_PICTURE',
      objectKey: 'quarantine/profile/owner-1/asset-1/avatar',
      declaredMimeType: 'image/gif',
      declaredSizeBytes: 100,
    })).rejects.toMatchObject({ status: 503 });
  });

  it('verifies upload ownership metadata before completion', async () => {
    const { storage, file } = createStorageMock();
    file.getMetadata.mockResolvedValue([{
      metadata: { assetid: 'asset-1', state: 'quarantine' },
      generation: '123',
    }]);
    const provider = new GcsMediaStorageProvider({
      projectId: 'project',
      quarantineBucket: 'quarantine',
      approvedBucket: 'approved',
      signedUrlExpirySeconds: 300,
    }, storage);

    await expect(provider.completeUpload(
      'asset-1',
      'quarantine/profile/owner-1/asset-1/avatar',
      '123',
    )).resolves.toBeUndefined();
  });

  it('reads the exact object generation', async () => {
    const { storage, file, fileFactory } = createStorageMock();
    file.download.mockResolvedValue([Buffer.from('image')]);
    const provider = new GcsMediaStorageProvider({
      projectId: 'project',
      quarantineBucket: 'quarantine',
      approvedBucket: 'approved',
      signedUrlExpirySeconds: 300,
    }, storage);

    await expect(provider.readObject('quarantine/key', '123'))
      .resolves.toEqual(Buffer.from('image'));
    expect(fileFactory).toHaveBeenCalledWith(
      'quarantine/key',
      { generation: '123' },
    );
  });

  it('rejects a mismatched object generation', async () => {
    const { storage, file } = createStorageMock();
    file.getMetadata.mockResolvedValue([{
      metadata: { assetid: 'asset-1', state: 'quarantine' },
      generation: '123',
    }]);
    const provider = new GcsMediaStorageProvider({
      projectId: 'project',
      quarantineBucket: 'quarantine',
      approvedBucket: 'approved',
      signedUrlExpirySeconds: 300,
    }, storage);

    await expect(provider.completeUpload(
      'asset-1',
      'quarantine/profile/owner-1/asset-1/avatar',
      '124',
    )).rejects.toMatchObject({ status: 503 });
  });

  it('requires approved ownership metadata and exact content type for delivery', async () => {
    const { storage, file } = createStorageMock();
    file.getMetadata.mockResolvedValue([{
      metadata: { assetId: 'asset-1', state: 'approved' },
      contentType: 'image/png',
    }]);
    file.getSignedUrl.mockResolvedValue(['https://signed-delivery']);
    const provider = new GcsMediaStorageProvider({
      projectId: 'project',
      quarantineBucket: 'quarantine',
      approvedBucket: 'approved',
      signedUrlExpirySeconds: 300,
    }, storage);

    await expect(provider.issueDeliveryUrl(
      'asset-1',
      'approved/profile/owner-1/asset-1/avatar',
    )).resolves.toEqual(expect.objectContaining({
      url: 'https://signed-delivery',
    }));
    expect(file.getSignedUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        responseType: 'image/png',
      }),
    );
  });

  it('rolls back approved promotion when quarantine cleanup fails', async () => {
    const { storage, file } = createStorageMock();
    file.delete
      .mockRejectedValueOnce(new Error('cleanup failed'))
      .mockResolvedValueOnce(undefined);
    const provider = new GcsMediaStorageProvider({
      projectId: 'project',
      quarantineBucket: 'quarantine',
      approvedBucket: 'approved',
      signedUrlExpirySeconds: 300,
    }, storage);

    await expect(provider.promoteApprovedObject(
      'asset-1',
      'quarantine/profile/owner-1/asset-1/avatar',
      Buffer.from('processed'),
      'image/png',
    )).rejects.toThrow('cleanup failed');
    expect(file.delete).toHaveBeenCalledTimes(2);
  });
});
