export function framing(clip) {
  return {
    push: clip.push === true && clip.fit !== 'contain',
    rotation: [90, 180, 270].includes(clip.rotation) ? clip.rotation : 0,
    pan: Number.isFinite(clip.pan) ? Math.min(1, Math.max(0, clip.pan)) : .5,
    fit: clip.fit === 'contain' ? 'contain' : 'cover',
  };
}

// Compute the placement in canvas coordinates after rotating the source.
export function paintSource(ctx, img, clip, scale = 1) {
  const { width, height } = ctx.canvas;
  const { rotation, fit, pan } = framing(clip);
  const sideways = rotation % 180 !== 0;
  const w = sideways ? img.height : img.width;
  const h = sideways ? img.width : img.height;
  const k = (fit === 'contain' ? Math.min : Math.max)(width / w, height / h);
  const anchor = fit === 'contain' ? .5 : pan;
  ctx.save();
  ctx.fillStyle = 'black';
  ctx.fillRect(0,0,width,height);
  if (scale !== 1) {
    ctx.translate(width/2, height/2);
    ctx.scale(scale, scale);
    ctx.translate(-width/2, -height/2);
  }
  ctx.translate((width - w*k)*anchor+w*k/2, (height - h*k)*anchor+h*k/2);
  ctx.rotate(rotation * Math.PI/180);
  ctx.drawImage(img,-img.width*k/2,-img.height*k/2,img.width*k,img.height*k);
  ctx.restore();
}
