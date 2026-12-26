// Keep caption text out of filter expressions. The same line breaks are used by both encoders.
export function captionText(value) {
  return typeof value === 'string' ? Array.from(value.replace(/[\x00-\x1f\x7f]/g, ' ').trim()).slice(0, 40).join('') : '';
}

// Clip and sanitize before sending timing data to either encoder or saved works.
export function sourceCues(clip) {
  const start = Math.round(clip.start*25), end = start + Math.round(clip.duration*25);
  if (!Array.isArray(clip.cues)) return [];
  let last = start;
  return clip.cues.flatMap(cue => {
    if (!Number.isSafeInteger(cue?.a) || !Number.isSafeInteger(cue.b)) return [];
    const a = Math.max(start, cue.a), b = Math.min(end, cue.b);
    if (a>=b || a<last) return [];
    let text = cue.text, words;
    if (Array.isArray(cue.words)) {
      words = cue.words.flatMap(word => {
        if (!Array.isArray(word)) return [];
        const [s,e,t] = word;
        if (!Number.isSafeInteger(s) || !Number.isSafeInteger(e) || s>=e ||
            s>=b || e<=a || typeof t!=='string') return [];
        return [[Math.max(a,s),Math.min(b,e), t.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,80)]];
      });
      text = words.map(w=>w[2]).join('');
    }
    const title = captionText(text);
    if (!title) return [];
    last = b;
    return [{a,b,text:title,...(words && text.trim()===title ? {words} : {})}];
  });
}

export function sourcePauses(clip) {
  const start=Math.round(clip.start*25), end=start+Math.round(clip.duration*25);
  if (!Array.isArray(clip.pauses)) return [];
  return clip.pauses.flatMap(range=>{
    if (!Array.isArray(range) || !range.slice(0,2).every(Number.isSafeInteger)) return [];
    const a=Math.max(start,range[0]), b=Math.min(end,range[1]);
    return b-a>=8 ? [[a,b]] : [];
  });
}

export function typeset(value, width, height) {
  const chars = Array.from(captionText(value));
  const size = Math.round(Math.min(width, height) * .047);
  const columns = Math.min(Math.floor(width * .88 / size), 24);
  const lines = [];
  while (chars.length) lines.push(chars.splice(0, columns).join(''));
  return { lines, size, gap: Math.round(size * .25), bottom: Math.round(height * .1) };
}
