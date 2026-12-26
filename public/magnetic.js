'use strict';
// Curves run between live DOM anchors, so the ends follow rotating cards rather than a fixed path.
const Magnet = (() => {
  const enabled = () => flightMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches && !studioHidden();
  function link(ctx, a, b, t, power, hue) {
    const dx=b.x-a.x, dy=b.y-a.y, distance=Math.hypot(dx,dy);
    if (distance < 13 || !Number.isFinite(distance)) return;
    const nx=-dy/distance, ny=dx/distance;
    const bend=Math.min(76,distance*.32)*(1+power*.5);
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    ctx.lineCap='round';
    for (const sign of [-1,1]) {
      const c=Math.sin(t*2.5+sign)*bend*.5 + sign*bend;
      const mx=(a.x+b.x)/2+c*nx, my=(a.y+b.y)/2+c*ny;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx,my,b.x,b.y);
      ctx.strokeStyle=hue;
      ctx.lineWidth=7;ctx.globalAlpha=.065+power*.08;ctx.stroke();
      ctx.lineWidth=1.1;ctx.globalAlpha=.38+power*.34;ctx.stroke();
      for(let i=0;i<7;i++) {
        const u=((i+.37*sign+8)/7+t*(.55+.09*sign))%1;
        const q=u*u;
        const x=a.x+dx*q+nx*2*c*q*(1-q), y=a.y+dy*q+ny*2*c*q*(1-q);
        const rad=(i%3===0?2.6:1.4)*(1+.42*power);
        ctx.fillStyle=hue;ctx.globalAlpha=.21;
        ctx.beginPath();ctx.arc(x,y,rad*2.6,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#fff6d6';ctx.globalAlpha=.88;
        ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);ctx.fill();
      }
    }
    ctx.restore();
  }
  function deck(canvas) {
    const host=canvas.parentElement;
    const overlay=document.createElement('canvas');
    overlay.className='magnet-field';
    host.append(overlay);
    const ctx=overlay.getContext('2d');
    let pointer;
    host.onpointermove=e=>{
      if (!enabled() || e.pointerType==='touch') return;
      const rect=host.getBoundingClientRect();
      pointer={x:e.clientX-rect.left,y:e.clientY-rect.top};
      host.style.setProperty('--pull-x',((pointer.x/rect.width-.5)*22)+'px');
      host.style.setProperty('--pull-y',((pointer.y/rect.height-.5)*16)+'px');
    };
    host.onpointerleave=()=>{
      pointer=null;
      host.style.removeProperty('--pull-x');
      host.style.removeProperty('--pull-y');
    };
    return (w,h,time,flash)=>{
      if(!ctx || !enabled()) return;
      if(overlay.width!==canvas.width || overlay.height!==canvas.height) {
        overlay.width=canvas.width;overlay.height=canvas.height;
      }
      ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      ctx.clearRect(0,0,w,h);
      const active=host.querySelector('.cut-card[data-depth="0"]');
      if(!active) return;
      const rect=canvas.getBoundingClientRect(),box=active.getBoundingClientRect();
      for(const sign of [-1,1]) {
        const side=sign<0?'left':'right';
        const neighbor=host.querySelector('.cut-card[data-depth="1"][data-side="'+side+'"]')?.getBoundingClientRect();
        const end={x:(sign===1?box.right:box.left)-rect.left,y:box.top-rect.top+box.height*(.5+sign*.29*Math.cos(time*1.85))};
        let pin={x:w*(.5+.46*sign),y:h*(.5+.28*Math.sin(time*2+sign))};
        if(neighbor) {
          pin={x:neighbor.left-rect.left+neighbor.width*(.5+.40*sign),
            y:neighbor.top-rect.top+neighbor.height*(.5+sign*.32*Math.sin(time*1.85))};
        }
        const color=sign<0?'#65ebff':'#ffab57';
        link(ctx,pin,end,time,flash,color);
        if(pointer && (pointer.x-end.x)*sign>0) link(ctx,pointer,end,time,.6,color);
        impact(ctx,end,color,flash);
      }
    };
  }
  function impact(ctx,{x,y},color,power) {
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    ctx.fillStyle='#fff5dc';ctx.shadowColor=color;ctx.shadowBlur=10;
    ctx.beginPath();ctx.arc(x,y,3+power*3,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=color;ctx.lineWidth=1.5;
    ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.stroke();
    if(power>0) {
      ctx.globalAlpha=power;
      const r=9+38*(1-power);
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();
      for(let i=0;i<15;i++){
        const angle=i*2.4, d=r*(1+(i%5)*.21), dx=Math.cos(angle),dy=Math.sin(angle);
        ctx.moveTo(x+d*dx,y+d*dy);
        ctx.lineTo(x+(d+11*power)*dx,y+(d+11*power)*dy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  function fly(tile) {
    if(!enabled() || !tile || !$('rush')) return;
    const to=$('rush').parentNode.getBoundingClientRect(), from=tile.getBoundingClientRect();
    const parent=dlg.getBoundingClientRect();
    if (!to.width || to.bottom<parent.top || to.top>parent.bottom) return;
    const node=tile.querySelector('img').cloneNode();
    node.className='snap-photo';node.alt='';
    node.style.left=from.left-parent.left+dlg.scrollLeft+'px';
    node.style.top=from.top-parent.top+dlg.scrollTop+'px';
    node.style.width=from.width+'px';node.style.height=from.height+'px';
    dlg.append(node);
    const dx=to.left+to.width/2-from.left-from.width/2, dy=to.top+to.height/2-from.top-from.height/2;
    const anim=node.animate([
      {transform:'scale(.82)',opacity:0},
      {transform:'translate('+dx*.2+'px,'+dy*.55+'px) rotate('+(dx<0?-12:12)+'deg)',opacity:1,offset:.37},
      {transform:'translate('+dx+'px,'+dy+'px) scale(1.26)',opacity:0}
    ],{duration:390,easing:'cubic-bezier(.27,.1,.36,1)'});
    anim.onfinish=anim.oncancel=()=>node.remove();
    $('rush').parentNode.animate([{boxShadow:'0 0 0 transparent'},{boxShadow:'0 0 27px #ff964999'},{boxShadow:'0 0 0 transparent'}],{delay:225,duration:355});
  }
  function demo(c, previous, intensity) {
    if(!enabled() || !['magnet','vortex'].includes(c.effect)) return;
    const src=$('rush'), host=src.parentNode;
    const bg=new Image();bg.src=preview(previous||c);bg.className='snap-back';bg.alt='';host.append(bg);
    const duration=Math.min(c.duration*480,640*({soft:.55,bold:1.45}[intensity]||1));
    const options={duration,easing:'cubic-bezier(.18,.75,.21,1)'};
    if(c.effect==='magnet') {
      for(const side of [-1,1]) {
        const piece=document.createElement('div');
        piece.className='snap-half';
        piece.style.clipPath=side===1?'inset(50% 0 0 0)':'inset(0 0 50% 0)';
        const copy=new Image();
        copy.src=src.tagName==='IMG'?src.src:preview(c);
        copy.className='snap-source';copy.style.cssText=src.style.cssText;
        piece.append(copy);host.append(piece);
        piece.animate([{transform:'translate('+side*28+'%,'+side*54+'%)'},{transform:'translate(0,0)'}],options)
          .onfinish=()=>piece.remove();
      }
    } else {
      src.animate([{translate:'88% -18%',rotate:'82deg'},{translate:'-4% -28%',rotate:'25deg',offset:.48},{translate:'0 0',rotate:'0deg'}],options);
      host.insertBefore(bg,src);
    }
    bg.animate([{opacity:1},{opacity:0}],options).onfinish=()=>bg.remove();
  }
  return {link,deck,fly,demo,enabled};
})();
