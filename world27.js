'use strict';

let world27Frame = null;

function world27() {
 const entry = areas.secret[1].find(([id]) => id === 'w27');
 if (!conditionMet(entry[4])) return areaNotice('secret', entry[1], entry[4]);
 if (pendingGlobe('w27')) return globeAward('w27', pendingAreaGlobe('secret') ? 'secret' : null, world27);
 activeArea = 'secret';
 reviewing = false;
 clear();

 const frame = el('iframe');
 frame.title = 'WORLD 27 恐竜 古生物発掘隊';
 frame.src = 'world27-dig.html?v=68351b5baad7';
 frame.allow = 'autoplay';
 Object.assign(frame.style, {
  position: 'fixed', inset: '0', width: '100%', height: '100%',
  border: '0', zIndex: '100', background: '#131911'
 });
 world27Frame = frame;
 app.append(frame);
}

function connectWorld27(child) {
 const frame = world27Frame;
 const active = () => frame?.isConnected && world27Frame === frame && frame.contentWindow === child;
 if (!active()) return null;
 const ids = secretStageIds.w27;
 const discoveries = () => Array.isArray(state.world27Discoveries)
  ? [...new Set(state.world27Discoveries.filter(i => Number.isInteger(i) && i >= 7 && i < 19))]
  : [];
 return {
  completed: [...ids.flatMap((id,i) => state.cleared.includes(id) ? [i] : []), ...discoveries()],
  sound: cfg().sound,
  volume: Number(cfg().volume) / 100,
  animation: cfg().animation,
  wallet:()=>secretWallet(child.document),
  correctAnswer(){if(active())studyRhythm.confirmAnswer();},
  settings(syncSound,restoreFocus) {
   if (active()) secretSettings(()=>syncSound(cfg().sound),()=>{
    if(active())restoreFocus();
   });
  },
  exit() {
   if (active()) areaEntry('secret');
  },
  complete(index) {
   if (!active() || !Number.isInteger(index) || index < 0 || index >= 19) return false;
   if (index < ids.length) {
    if (!ids.slice(0,index).every(id => state.cleared.includes(id))) return false;
    const before=total();
    if (earnClear(ids[index])) {
     save();
     const cues=rewardCues(before,total());
     if (cues.length) playCue(cues);
    }
   } else if (worldStagesCleared('w27')) {
    const found=discoveries();
    if (!found.includes(index)) {
     state.world27Discoveries=[...found,index];
     save();
    }
   }
   return pendingGlobe('w27');
  },
  claim() {
   if (!active() || !pendingGlobe('w27')) return false;
   globeAward('w27', pendingAreaGlobe('secret') ? 'secret' : null, world27);
   return true;
  }
 };
}
