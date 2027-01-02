'use strict';

let world28Frame = null;

function world28() {
 const entry = areas.secret[1].find(([id]) => id === 'w28');
 if (!conditionMet(entry[4])) return areaNotice('secret', entry[1], entry[4]);
 activeArea = 'secret';
 reviewing = false;
 clear();

 const frame = el('iframe');
 frame.title = 'WORLD 28 宇宙 星の航路';
 frame.src = 'world28-flight.html?v=825c7cecbae9';
 frame.allow = 'autoplay';
 Object.assign(frame.style, {
  position: 'fixed', inset: '0', width: '100%', height: '100%',
  border: '0', zIndex: '100', background: '#040b1e'
 });
 world28Frame = frame;
 app.append(frame);
}

function connectWorld28(child) {
 const frame = world28Frame;
 const active = () => frame?.isConnected && world28Frame === frame && frame.contentWindow === child;
 if (!active()) return null;
 const ids = secretStageIds.w28;
 const firstUncleared = ids.findIndex(id => !state.cleared.includes(id));
 return {
  startIndex: firstUncleared < 0 ? 0 : firstUncleared,
  resumeReturn: state.world28ReturnPending === true || (firstUncleared < 0 && pendingGlobe('w28')),
  sound: cfg().sound,
  volume: Number(cfg().volume) / 100,
  animation: cfg().animation,
  wallet:()=>secretWallet(child.document),
  timeAttackAvailable:()=>active()&&ids.every(id=>state.cleared.includes(id))&&
   state.world28ReturnPending!==true&&!pendingGlobe('w28'),
  timeAttackPaused:()=>Boolean(app.querySelector('.secret-settings-dialog[open]')||
   document.querySelector('dialog[data-study-rest][open]')),
  settings(syncSound,restoreFocus) {
   if (active()) secretSettings(()=>syncSound(cfg().sound),()=>{
    if(active())restoreFocus();
   });
  },
  exit() {
   if (active()) areaEntry('secret');
  },
  finishTimeAttack({seconds,correct}={}) {
   if(!active()||!ids.every(id=>state.cleared.includes(id)))return 0;
   if(![60,180,300].includes(seconds)||!Number.isInteger(correct)||correct<5)return 0;
   const earned=awardDailyStars('challenge','space-time-attack:'+seconds);
   if(earned){save();refreshStarWallets();}
   return earned;
  },
  stageClear(index) {
   if (!active() || !Number.isInteger(index) || !ids[index]) return;
   if (!ids.slice(0, index).every(id => state.cleared.includes(id))) return;
   studyRhythm.confirmStageClear();
   if (index === ids.length - 1) {
    if (state.cleared.includes(ids[index])){earnClear(ids[index]);return;}
    if (!state.cleared.includes(ids[index]) && state.world28ReturnPending !== true) {
     state.world28ReturnPending = true;
     save();
    }
    return;
   }
   const before = total();
   if (earnClear(ids[index])) {
    save();
    const cues = rewardCues(before, total());
    if (cues.length) playCue(cues);
   }
  },
  arrive() {
   if (!active()) return false;
   if (state.world28ReturnPending === true && ids.slice(0, -1).every(id => state.cleared.includes(id))) {
    delete state.world28ReturnPending;
    earnClear(ids[ids.length - 1]);
    save();
   }
   if (!pendingGlobe('w28')) return false;
   globeAward('w28', pendingAreaGlobe('secret') ? 'secret' : null);
   return true;
  }
 };
}
