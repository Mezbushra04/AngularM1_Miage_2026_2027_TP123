import { describe, expect, it } from 'vitest';
import { squareCrop, resizeToAvatar } from './image-resize';

describe('squareCrop', () => {
  it('centre un carré dans une image paysage', () => {
    expect(squareCrop(400, 200)).toEqual({ sx: 100, sy: 0, side: 200 });
  });
  it('centre un carré dans une image portrait', () => {
    expect(squareCrop(200, 500)).toEqual({ sx: 0, sy: 150, side: 200 });
  });
  it('garde une image déjà carrée', () => {
    expect(squareCrop(300, 300)).toEqual({ sx: 0, sy: 0, side: 300 });
  });
});

describe('resizeToAvatar', () => {
  it('refuse un fichier qui n\'est pas une image acceptée', async () => {
    const file = new File(['x'], 'a.gif', { type: 'image/gif' });
    await expect(resizeToAvatar(file)).rejects.toThrow('JPEG, PNG ou WebP');
  });
});
