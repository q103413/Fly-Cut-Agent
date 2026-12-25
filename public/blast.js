'use strict';

// Scenes share the composition clock. Positions are normalized so resizing,
// pausing or changing scenes never leaves timers or emitters behind.
function blastScene(mode, ctx, front, glow, stroke) {
  const tau = Math.PI * 2;
  const fire = mode === 'blast', storm = mode === 'storm', blade = mode === 'blade', bloom = mode === 'bloom';
  const palette = fire ? ['#ff5320','#ffb22e','#ff3547','#fff49d'] :
    storm ? ['#5aacff','#61fdff','#998aff','#e5fffe'] :
    blade ? ['#47ffc1','#59efff','#ff61db','#ccff99'] : ['#ff62b8','#47dfff','#ffca50','#ac80ff','#48ffbc'];
  const fract = n => n - Math.floor(n);
  const rand = n => fract(Math.sin(n*113.4 + 128.3)*45672.4);
  const bound = (n, a, b) => Math.max(a, Math.min(b,n));
  const events = [], explosions = [], particles = [];
  const targets = Array.from({length: blade ? 8 : 10}, (_,i) => ({ i, x: 0, y: 0, ready: 0 }));
  let w, h, unit, t = 0, auto = .3, lastTap = -3, lastScore = -4, count = 0, combo = 0, serial = 0, shake = 0;
  let cueAt = -1, clip = 0, lastImpact = -1, overdrive = -2;
  function rect(color,x,y,a,b) {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,a,b);
  }
  function shape(fill, edge, width, ...xy) {
    ctx.beginPath();
    for (let i = 0; i < xy.length; i += 2) ctx.lineTo(xy[i], xy[i+1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) stroke(ctx, edge, width, 1);
  }
  function ring(c,x,y,r,color,width=1,alpha=1,aspect=1,offset=0,arc=tau) {
    c.beginPath();
    c.ellipse(x,y,r,r*aspect,0,offset,offset+arc);
    stroke(c,color,width,alpha);
  }
  function line(c,x,y,X,Y,color,width,alpha) {
    c.beginPath();
    c.moveTo(x,y);
    c.lineTo(X,Y);
    stroke(c,color,width,alpha);
  }
  function gradient(...colors) {
    const g = ctx.createLinearGradient(0,0,0,h);
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    rect(g,-10,-10,w+20,h+20);
  }
  function backdrop(beat) {
    if (fire) gradient('#110816','#4a1020','#fa5822','#420f16');
    if (storm) gradient('#0b0c33','#4732a7','#3478d5','#060821');
    if (blade) gradient('#040d29','#093742','#0b6558','#031622');
    if (bloom) gradient('#040521','#241451','#9e4287','#190f42');
    const horizon = h*(bloom ? .78 : .84);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx,w*.75,h*.28,h*.45,palette[1],.18+beat*.15);
    if (bloom || blade) {
      const x=w*(blade ? .18 : .8), y=.26*h, r=h*(blade ? .145 : .083);
      glow(ctx,x,y,r*2,palette[1],.64);
      ring(ctx,x,y,r,palette[1],unit*2,.9);
      if (blade) {
        for (let i=-8;i<=8;i++) {
          const dx = Math.sqrt(81-i*i)/9*r;
          line(ctx,x-dx,y+i*r/9,x+dx,y+i*r/9,'#49ffaa',r/12,.44-i/29);
        }
      } else {
        ctx.beginPath();
        ctx.arc(x,y,r*.94,0,tau);
        ctx.arc(x+r*.33,y-r*.21,r*.8,0,tau,true);
        ctx.fillStyle='#ffeeba';
        ctx.fill('evenodd');
      }
    }
    for (let i=0;i<(storm?125:72);i++) {
      const speed=.3+rand(i+3), x=fract(rand(i)-t*speed*(storm ? .12:.013))*w;
      const y=fract(rand(i+22)+t*speed*(storm?1.2:fire?-.25:-.05))*h;
      if (storm) line(ctx,x,y,x-5*unit,y+22*unit,'#90ceff',.8,.21*speed);
      else {
        ctx.globalAlpha=.38+.3*Math.sin(i+t*speed*4);
        rect(fire?'#ffb14b':'#c9fff7',x,y,unit*1.85,(fire?6:2)*unit);
      }
    }
    ctx.restore();
    if (storm || bloom) {
      // Two layers of towers and a lit river, with animated reflected strips.
      for (let layer=0;layer<2;layer++) {
        const gap = Math.max(w/44,17*unit);
        for (let i=-1;i<w/gap+1;i++) {
          const x=(i-fract(t*.08*(layer+1)))*gap;
          const tall=(.035+rand(i+layer*81)*(layer ? .16:.32))*h*(bloom ? .58:1);
          const y=horizon-tall;
          const shade=layer?'#0a102e':bloom?'#39205a':'#202565';
          rect(shade,x,y,gap+1,tall+2);
          if (i%3===0) {
            rect(shade,x+gap*.45,y-tall*.24,2,tall*.25);
            rect('#ff7aaa',x+gap*.45,y-tall*.24,2,2);
          }
          if (layer) {
            rect(palette[(i+4)%4],x+2,y+2,gap*.58,1.5);
            for(let j=1;j<tall/(10*unit);j++) {
              if (rand(i*23+j)>.3) rect('#88ccff78',x+3,y+j*10*unit,gap*.33,2*unit);
            }
          }
        }
      }
      rect('#090e2d',-10,horizon,w+20,h);
      line(ctx,0,horizon,w,horizon,palette[1],2,.7);
      for (let i=0;i<94;i++) {
        const z=fract(rand(i)+t*.085), x=rand(73+i)*w+Math.sin(i+t*4)*z*17;
        rect(palette[i%4]+'66',x,horizon+z*(h-horizon),z*22*unit+2,1+unit*z);
      }
    } else {
      for (let k=0;k<3;k++) {
        const ridge = [-12,h+14];
        const step = w/(14+k*3);
        for (let i=-1;i<=w/step+2;i++) {
          const x=(i-fract(t*(k+1)*.12))*step;
          const y=h*(.68+.083*k-(.08+rand(i+Math.floor(t*(k+1)*.12)+k*31)*.25));
          ridge.push(x,y);
        }
        ridge.push(w+12,h+14);
        shape((fire?['#7c1c22','#421324','#180f20']:['#135456','#102e40','#091329'])[k],
          fire?'#ff663d':'#2dbc99',1.2,...ridge);
      }
      rect(fire?'#260f1f':'#04182a',-10,h*.73,w+20,h);
      for(let i=-15;i<=15;i++) line(ctx,w*.5,h*.73,w*(.5+i*.075),h+9,palette[0],1.1,.45);
      for(let i=0;i<9;i++) {
        const y=h*(.73+.33*fract(i/9+t*.29)**2);
        line(ctx,0,y,w,y,palette[0],1.5,.5);
      }
      glow(ctx,w*.5,h*.73,w*.8,palette[0],.92,h*.083);
      ctx.globalAlpha=1;
    }
  }

  function target(o) {
    const i=o.i, phase=i*2.4 + t*(i%2?1:-1);
    const lane=i%2, slots=targets.length/2;
    o.x=(.5+Math.floor(i/2))/slots+Math.sin(phase)*.034;
    o.y=lane ? .7+.08*Math.sin(phase*1.37) : .36+.13*Math.cos(phase*.94);
    if (!lane && Math.abs(o.x-.5)<.21) o.y=.59+.05*Math.cos(phase);
    if (o.ready>t) return;
    const r=unit*(lane?28:21)*Math.min(1,(t-o.ready)*5+.1);
    ctx.save();
    ctx.translate(o.x*w,o.y*h);
    const c = palette[i%3];
    glow(ctx,0,0,r*2.7,c,.53);
    ctx.globalAlpha=1;
    if (blade) {
      ctx.rotate(Math.sin(phase)*.8);
      ctx.scale(r,r);
      shape('#08678d','#defbff',.05,-1,-.3,-.37,-1,.55,-1,1,-.3,0,1.43);
      shape(c,null,0,-1,-.3,0,1.43,-.4,-.3);
      shape('#ffffff',null,0,-.37,-1,-.4,-.3,.5,-.3);
      shape(c,null,0,-.4,-.3,0,1.43,.5,-.3);
      shape('#fff7',null,0,.55,-1,.5,-.3,1,-.3);
      line(ctx,-1,-.3,1,-.3,'#ffffff',.068,1);
    } else if (storm) {
      ctx.scale(r,r);
      ctx.rotate(.16*Math.sin(phase*2));
      shape('#152761','#b4edff',.055,-1.5,-.5,-.4,-.25,0,-.6,.4,-.25,1.5,-.5,1,.29,0,.66,-1,.29);
      for (const s of [-1,1]) {
        line(ctx,s*.73,.31,s*.83,.95,'#77e7ff',.12,.93);
        line(ctx,s*.72,-.24,s*1.3,-.31,c,.09,1);
      }
      glow(ctx,0,0,1.38,'#ff389a',1,.65);
      ring(ctx,0,0,.27,'#fff3ff',.12);
    } else {
      ctx.rotate(phase*.76);
      ctx.beginPath();
      ctx.arc(0,0,r,0,tau);
      ctx.fillStyle='#230d23';
      ctx.fill();
      ring(ctx,0,0,r,'#ffb861',1.3,.91);
      for (let k=0;k<6;k++) ring(ctx,0,0,r*.8,c,r*.18,.97,1,tau*k/6,.74);
      ring(ctx,0,0,r*.53,'#ffb444',1.5);
      glow(ctx,0,0,r*.89,'#ff651e',1);
      ring(ctx,0,0,r*.22,'#fff29c',r*.24);
      glow(ctx,0,0,r*1.7,'#ffde81',.95,2.5*unit);
    }
    ctx.restore();
  }
  function schedule(x,y,delay,power,manual) {
    if(events.length>=22) return;
    const n=++serial;
    events.push({ x,y,start:t+delay,n,power,manual,color:palette[n%palette.length] });
  }
  function aim(x,y,manual) {
    if (bloom) {
      schedule(x,Math.min(y,.72),.36,manual?1.25:1,manual);
      return;
    }
    let closest, distance=Infinity;
    for(const o of targets) {
      if(o.ready>t) continue;
      const d=Math.hypot((o.x-x)*w,(o.y-y)*h);
      if (d<distance) { closest=o; distance=d; }
    }
    const hit=closest && (!manual || distance<Math.max(43*unit,h*.14));
    if (hit) {
      x=closest.x; y=closest.y;
      closest.ready=t+1.3;
    }
    schedule(x,y,0,manual?1.24:.89,manual && hit);
    if (!hit) return;
    // Chain from one surviving target to the next. A target cannot be hit twice.
    for(let level=1;level<=(fire?3:storm?2:1);level++) {
      let next, best=Math.min(w*.38,h*.91);
      for (const o of targets) {
        if(o.ready>t) continue;
        const d=Math.hypot((o.x-x)*w,(o.y-y)*h);
        if(d<best) { best=d; next=o; }
      }
      if(!next) break;
      next.ready=t+1.05+level*.14;
      schedule(next.x,next.y,level*.135,.84,manual);
      x=next.x; y=next.y;
    }
  }
  function impact(e) {
    const {x,y,n,power,color,manual}=e;
    if (manual) {
      combo=t-lastScore<1.45 ? combo+1 : 1;
      lastScore=t;
      count+=combo*100;
      if(combo%5===0 && t-overdrive>1) {
        overdrive=t;
        // The bonus chain is visual only. It cannot award itself more hits.
        for (let j=0;j<5;j++) schedule(.1+.2*j,.55+.18*Math.sin(j*2.2),.04+.085*j,1.18,false);
      }
    }
    e.start=t;
    lastImpact=t;
    shake=Math.max(shake,(bloom ? .65:blade?3:fire?7:4)*power);
    if(explosions.length===10) explosions.shift();
    explosions.push(e);
    const amount=Math.round((bloom?108:fire?54:34)*(w<550 ? .68:1)*power);
    for(let i=0;i<amount;i++) {
      const seed=n*183+i;
      const a=tau*(i+.5*rand(seed))/amount;
      let speed=(bloom?1.25:.66+rand(seed+1)*1.53)*power;
      let vx=Math.cos(a), vy=Math.sin(a);
      if(bloom) {
        if (n%3===0) { // Heart shell
          vx=Math.sin(a)**3;
          vy=-(13*Math.cos(a)-5*Math.cos(a*2)-2*Math.cos(3*a)-Math.cos(4*a))/16;
        } else if(n%3===1 && i%2===0) {
          vy=vy*.32-vx*.34;
          speed*=1.4;
        } else speed*=.48+rand(seed+21)*.54;
      }
      const life=(bloom?1.05:.42)+rand(seed+56)*.51;
      particles.push({x,y,vx:vx*speed,vy:vy*speed-(fire ? .42:.2),life,start:t,
        color:bloom?(i%5?color:'#fff4bc'):palette[i%palette.length],
        size:rand(seed+25)*2.5+1,shard:!bloom && i%4===0,spin:a});
    }
    const cap=w<550?250:510;
    if(particles.length>cap) particles.splice(0,particles.length-cap);
  }
  function emit() {
    for(let i=particles.length-1;i>=0;i--) {
      const p=particles[i], age=t-p.start, f=age/p.life;
      if(f>=1) {particles.splice(i,1);continue;}
      const drag=bloom?3.2:4.6, gravity=bloom ? .107:.48;
      const u=(1-Math.exp(-age*drag))/drag;
      const X=p.x*w+p.vx*u*h, Y=p.y*h+(p.vy*u+gravity*age*age)*h;
      const tail=(1-Math.exp(-Math.max(0,age-(bloom ? .092:.042))*drag))/drag;
      const prevX=p.x*w+p.vx*tail*h, prevY=p.y*h+(p.vy*tail+gravity*Math.max(0,age-.05)**2)*h;
      const alpha=(1-f)**.78, size=p.size*unit;
      if (p.shard) {
        front.save();
        front.translate(X,Y);
        front.rotate(p.spin+age*8);
        front.globalAlpha=alpha;
        front.fillStyle=p.color;
        front.beginPath();
        front.moveTo(-size*2,-size);
        front.lineTo(size*3.8,0);
        front.lineTo(-size,size*1.5);
        front.fill();
        front.restore();
      } else {
        line(front,prevX,prevY,X,Y,p.color,size*.84,alpha);
        if (p.size>2.3) glow(front,X,Y,size*3.8,p.color,alpha*.9);
      }
    }
  }
  function bolt(x,y,n,alpha) {
    const start=x+Math.cos(n*12)*h*.31;
    let prev=start;
    const segments=16;
    front.beginPath();
    front.moveTo(start,0);
    for(let i=1;i<=segments;i++) {
      const f=i/segments, seed=i+n*39;
      const a=start+(x-start)*f+(rand(seed)-.5)*h*.19*Math.sin(f*Math.PI);
      const b=y*f;
      front.lineTo(a,b);
      if(i%4===1) {
        const dx=(prev-a)*1.4;
        front.lineTo(a+dx,b+15*unit);
        front.lineTo(a+dx*.6,b+29*unit);
        front.lineTo(a+dx*1.85,b+49*unit);
        front.moveTo(a,b);
      }
      prev=a;
    }
    stroke(front,'#4868ff',17*unit,alpha*.27);
    stroke(front,'#47aaff',7*unit,alpha*.65);
    stroke(front,'#e1ffff',2.2*unit,alpha);
  }
  function explosion(e) {
    const age=t-e.start, f=age/.78, alpha=(1-f)**2;
    const x=e.x*w, y=e.y*h, r=(1-(1-f)**4)*h*.42*e.power;
    const c=fire?'#ff771a':storm?'#4dbeff':e.color;
    if(storm && f<.6) bolt(x,y,e.n,alpha*1.7);
    if(blade) {
      front.save();
      front.translate(x,y);
      front.rotate((e.n%2?-.48:.48)+.15*Math.sin(e.n));
      const d=Math.min(1,f*6)*w*.56;
      front.beginPath();
      front.moveTo(-d,h*.13);
      front.quadraticCurveTo(-d*.1,-h*.083,d,h*.043);
      front.quadraticCurveTo(d*.07,-h*.135,-d,h*.13);
      front.fillStyle='#eaffff';
      front.globalAlpha=alpha;
      front.fill();
      stroke(front,'#58ffcd',unit*12,.29*alpha);
      stroke(front,'#f7ffff',2*unit,alpha);
      front.restore();
    }
    if (fire) {
      // A ring of hot gas rolls outwards, cooling into sparks.
      for (let j=0;j<12;j++) {
        const a=j*tau/12, d=r*(.33+rand(j+e.n)*.29);
        glow(ctx,x+Math.cos(a)*d,y+Math.sin(a)*d-age*h*.23,h*(.12+.13*rand(j+17)),
          j%2?'#ff7119':'#ff2916',alpha*1.12);
      }
      ring(front,x,y,r*.95,'#ff4c1a',unit*11,alpha*.25);
      ring(front,x,y,r,'#ffde71',unit*2,alpha);
      for(let j=0;j<6;j++) ring(front,x,y,r*1.14,'#ffae69',unit*3,alpha*.8,1,j*tau/6+f,.76);
    }
    if (!bloom) {
      ring(front,x,y,r*1.55,c,unit*4,alpha,.24);
      ring(front,x,y,r*.83,'#efffff',unit*1.8,alpha);
    } else {
      for(let j=0;j<15;j++) {
        const u=j/15;
        glow(ctx,x+Math.sin(t*7+j)*w*.016,h*(.79+.21*u),r*(.13+.43*rand(j)),c,alpha*.55,unit*3);
      }
    }
    const flash=Math.exp(-age*11);
    glow(front,x,y,h*(bloom ? .25:.56),c,flash);
    glow(front,x,y,h*.2,'#fff3be',flash);
    glow(front,x,y,h*.93,c,flash,unit*6);
  }
  function rush() {
    const age=t-overdrive;
    if (age>=.94) return;
    const fade=(1-age/.94)**1.4;
    // Sweep in from the perimeter, leaving the central shot readable.
    for (let i=0;i<54;i++) {
      const a=tau*i/54, k=.52+rand(i)*.25-fract(age*2.4+rand(i+6))*.21;
      const dx=Math.cos(a)*w,dy=Math.sin(a)*h;
      line(front,w/2+dx*k,h/2+dy*k,w/2+dx*.84,h/2+dy*.84,palette[i%3],unit*(1+i%4),fade*.78);
    }
    ring(front,w/2,h*.51,w*(.05+.69*(1-fade)),'#fff8c2',unit*3,fade,h/w);
  }
  function hud() {
    const font=bound(19*unit,12,22);
    const time=bound((lastScore+1.45-t)/1.45,0,1);
    ctx.save();
    ctx.globalAlpha=1;
    ctx.shadowColor='#050717';
    ctx.shadowBlur=4;
    ctx.fillStyle='#ffffff';
    ctx.font='italic 900 '+font+'px Consolas, monospace';
    ctx.fillText(String(count).padStart(6,'0'),font,h-font);
    ctx.textAlign='right';
    ctx.fillStyle=palette[1];
    ctx.font='italic 900 '+font*(1+.25*time)+'px Consolas, monospace';
    ctx.fillText(time?combo+' × COMBO':fire?'CHAIN BLAST':storm?'THUNDER':blade?'CRYSTAL CUT':'STAR BLOOM',w-font,h-font);
    if (t-overdrive<.94) {
      ctx.save();
      ctx.translate(w/2,h*.88);
      ctx.rotate(-.05);
      ctx.textAlign='center';
      ctx.globalAlpha=Math.min(1,(.94-t+overdrive)*4);
      ctx.font='italic 900 '+font*1.55+'px Consolas, monospace';
      ctx.shadowColor=palette[0];
      ctx.shadowBlur=10;
      ctx.fillStyle='#fff8b9';
      ctx.fillText('OVERDRIVE',0,0);
      ctx.restore();
    }
    for (let i=0;i<5;i++) {
      const full=time && i<((combo-1)%5)+1;
      rect(full?palette[1]:'#ffffff4d',font*(1+i*.91),h-font*.69,font*.75,3);
    }
    if(time) {
      rect('#ffffff35',w-font*9,h-font*.68,font*8,3);
      rect(palette[1],w-font*(1+time*8),h-font*.68,font*time*8,3);
    }
    ctx.restore();
  }
  function draw(width,height,dt,beat) {
    w=width; h=height; t+=dt;
    unit=bound(Math.min(w/880,h/370),.55,1.55);
    shake*=Math.exp(-dt*10);
    ctx.save();
    front.save();
    front.beginPath();
    front.rect(0,0,w,h);
    front.clip();
    ctx.globalCompositeOperation='source-over';
    front.globalCompositeOperation='lighter';
    ctx.translate(Math.sin(t*118)*shake,Math.cos(t*156)*shake*.72);
    backdrop(beat);
    if(!bloom) targets.forEach(target);
    const cued=cueAt>=0 && t>=cueAt;
    if(cued || t>=auto) {
      if (t-lastImpact>.3 && t-lastTap>.4) {
        const side=(cued?clip:serial)%2;
        aim(.18+.64*side,.28+.43*rand(6+serial),false);
      }
      if (cued) cueAt=-1;
      auto=t+(bloom ? .62:1.02);
    }
    for(let i=events.length-1;i>=0;i--) {
      const e=events[i];
      if(e.start<=t) {
        events.splice(i,1);
        impact(e);
      } else if(bloom) {
        const f=bound((e.start-t)/.36,0,1);
        const x=e.x*w+Math.sin(e.n)*f*w*.09,y=e.y*h+(1-e.y)*h*f**1.5;
        line(front,x,y,x+Math.sin(e.n)*w*.02,y+h*.18,e.color,unit*2,.8);
        glow(front,x,y,unit*16,e.color,1);
      } else {
        ring(front,e.x*w,e.y*h,(.06+e.start-t)*h,'#ffedc0',unit*2,.65);
      }
    }
    ctx.globalCompositeOperation='lighter';
    for(let i=explosions.length-1;i>=0;i--) {
      if (t-explosions[i].start>=.78) explosions.splice(i,1);
      else explosion(explosions[i]);
    }
    emit();
    rush();
    front.restore();
    ctx.restore();
    hud();
  }
  return {
    draw,
    cue(index,travel) {
      clip=index;
      cueAt=t+Math.min(.38,travel*.47);
    },
    trigger(x,y) {
      if(!w || t-lastTap<.11) return;
      lastTap=t;
      aim(x,y,true);
    },
    finale() {
      for(let i=0;i<5;i++) schedule(.12+i*.19,.47+.14*Math.cos(i*2.3),i*.078,1.16,false);
    },
  };
}
