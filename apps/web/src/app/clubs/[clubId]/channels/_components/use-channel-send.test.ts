import { afterEach, describe, expect, test, vi } from 'vitest';
import { readChatImageDimensions } from './use-channel-send';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('chat image upload dimensions', () => {
  test('reads previewable image dimensions and releases the decoded bitmap', async () => {
    const close = vi.fn();
    const createImageBitmap = vi.fn(async () => ({
      width: 1280,
      height: 720,
      close,
    }));
    vi.stubGlobal('createImageBitmap', createImageBitmap);
    const file = new File(['image'], 'photo.png', { type: 'image/png' });

    await expect(readChatImageDimensions(file)).resolves.toEqual({
      width: 1280,
      height: 720,
    });
    expect(createImageBitmap).toHaveBeenCalledWith(file);
    expect(close).toHaveBeenCalledOnce();
  });

  test('leaves non-images and unsupported decoders unmeasured', async () => {
    const createImageBitmap = vi.fn();
    vi.stubGlobal('createImageBitmap', createImageBitmap);
    const pdf = new File(['pdf'], 'notes.pdf', { type: 'application/pdf' });

    await expect(readChatImageDimensions(pdf)).resolves.toEqual({});
    expect(createImageBitmap).not.toHaveBeenCalled();

    vi.stubGlobal('createImageBitmap', undefined);
    const image = new File(['image'], 'photo.jpg', { type: 'image/jpeg' });
    await expect(readChatImageDimensions(image)).resolves.toEqual({});
  });

  test('drops failed or invalid decodes without rejecting the upload', async () => {
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 0, height: 720, close })),
    );
    const file = new File(['image'], 'photo.webp', { type: 'image/webp' });
    await expect(readChatImageDimensions(file)).resolves.toEqual({});
    expect(close).toHaveBeenCalledOnce();

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new Error('decode failed');
      }),
    );
    await expect(readChatImageDimensions(file)).resolves.toEqual({});
  });
});
