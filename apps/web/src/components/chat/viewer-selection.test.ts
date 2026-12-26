import { expect, test } from 'vitest';
import { reconcileViewerSelection } from './viewer-selection';

test('keeps the selected image across history loads and finds a neighbor after deletion', () => {
  const selected = { id: 'b', index: 1 };
  expect(reconcileViewerSelection(selected, [{ id: 'older' }, { id: 'a' }, { id: 'b' }])).toEqual({ id: 'b', index: 2 });
  expect(reconcileViewerSelection(selected, [{ id: 'a' }, { id: 'c' }])).toEqual({ id: 'c', index: 1 });
  expect(reconcileViewerSelection(selected, [{ id: 'a' }])).toEqual({ id: 'a', index: 0 });
  expect(reconcileViewerSelection(selected, [])).toBeNull();
});
