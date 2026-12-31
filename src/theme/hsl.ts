/**
 * Colour-token arithmetic: `@sudobility/design` states every colour as an HSL
 * triple, which a drawing that takes a literal colour cannot parse.
 */

/** `"0 0% 45%"`: the shape every `@sudobility/design` colour token has. */
export function hslTripleToHex(triple: string): string {
  const [h = 0, s = 0, l = 0] = triple
    .split(/\s+/)
    .map(part => Number.parseFloat(part));
  const saturation = s / 100;
  const lightness = l / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const second = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const match = lightness - chroma / 2;
  const sector = Math.floor((((h % 360) + 360) % 360) / 60);
  const rgb = [
    [chroma, second, 0],
    [second, chroma, 0],
    [0, chroma, second],
    [0, second, chroma],
    [second, 0, chroma],
    [chroma, 0, second],
  ][sector] ?? [0, 0, 0];
  const hex = rgb
    .map(channel =>
      Math.round((channel + match) * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('');
  return `#${hex}`;
}
