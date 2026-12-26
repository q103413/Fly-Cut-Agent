// Keep caption text out of filter expressions. The same line breaks are used by both encoders.
export function captionText(value) {
  return typeof value === 'string' ? Array.from(value.replace(/[\x00-\x1f\x7f]/g, ' ').trim()).slice(0, 40).join('') : '';
}

export function typeset(value, width, height) {
  const chars = Array.from(captionText(value));
  const size = Math.round(Math.min(width, height) * .047);
  const columns = Math.min(Math.floor(width * .88 / size), 24);
  const lines = [];
  while (chars.length) lines.push(chars.splice(0, columns).join(''));
  return { lines, size, gap: Math.round(size * .25), bottom: Math.round(height * .1) };
}
