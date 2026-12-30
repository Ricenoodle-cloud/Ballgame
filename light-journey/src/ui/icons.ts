const svgNamespace = 'http://www.w3.org/2000/svg';

export function glyph(name: string) {
  const icon = document.createElementNS(svgNamespace, 'svg');
  icon.classList.add('glyph');
  icon.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svgNamespace, 'use');
  use.setAttribute('href', '#glyph-' + name);
  icon.append(use);
  return icon;
}
