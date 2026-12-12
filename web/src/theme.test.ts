import { describe, expect, it } from 'vitest';
import css from './index.css?raw';

/** Reads the tokens from the stylesheet itself, so the test cannot drift from the theme. */
function token(name: string): string {
  const value = new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`).exec(css)?.[1];
  if (!value) throw new Error(`--${name} is not a hex colour in index.css`);
  return value;
}

/** Relative luminance and contrast ratio as WCAG 2.x defines them. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(token(a)), luminance(token(b))].sort((x, y) => x - y) as [
    number,
    number,
  ];
  return (light + 0.05) / (dark + 0.05);
}

const SURFACES = ['bg', 'surface', 'surface-raised', 'surface-hover'];
const TEXT = ['text', 'text-muted', 'text-subtle', 'accent', 'success', 'danger'];

describe('theme contrast', () => {
  it.each(TEXT.flatMap((text) => SURFACES.map((surface) => [text, surface] as const)))(
    '--%s on --%s is at least 4.5:1',
    (text, surface) => {
      expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('keeps the label of a primary button readable', () => {
    expect(contrast('accent-contrast', 'accent')).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['chart-neutral', 'chart-accent'])('--%s is at least 3:1 on a chart surface', (mark) => {
    expect(contrast(mark, 'surface')).toBeGreaterThanOrEqual(3);
  });
});
