import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Switch } from './switch';

test('control-only switches reserve non-overlapping touch height and a 44px hit area', () => {
  const markup = renderToStaticMarkup(<Switch label="Enabled" checked={false} onToggle={() => {}} controlOnly />);
  expect(markup).toContain('pointer-coarse:min-h-11');
  expect(markup).toContain('pointer-coarse:before:h-11');
  expect(markup).toContain('pointer-coarse:before:w-11');
});
