'use strict';
const stages=window.SCENE_DATA.stages, app=document.getElementById('app'), key='kanji-treasure-pilot-v1';
const hit=(rs,x,y)=>rs.some(r=>x>=r.x&&x<=r.x+r.width+1e-9&&y>=r.y&&y<=r.y+r.height+1e-9);
let state={earned:[],cleared:[],ruby:true};try{const s=JSON.parse(localStorage.getItem(key));if(s&&Array.isArray(s.earned)&&Array.isArray(s.cleared))state={...state,...s}}catch(e){};
const defaults={grades:[1,2,3],custom:'',count:0,visibleCards:3,mode:'both',rubyMode:state.ruby?'always':'none',size:'normal',operation:'both',hintMode:'manual',difficulty:'normal',sound:true,volume:50,animation:true};
const oldConfig=state.config;
state.config={...defaults,...oldConfig,mode:"both",animation:true,volume:100,size:'normal',operation:'both'};
if(!['always','hint','none'].includes(state.config.rubyMode))state.config.rubyMode=defaults.rubyMode;
// Migrate once by preserving the old effective reading behaviour, including legacy hint combinations.
if(!state.config.readingModeV2){
 if(oldConfig&&state.config.rubyMode!=='always'){
  state.config.rubyMode=state.config.difficulty==='hard'||state.config.hintMode==='none'?'none':state.config.hintMode==='always'?'always':'hint';
 }
 state.config.readingModeV2=true;
}
// Compatibility fields remain in old save records, but no second hint setting drives behaviour.
state.config.hintMode=state.config.rubyMode==='hint'?'manual':'none';
if(!Array.isArray(state.config.grades)||!state.config.grades.length)state.config.grades=[1,2,3];
if(![3,4,5].includes(state.config.visibleCards))state.config.visibleCards=3;
const cfg=()=>state.config;
const eligible=s=>s.targets.filter(t=>cfg().grades.includes(t.grade)&&(cfg().mode==='both'||t.mode===cfg().mode)&&(!cfg().custom||cfg().custom.includes(String.fromCodePoint(parseInt(t.wordId.split('-')[0].slice(1),16)))));
function apply(){document.body.dataset.size=cfg().size;document.body.dataset.animation=cfg().animation?'on':'off'}
// Original short synthesized cues; one shared audio context, no external assets.
const cues={click:[[440,.045]],select:[[523,.07]],wrong:[[145,.085,'triangle',.035],[125,.085,'triangle']],hint:[[659,.12],[784,.15]],correct:[[1047,.13,'bell',.025],[784,.19,'bell']],clear:[[523,.28,'triangle',.025],[659,.105,'triangle',.025],[784,.105,'triangle',.12],[659,.105,'triangle',.025],[784,.105,'triangle',.025],[988,.105,'triangle',.12],[1047,.42,'triangle']],medal:[[784,.12],[988,.12],[1175,.12],[1568,.35]],globe:[[523,.10,"bell"],[659,.10,"bell"],[784,.12,"bell"],[1047,.16,"bell"],[1319,.32,"bell"]],item:[[1760,.09,'coin',.012],[2349,.22,'coin']],garden:[[523,.07],[698,.12]],unlock:[[392,.12],[523,.12],[659,.12],[784,.12],[1047,.30]],masterTitle:[[392,.18,'triangle'],[523,.18,'triangle'],[659,.18,'triangle'],[784,.34,'bell'],[659,.13,'triangle'],[784,.13,'triangle'],[988,.22,'bell'],[1047,.48,'bell'],[784,.15,'bell'],[1047,.68,'bell']]};
cues.castleCorrect=[[659,.064,'bell',.001],[831,.068,'bell',.001],[988,.074,'bell',.001],[1319,.265,'bell']];
cues.castleWrong=[[294,.083,'castleBuzz',.023],[294,.102,'castleBuzz']];
const cueBaseGain=.21;
let audioContext=null, audioEnd=0, voices=[];
function stopAudio(){for(const o of voices){try{o.stop()}catch(e){}}voices=[];audioEnd=0}
function playCue(names,options=cfg()){
 if(!options.sound||!options.volume)return;
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;audioContext ||= new C();const a=audioContext;
 if(a.state==='suspended')a.resume().catch(()=>{});
 const list=Array.isArray(names)?names:[names];let at=Math.max(a.currentTime+.015,audioEnd);
 if(at-a.currentTime>1.8){stopAudio();at=a.currentTime+.015}
 for(const name of list){const notes=cues[name];if(!notes)continue;for(const [hz,d,kind='sine',gap=.025] of notes){const partials=kind==='bell'?[[1,1],[2.01,.20],[3.02,.07]]:kind==='coin'?[[1,.65],[1.48,.4],[2.31,.23],[3.17,.12]]:[[1,1]];for(const [ratio,weight] of partials){const o=a.createOscillator(),g=a.createGain();o.type=kind==='triangle'||kind==='castleBuzz'?'triangle':'sine';o.frequency.value=hz*ratio;const peak=Number(options.volume)/100*cueBaseGain*weight*(kind==='castleBuzz'?1.5:1);g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(peak,at+.006);if(kind==='castleBuzz')g.gain.exponentialRampToValueAtTime(peak*.52,at+d*.72);g.gain.exponentialRampToValueAtTime(.0001,at+d);o.connect(g);g.connect(a.destination);voices.push(o);o.onended=()=>{voices=voices.filter(v=>v!==o);o.disconnect();g.disconnect()};o.start(at);o.stop(at+d+.01)}at+=d+gap}at+=.045}audioEnd=at;
 }catch(e){}
}
const thresholds=[750,900,1050,1200,1300];
const storyStageIds=Object.entries({w01:6,w05:5,w06:5,w10:4,w02:8,w03:6,w04:6,w07:5,w08:5,w09:5}).flatMap(([id,n])=>Array.from({length:n},(_,i)=>id+"-"+String(i+1).padStart(2,"0")));
const storyProgress=()=>storyStageIds.filter(id=>state.cleared.includes(id)).length;
const storyUnlocked=()=>state.japaneseStoryAccess===true||storyProgress()===storyStageIds.length;
function rewardCues(before,after){return thresholds.some(n=>before<n&&after>=n)?['unlock']:[]}

let stage=null, qi=0, solved=false, drag=null, order=[], hint=false, returnScreen=()=>home();
const currentStars=()=>new Set(state.earned).size+3*new Set(state.cleared).size;
function bonusWallet(){
 const saved=state.starBonuses;
 if(!saved||!Number.isSafeInteger(saved.total)||saved.total<0||!Array.isArray(saved.stories)){
  state.starBonuses={total:0,stories:[],day:null,review:[],challenge:[]};
 }
 return state.starBonuses;
}
const dailyStarRules={review:{value:3,limit:20},challenge:{value:10,limit:2}};
function awardDailyStars(kind,id){
 const rule=dailyStarRules[kind];
 if(!rule||typeof id!=='string'||!id)return 0;
 const wallet=bonusWallet(),today=masteryDay();
 if(!wallet.day||wallet.day<today){
  wallet.day=today;
  wallet.review=[];
  wallet.challenge=[];
 }
 if(wallet.day!==today||wallet[kind].length>=rule.limit||wallet[kind].includes(id))return 0;
 wallet[kind].push(id);
 wallet.total+=rule.value;
 return rule.value;
}
function awardStoryStars(id){
 const wallet=bonusWallet();
 if(wallet.stories.includes(id))return;
 wallet.stories.push(id);
 wallet.total+=20;
}
function bonusProgress(){
 const wallet=bonusWallet(),today=masteryDay();
 const amount=kind=>wallet.day===today?wallet[kind].length*dailyStarRules[kind].value:0;
 return '今日の追加の星　復習 '+amount('review')+' / 60　再挑戦 '+amount('challenge')+' / 20';
}
const total=()=>currentStars()+(state.starBonuses?.total||0)+(Number.isSafeInteger(state.retainedStars)&&state.retainedStars>0?state.retainedStars:0);
const secretStageIds={"w25":["w25-01","w25-02","w25-03","w25-04","w25-05"],"w26":["w26-01","w26-02","w26-03","w26-04","w26-05"],"w27":["w27-01","w27-02","w27-03","w27-04","w27-05","w27-06","w27-07"],"w28":["w28-01","w28-02","w28-03","w28-04","w28-05"],"w29":["w29-01","w29-02","w29-03","w29-04","w29-05","w29-06"]};
const customSecretWorlds=new Set(['w26','w27','w28','w29']);
const secretComplete=id=>customSecretWorlds.has(id)?worldStagesCleared(id):worldStudyProgress(id).complete;
const areaStageIds={"nature":["w01-01","w01-02","w01-03","w01-04","w01-05","w01-06","w05-01","w05-02","w05-03","w05-04","w05-05","w06-01","w06-02","w06-03","w06-04","w06-05","w10-01","w10-02","w10-03","w10-04"],"life":["w02-01","w02-02","w02-03","w02-04","w02-05","w02-06","w02-07","w02-08","w03-01","w03-02","w03-03","w03-04","w03-05","w03-06","w04-01","w04-02","w04-03","w04-04","w04-05","w04-06","w07-01","w07-02","w07-03","w07-04","w07-05","w08-01","w08-02","w08-03","w08-04","w08-05","w09-01","w09-02","w09-03","w09-04","w09-05"],"season":["w21-01","w21-02","w21-03","w21-04","w22-01","w22-02","w22-03","w22-04","w23-01","w23-02","w23-03","w23-04","w24-01","w24-02","w24-03","w24-04"],"story":["w11-01","w11-02","w11-03","w11-04","w11-05","w11-06","w12-01","w12-02","w12-03","w12-04","w12-05","w12-06","w13-01","w13-02","w13-03","w13-04","w13-05","w14-01","w14-02","w14-03","w14-04","w14-05","w15-01","w15-02","w15-03","w15-04","w15-05","w16-01","w16-02","w16-03","w16-04","w16-05","w17-01","w17-02","w17-03","w17-04","w17-05","w18-01","w18-02","w18-03","w18-04","w18-05","w19-01","w19-02","w19-03","w19-04","w19-05","w20-01","w20-02","w20-03","w20-04","w20-05"],"secret":["w25-01","w25-02","w25-03","w25-04","w25-05","w26-01","w26-02","w26-03","w26-04","w26-05","w27-01","w27-02","w27-03","w27-04","w27-05","w27-06","w27-07","w28-01","w28-02","w28-03","w28-04","w28-05","w29-01","w29-02","w29-03","w29-04","w29-05","w29-06"]};
const areaOrder=Object.keys(areaStageIds);
const areaComplete=id=>{const p=rewardProgress(areaStageIds[id]);return p.ready&&p.completed===p.planned};
const areaOfStage=sid=>areaOrder.find(id=>areaStageIds[id].includes(sid));
function ensureGlobeState(){if(!state.rewards||typeof state.rewards!=="object"||Array.isArray(state.rewards))state.rewards={};const r=state.rewards;r.secretGlobes=Array.isArray(r.secretGlobes)?[...new Set(r.secretGlobes)]:[];r.pendingAwards=Array.isArray(r.pendingAwards)?[...new Set(r.pendingAwards)]:[];r.areaGlobes=Array.isArray(r.areaGlobes)?[...new Set(r.areaGlobes)]:[];return r}
function syncSecretGlobes(){const r=ensureGlobeState();for(const id of Object.keys(secretStageIds)){const rid="globe-"+id;if(secretComplete(id)&&!r.secretGlobes.includes(rid)){r.secretGlobes.push(rid);if(!r.pendingAwards.includes(rid))r.pendingAwards.push(rid)}}return r}
function syncAreaGlobes(){const r=ensureGlobeState();for(const id of areaOrder){const rid='globe-area-'+id;if(areaComplete(id)&&!r.areaGlobes.includes(rid)){r.areaGlobes.push(rid);if(!r.pendingAwards.includes(rid))r.pendingAwards.push(rid)}}return r}
function hasAreaGlobe(id){return ensureGlobeState().areaGlobes.includes('globe-area-'+id)}
function pendingAreaGlobe(id){return hasAreaGlobe(id)&&ensureGlobeState().pendingAwards.includes('globe-area-'+id)}
function hasGlobe(id){return ensureGlobeState().secretGlobes.includes("globe-"+id)}
function pendingGlobe(id){return hasGlobe(id)&&ensureGlobeState().pendingAwards.includes("globe-"+id)}
// STEP 03-05: maximum title. Independent of stars, filters and review progress.
const masterTitlePlan=Object.freeze(areaOrder.flatMap(id=>areaStageIds[id]));
const masterTitleStageSet=new Set(masterTitlePlan);
const masterTitleWorldSet=new Set(masterTitlePlan.map(id=>id.split('-')[0]));
const masterTitlePlanValid=areaOrder.length===5&&masterTitlePlan.length===151&&masterTitleStageSet.size===masterTitlePlan.length&&masterTitleWorldSet.size===29;
const masterTitlePlanLabel=`全${masterTitleWorldSet.size}ワールド・全${masterTitlePlan.length}ステージ`;
function masterTitleProgress(){
 const available=rewardImplementedIds;
 const cleared=new Set(state.cleared);
 const implemented=masterTitlePlan.filter(id=>available.has(id)).length;
 const completed=masterTitlePlan.filter(id=>available.has(id)&&cleared.has(id)).length;
 return {planned:masterTitlePlan.length,implemented,completed,eligible:masterTitlePlanValid&&implemented===masterTitlePlan.length&&completed===masterTitlePlan.length};
}
function masterTitleValidDate(v){return typeof v==='string'&&Number.isFinite(Date.parse(v))}
function masterTitleRecord(){
 const r=state.rewards?.masterTitle;
 if(!r||r.version!==1||r.title!=='漢字マスター'||!masterTitleValidDate(r.earnedAt))return null;
 if(r.receivedAt!==null&&(!masterTitleValidDate(r.receivedAt)||Date.parse(r.receivedAt)<Date.parse(r.earnedAt)))return null;
 return r;
}
function syncMasterTitle(){
 const existing=masterTitleRecord();if(existing)return existing;
 if(!masterTitleProgress().eligible)return null;
 const r=ensureGlobeState();r.masterTitle={version:1,title:'漢字マスター',earnedAt:new Date().toISOString(),receivedAt:null};return r.masterTitle;
}
const hasMasterTitle=()=>!!masterTitleRecord();
const pendingMasterTitle=()=>hasMasterTitle()&&masterTitleRecord().receivedAt===null;
function masterTitlePriorRewards(){
 const r=ensureGlobeState(), earned=new Set([...r.secretGlobes,...r.areaGlobes]);
 const known=new Set([...Object.keys(secretStageIds).map(id=>'globe-'+id),...areaOrder.map(id=>'globe-area-'+id)]);
 return r.pendingAwards.filter(id=>earned.has(id)&&known.has(id));
}
// The next step calls this only after the final presentation is accepted.
function receiveMasterTitle(){
 const r=masterTitleRecord();if(!r||r.receivedAt!==null||r.pendingMedal||masterTitlePriorRewards().length)return false;
 r.receivedAt=new Date(Math.max(Date.now(),Date.parse(r.earnedAt))).toISOString();save();return true;
}
// STEP 10: compare against the complete planned stage list, not just the currently published subset.
const plannedWorldStageIds=Object.fromEntries([...masterTitleWorldSet].map(id=>[id,masterTitlePlan.filter(sid=>sid.startsWith(id+'-'))]));
const rewardImplementedIds=new Set(stages.filter(s=>typeof s.image==='string'&&s.image.length>0&&Array.isArray(s.targets)&&s.targets.length>0).map(s=>s.id));
for(const worldId of customSecretWorlds)for(const id of secretStageIds[worldId])rewardImplementedIds.add(id);
function rewardProgress(ids=[]){
 const cleared=new Set(state.cleared),implemented=ids.filter(id=>rewardImplementedIds.has(id));
 return {planned:ids.length,implemented:implemented.length,completed:implemented.filter(id=>cleared.has(id)).length,ready:ids.length>0&&implemented.length===ids.length};
}
const worldRewardProgress=id=>rewardProgress(plannedWorldStageIds[id]);
const worldStagesCleared=id=>{const p=worldRewardProgress(id);return p.ready&&p.completed===p.planned};
const rewardStageLookup=new Map(stages.map(s=>[s.id,s]));
function worldStudyProgress(id){
 const stageIds=plannedWorldStageIds[id]||[], earned=new Set(state.earned), cleared=new Set(state.cleared);
 const rows=stageIds.map((sid,i)=>{
  const s=rewardStageLookup.get(sid),targets=s?.targets||[],answered=targets.filter(t=>earned.has(sid+':'+t.wordId)).length;
  return {sid,index:i+1,stage:s,answered,total:targets.length,cleared:cleared.has(sid)};
 });
 const total=rows.reduce((n,r)=>n+r.total,0),answered=rows.reduce((n,r)=>n+r.answered,0);
 return {rows,total,answered,ready:worldRewardProgress(id).ready,complete:worldStagesCleared(id)&&total>0&&answered===total};
}
// Earlier versions derived normal medal ownership from cleared stages. Snapshot those
// already earned under the old rule once; all new awards require every adventure question.
function worldMedalState(){
 const r=ensureGlobeState();
 r.worldMedals=Array.isArray(r.worldMedals)?[...new Set(r.worldMedals)]:[];
 r.pendingMedals=Array.isArray(r.pendingMedals)?[...new Set(r.pendingMedals)]:[];
 if(r.worldMedalRuleVersion!==1){
  const previous=['w01','w02','w03','w04','w05','w06','w07','w08','w09','w10','w11','w21','w22','w23','w24'];
  for(const id of previous)if(worldStagesCleared(id)&&!r.worldMedals.includes(id))r.worldMedals.push(id);
  r.worldMedalRuleVersion=1;
 }
 return r;
}
function syncWorldMedals(){
 const r=worldMedalState();
 for(const id of masterTitleWorldSet){
  if(!secretStageIds[id]&&!r.worldMedals.includes(id)&&worldStudyProgress(id).complete){
   r.worldMedals.push(id);r.pendingMedals.push(id);
  }
 }
 return r;
}
const worldComplete=id=>secretStageIds[id]?hasGlobe(id):worldMedalState().worldMedals.includes(id);
const pendingWorldMedal=id=>worldComplete(id)&&worldMedalState().pendingMedals.includes(id);
function consumeWorldMedal(id){const r=worldMedalState();r.pendingMedals=r.pendingMedals.filter(x=>x!==id);}

const conditionMet=need=>need===undefined||total()>=need;
function earnAnswer(id,isReview){if(isReview||state.earned.includes(id))return false;state.earned.push(id);return true}
function earnClear(id){
 if(state.cleared.includes(id)){
  if(awardDailyStars('challenge','stage:'+id))save();
  return false;
 }
 state.cleared.push(id);
 return true;
}
state.spent=Number(state.spent)||0;state.owned=Array.isArray(state.owned)?state.owned:[];state.garden=state.garden||{};state.records=state.records||{};state.unlocked=state.unlocked||[];
if(!state.reviewTrackingV2){for(const r of Object.values(state.records)){if(r.wrong>0)r.needsReview=true}state.reviewTrackingV2=true;}
const balance=()=>Math.max(0,total()-state.spent);
let reviewing=false, reviewMistakes=0;
const recordKey=t=>stage.id+':'+t.wordId;
function record(t,ok){const k=recordKey(t),r=state.records[k]||{attempts:0,correct:0,wrong:0,needsReview:false};r.attempts++;if(ok){r.correct++;if(reviewing)r.needsReview=false}else{r.wrong++;r.needsReview=true}r.last=new Date().toISOString();state.records[k]=r;if(!ok)masteryWrong(k,r.last);save()}

function save(){if(storyUnlocked())state.japaneseStoryAccess=true;syncWorldStories();syncWorldMedals();syncSecretGlobes();syncAreaGlobes();syncMasterTitle();state.unlocked=thresholds.flatMap((n,i)=>conditionMet(n)?[i]:[]);try{localStorage.setItem(key,JSON.stringify(state))}catch(e){document.getElementById('save-warning').hidden=false}document.getElementById('stars').replaceChildren(operationImage('star'),document.createTextNode(' '+balance()));refreshStarWallets()}
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
function btn(txt,fn,cls){const b=el('button',txt,cls);b.onclick=e=>{if(!b.classList.contains("matchcard")&&!b.classList.contains("plot")&&!b.dataset.silent)playCue("click");fn(e)};return b}
let hintTimer, resumeLearning=null;
let matchFaceObserver=null, disposeGardenMotion=null;

function clear(keepCandyMusic=false){disposeGardenMotion?.();disposeGardenMotion=null;if(keepCandyMusic!==true)candyWorld.stopMusic();if(world27Frame){world27Frame.remove();world27Frame=null;}if(world28Frame){world28Frame.remove();world28Frame=null;}if(disposeWorld26){disposeWorld26();disposeWorld26=null;}document.body.classList.remove('world26-view','world29-view');if(disposeSecretWalk){disposeSecretWalk();disposeSecretWalk=null;}worldStoryCancelTurn();if(document.body.classList.contains('master-title-view')){stopAudio();document.body.classList.remove('master-title-view')}matchFaceObserver?.disconnect();matchFaceObserver=null;pauseNotebookClock();if(window.speechSynthesis)window.speechSynthesis.cancel();resumeLearning=null;app.classList.remove("settingsview");document.body.classList.remove("learning","titlepage","worldmap","stagemap","rewardroom","reviewroom","secret-walk-view");clearTimeout(hintTimer);window.scrollTo(0,0);if(drag){drag.g.remove();drag=null}app.replaceChildren();apply();save()}
function tile(s,txt,fn,disabled=false){const b=btn('',fn,'tile');b.disabled=disabled;const im=el('img');im.src=s.image;im.alt='';b.append(im,el('span',txt));return b}
let menuOpened=false;
const worldNames={w01:'自然',w02:'学校',w03:'家',w04:'町',w05:'動物園',w06:'海と水族館',w07:'買い物',w08:'運動会',w10:'夜空',w09:'田畑',w21:'春',w22:'夏祭り',w23:'秋',w24:'冬',w11:'桃太郎',w12:'浦島太郎',w13:'かぐや姫',w14:'花さかじいさん',w15:'おむすびころりん',w16:'かさじぞう',w17:'一寸ぼうし',w18:'かちかちやま',w19:'つるの恩返し',w20:'さるかに合戦'};
function badgeImage(id,locked=false){if(secretStageIds[id]){const im=globeImage(id);im.className='worldbadge'+(locked?' lockedbadge':'');return im}const im=el('img',undefined,'worldbadge'+(locked?' lockedbadge':''));im.src='assets/badges/'+id+'.png';im.alt=(worldNames[id]||displayWorlds.find(w=>w[0]===id)?.[1]||id)+(areas.story[1].some(w=>w[0]===id)?'のピンズ':'のバッジ');return im}
function home(){activeArea=null;menuOpened=false;reviewing=false;selectedItem=null;clear();document.body.classList.add('titlepage');const h=el('section',undefined,'titlehero');const im=el('img',undefined,'titlebackground');im.src='assets/title-background.webp';im.alt='漢字マスター ～１～３年生の漢字～';h.append(im,btn('はじめる  ▶',worlds,'primary titlestart'));app.append(h)}
function backHome(){menuOpened?(activeArea?areaEntry(activeArea):worlds()):home()}
function operationImage(icon){const im=el('img',undefined,'operationicon');im.src='assets/icons/'+icon+'.png';im.alt='';return im}
function operationLabel(node,icon,label){node.replaceChildren(operationImage(icon),document.createTextNode(label));node.classList.add('operationlabel');return node}
function iconButton(label,icon,fn,cls=''){const b=btn('',fn,cls);const im=el('img');im.src='assets/icons/'+icon+'.png';im.alt='';b.append(im,el('span',label));return b}
function secretControl(label,icon,action){
 return iconButton(label,icon,action,'secret-nav-control');
}
function secretSettings(onChange=()=>{},onClose=()=>{},onOpen=()=>{},inLearning=false){
 const dialog=el('dialog',undefined,'settingsview secret-settings-dialog');
 dialog.setAttribute('aria-label','せってい');
 const close=()=>dialog.close();
 dialog.addEventListener('close',()=>{dialog.remove();if(app.isConnected)onClose();},{once:true});
 settings(close,inLearning,false,{container:dialog,onChange});
 app.append(dialog);
 onOpen();
 dialog.showModal();
}
function secretWallet(doc=document){
 const wallet=doc.createElement('span');
 wallet.className='secret-wallet';
 const icon=doc.createElement('img'),count=doc.createElement('strong');
 icon.src='assets/icons/star.png';icon.alt='星';
 count.textContent=String(balance());
 wallet.append(icon,count);
 wallet.setAttribute('aria-live','polite');
 return wallet;
}
function refreshStarWallets(){
 const value=String(balance());
 for(const doc of [document,world27Frame?.contentDocument,world28Frame?.contentDocument]){
  for(const wallet of doc?.querySelectorAll('.secret-wallet strong')||[]){
   if(wallet.textContent!==value)wallet.textContent=value;
  }
 }
}
function areaResetButton(id,onReturn){
 return btn('エリアを リセット',()=>confirmAreaReset(id,onReturn),'area-reset-button');
}
function confirmAreaReset(id,onReturn){
 const dialog=el('dialog',undefined,'area-reset-dialog');
 const title=el('h2','本当に リセットする？');
 title.id='area-reset-title';
 dialog.setAttribute('aria-labelledby',title.id);
 const buttons=el('div',undefined,'area-reset-actions');
 buttons.append(btn('キャンセル',()=>dialog.close()),btn('リセット',()=>{
  resetAreaProgress(id);
  dialog.close();
  onReturn();
 },'area-reset-confirm'));
 dialog.append(title,el('p','このエリアの学習記録と、クリアで獲得したごほうびが リセットされるよ。星と、買ったものや作ったものは 残るよ。'),buttons);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 app.append(dialog);dialog.showModal();buttons.firstChild.focus();
}
function resetAreaProgress(id){
 const foreign=id==='world-stories';
 if(!foreign&&!areaStageIds[id])return;
 const stagesToReset=new Set(foreign?stages.filter(s=>worldStoryBookOf(s.id)).map(s=>s.id):areaStageIds[id]);
 const worldsToReset=new Set([...stagesToReset].map(sid=>sid.split('-')[0]));
 const belongs=key=>stagesToReset.has(key.split(':')[0]);
 const before=total();
 const candyShopOpen=id==='secret'&&secretStageIds.w29.every(sid=>state.cleared.includes(sid));
 if(storyUnlocked())state.japaneseStoryAccess=true;
 const title=syncMasterTitle();
 state.earned=state.earned.filter(key=>!belongs(key));
 state.cleared=state.cleared.filter(sid=>!stagesToReset.has(sid));
 state.retainedStars=before-currentStars()-(state.starBonuses?.total||0);
 for(const key of Object.keys(state.records))if(belongs(key))delete state.records[key];
 const notes=notebookData();
 for(const table of [notes.records.note01,notes.mastery01?.items]){
  for(const key of Object.keys(table||{}))if(belongs(key))delete table[key];
 }
 if(notes.activeSessions.note01?.keys?.some(belongs))delete notes.activeSessions.note01;
 notes.sessions=notes.sessions.flatMap(session=>{
  if(session.note!=='note01'||!session.keys?.some(belongs))return [session];
  const keys=session.keys.filter(key=>!belongs(key));
  return keys.length?[{...session,keys,results:(session.results||[]).filter(item=>!belongs(item.key)),elapsedMs:0}]:[];
 });
 const rewards=worldMedalState();
 rewards.worldMedals=rewards.worldMedals.filter(world=>!worldsToReset.has(world));
 rewards.pendingMedals=rewards.pendingMedals.filter(world=>!worldsToReset.has(world));
 if(worldsToReset.has(title?.pendingMedal))delete title.pendingMedal;
 const globes=new Set([...worldsToReset].map(world=>'globe-'+world));
 globes.add('globe-area-'+id);
 rewards.secretGlobes=rewards.secretGlobes.filter(globe=>!globes.has(globe));
 rewards.areaGlobes=rewards.areaGlobes.filter(globe=>!globes.has(globe));
 rewards.pendingAwards=rewards.pendingAwards.filter(globe=>!globes.has(globe));
 const stories=worldStoryState();
 if(id==='story'&&stories.unlocked)stories.replayAfterJapaneseClear=true;
 if(foreign){stories.pins=[];stories.globes=[];stories.pendingGlobes=[];}
 if(id==='secret'){
  delete state.world26BonusCleared;
  delete state.world27Discoveries;
  delete state.world28ReturnPending;
  if(state.world29){
   if(candyShopOpen)state.world29.unlockedShop=true;
   state.world29.run=null;
  }
 }
 save();
}
function legacyWorlds(){page('世界をえらぼう','今遊べる世界');const g=el('div',undefined,'grid');for(const [id,name] of Object.entries(worldNames)){const ss=stages.filter(s=>s.id.startsWith(id));g.append(tile(ss[0],name+'の世界',()=>world(id)))}app.append(g)}
const areas={
 nature:['自然',[['w01','自然',22,31],['w05','動物園',59,25],['w06','海と水族館',76,84],['w10','夜空',87,51]]],
 life:['生活',[['w02','学校',49,23],['w03','家',23,27],['w04','町',86,36],['w07','買い物',69,25],['w08','運動会',76,76],['w09','田畑',23,78]]],
 story:['物語',[["w11","桃太郎",16,33],["w12","浦島太郎",48,33],["w13","かぐや姫",83,33],["w14","花さかじいさん",12,65],["w15","おむすびころりん",37,65],["w16","かさじぞう",62,65],["w17","一寸ぼうし",86,65],["w18","かちかちやま",16,94],["w19","つるの恩返し",49,94],["w20","さるかに合戦",83,94]]],
 season:['季節',[['w21','春',25,34],['w22','夏祭り',76,34],['w23','秋',25,79],['w24','冬',76,79]]],
 secret:['ひみつ',[['w25','お城',50,30,thresholds[0]],['w26','海底王国',22,80,thresholds[1]],['w27','恐竜',19,35,thresholds[2]],['w28','宇宙',83,35,thresholds[3]],['w29','お菓子',80,80,thresholds[4]]]]
};
const displayWorlds=['nature','life','season','story','secret'].flatMap(key=>areas[key][1]);
const displayWorldNumber=id=>String(displayWorlds.findIndex(w=>w[0]===id)+1).padStart(2,'0');
let activeArea=null;
function storyNotice(){activeArea=null;clear();const h=el("section",undefined,"hero");h.append(operationLabel(el("h1"),"locked","物語エリア"),el("p","自然エリアと生活エリアの すべてのステージを クリアしよう！"),el("p","クリアしたステージ："+storyProgress()+" / "+storyStageIds.length));const p=el("progress");p.max=storyStageIds.length;p.value=storyProgress();p.setAttribute("aria-label","物語エリアの解放までの進みぐあい");h.append(p,btn("地図にもどる",worlds,"primary"));app.append(h)}
function areaEntry(id){if(id==="story"&&!storyUnlocked())return storyNotice();const area=areas[id];if(!area)return worlds();activeArea=id;clear();document.body.classList.add('worldmap');const map=el('section',undefined,'worldcanvas areacanvas area-'+id);const bg=el('img',undefined,'worldbackground');bg.src='assets/maps/area-'+id+'.webp';bg.alt=area[0]+'エリアの地図';map.append(bg);const hud=el('div',undefined,'maphud areahud');const back=iconButton('地図','back',worlds,'mapsettings');const title=el('h1',area[0]+'エリア','areatitle');const wallet=el('div',undefined,'mapwallet');const star=el('img');star.src='assets/icons/star.png';star.alt='星';wallet.append(star,el('strong',String(balance())));hud.append(back,title,wallet,iconButton('設定','settings',()=>settings(()=>areaEntry(id)),'mapsettings'));map.append(hud);
 for(const [wid,name,x,y,need] of area[1]){const ss=stages.filter(s=>s.id.startsWith(wid));const ready=ss.length>0||customSecretWorlds.has(wid), locked=!conditionMet(need);const b=btn('',()=>ready&&!locked?world(wid):areaNotice(id,name,need),'mapentry areaworld '+(locked?'conditionlocked':ready?'available':'pending'));b.style.left=x+'%';if(id==='story')b.style.setProperty('--story-button-y',y+'%');else b.style.top=y+'%';b.append(el('span',name));b.setAttribute('aria-label','WORLD '+displayWorldNumber(wid)+' '+name);if(locked){const im=el('img',undefined,'arealock');im.src='assets/icons/locked.png';im.alt='';b.append(im,el('small','星 '+need+'こ'))}else if(!ready)b.append(el('small',need!==undefined?'条件クリア・じゅんび中':'じゅんび中'));else{b.append(el('small',worldRewardProgress(wid).completed+' / '+worldRewardProgress(wid).planned));if(worldComplete(wid)){const im=badgeImage(wid);im.className='mapmedal';b.append(im)}}map.append(b)}
 const nav=el('nav',undefined,'mapnav');nav.setAttribute('aria-label','共通メニュー');for(const [label,icon,fn] of [['ぼうけん','adventure',worlds],['自分の家','home',houseEntry],['ふく習','review',review],['学習記ろく','records',records]])nav.append(iconButton(label,icon,fn,'mapnavbutton'));nav.firstChild.setAttribute('aria-current','page');nav.append(areaResetButton(id,()=>areaEntry(id)));app.append(map,nav);if(id==='story')worldStoryAttachEntrance(map)}
function areaNotice(id,name,need){clear();const h=el('section',undefined,'hero');h.append(el('h1',name),el('p',!conditionMet(need)?'集めた星が あと '+(need-total())+'こ 必要です。':'じゅんび中です。'),el('p',need!==undefined?'集めた星：'+total()+'こ ／ '+need+'こ':''),btn('エリアにもどる',()=>areaEntry(id),'primary'));app.append(h)}
function houseEntry(){if(!studyRhythm.allowPlay())return;selectedItem=null;const map=room('house','自分の家',worlds,houseEntry);for(const [label,icon,fn,x,y] of [['お店','shop',shop,76,57],['たからもの図鑑','collection',collection,17,51],['メダルの部屋','medal',medals,39,35],['自分の庭','garden',enterGarden,89,79]]){const b=iconButton(label,icon,fn,'roomentry');b.style.left=x+'%';b.style.top=y+'%';map.append(b)}appendMasterTitleDisplay(map)}
function worlds(){if(pendingMasterTitle())return masterTitleNext();activeArea=null;menuOpened=true;reviewing=false;selectedItem=null;clear();document.body.classList.add('worldmap');const map=el('section',undefined,'worldcanvas');const bg=el('img',undefined,'worldbackground');bg.src='assets/maps/world-map.webp';bg.alt='5つのエリアと中央の自分の家がある島の地図';map.append(bg);const hud=el('div',undefined,'maphud');const wallet=el('div',undefined,'mapwallet');const star=el('img');star.src='assets/icons/star.png';star.alt='星';wallet.append(star,el('strong',String(balance())));hud.append(wallet,iconButton('設定','settings',()=>settings(worlds),'mapsettings'));map.append(hud);
const entries=[['nature','自然',22,34,'w01'],['life','生活',51,23,'w02'],['secret','ひみつ',82,32,null],['story','物語',22,74,null],['season','季節',78,75,null],['home','自分の家',50,53,null]];
for(const [id,label,x,y,w] of entries){const b=btn('',()=>id==='home'?houseEntry():areaEntry(id,label),'mapentry '+id);b.style.left=x+'%';b.style.top=y+'%';b.append(el('span',label));if(areas[id]){const ws=areas[id][1],count=ws.filter(([wid])=>worldComplete(wid)).length;const progress=el('span',undefined,'area-medal-count');const icon=operationImage('medal');icon.classList.toggle('empty-medal',count===0);progress.append(icon,el('strong',count+' / '+ws.length));b.append(progress);b.setAttribute('aria-label',label+'エリア メダル '+count+' / '+ws.length);if(count===ws.length){b.classList.add('area-complete');const crown=el('span','♛','area-crown');crown.setAttribute('aria-hidden','true');b.append(crown,el('small','エリアクリア！','area-complete-label'))}}if(id==='story'&&!storyUnlocked()){const im=el('img',undefined,'arealock');im.src='assets/icons/locked.png';im.alt='未解放';b.append(im,el('small',storyProgress()+' / '+storyStageIds.length+' クリア'))}else if(id==='story'||id==='season')b.append(el('small',areas[id][1].some(([wid])=>stages.some(s=>s.id.startsWith(wid)))?'':'じゅんび中'));map.append(b)}
const nav=el('nav',undefined,'mapnav');nav.setAttribute('aria-label','共通メニュー');for(const [label,icon,fn] of [['ぼうけん','adventure',worlds],['自分の家','home',houseEntry],['ふく習','review',review],['学習記ろく','records',records]])nav.append(iconButton(label,icon,fn,'mapnavbutton'));nav.firstChild.setAttribute('aria-current','page');app.append(map,nav)}
function medalAward(id,nextArea=null){
 if(!worldComplete(id))return world(id);
 clear();
 const name=worldNames[id]||displayWorlds.find(w=>w[0]===id)?.[1]||id;
 const isStory=areas.story[1].some(([wid])=>wid===id);
 const openWorldStories=isStory&&worldStoryIntroPending();
 const followArea=openWorldStories&&pendingAreaGlobe('story')?'story':nextArea;
 const done=fn=>()=>{
  consumeWorldMedal(id);
  const r=masterTitleRecord();
  if(r?.pendingMedal===id)delete r.pendingMedal;
  save();
  fn();
 };
 const h=el('section',undefined,'hero medalaward celebrate');
 h.append(el('h1','ワールドクリア！'),el('p',name+'の世界を ぜんぶ クリアしたね！'),badgeImage(id),el('h2',name+(isStory?'のピンズ ゲット！':'のバッジ ゲット！')));
 if(pendingMasterTitle())h.append(btn('つぎへ',done(masterTitleNext),'primary'));
 else if(followArea&&pendingAreaGlobe(followArea))h.append(btn('エリアの宝物を うけとる',done(()=>areaGlobeAward(followArea)),'primary'));
 else if(openWorldStories)h.append(btn('世界の物語へ すすむ',done(()=>areaEntry('story')),'primary'));
 else h.append(btn('世界をえらぶ',done(worlds),'primary'),btn('メダルをみる',done(()=>{medalPage=Math.floor(displayWorlds.findIndex(w=>w[0]===id)/8);medals()})));
 app.append(h);
 playCue('medal');
}
const stagePositions={w01:[[17,31],[45,36],[80,31],[19,65],[49,77],[80,65]],w02:[[25,26],[85,29],[15,49],[50,49],[82,52],[16,77],[49,77],[83,77]],w03:[[15.2,81.5],[78.5,85.2],[28.7,56.6],[73.1,36.1],[84.3,58.6],[39.7,34.9]],w04:[[30,86],[78,82],[79,51],[26,53],[27,28],[75,28]],w05:[[25,32],[69,27],[53,54],[34,78],[79,84]],w06:[[23.1,80],[21.1,59],[41.1,46.5],[76.5,28],[77.8,83.5]],w07:[[16.8,49.5],[38,40.6],[57.5,35.6],[80.8,41.5],[80.9,82.1]],w08:[[21,43],[34.6,58],[56.7,50],[67.7,67],[86.4,77]],w09:[[16,87],[32,72],[51,57],[71,44],[92,34]],w10:[[17.3,76.5],[25,56.2],[59,52],[84.1,41.7]],w21:[[23,43],[18,64],[77,38],[79,66]],w22:[[19,41],[28,79],[78,63],[82,43]],w23:[[23,35],[76,34],[31,76],[79,72]],w24:[[15,70],[35,71],[59,58],[89,56]],w11:[[14.5,72],[17,51],[42,22],[55,66],[84.5,33],[77.8,85.8]],w12:[[16,15],[22,49],[25,89],[81,84],[79,55.5],[95.4,21.2]],w13:[[21,90],[22,38],[51,62],[81,87],[80,31]],w14:[[16,90],[25,39],[48,77],[76,39],[82,89]],w15:[[26,23],[11,62],[47,52],[77,45],[83,55]],w16:[[16,44],[48,42],[79,41],[73,88],[22,94]],w17:[[17,45],[49,45],[82,43],[75,92],[24,93]],w18:[[19,44],[43,43],[83,29],[72,83],[20,89]],w19:[[18,94],[29,57],[62,73],[87,51],[61,22]],w20:[[20,93],[21,51],[49,31],[84,51],[85,93]],w25:[[23,90],[36,65],[54,71],[79,71],[83,30]]};
function stageStatus(s,i,ss){if(!eligible(s).length)return 'excluded';if(state.cleared.includes(s.id))return 'cleared';const prev=ss.slice(0,i).filter(x=>eligible(x).length).pop();return prev&&!state.cleared.includes(prev.id)?'locked':'next'}
function world(id){if(id==='w26')return world26();if(id==='w27')return world27();if(id==='w28')return world28();if(id==='w29')return world29();const entry=displayWorlds.find(w=>w[0]===id);if(areas.story[1].some(w=>w[0]===id)&&!storyUnlocked())return storyNotice();if(entry&&!conditionMet(entry[4]))return areaNotice("secret",entry[1],entry[4]);const ss=stages.filter(s=>s.id.startsWith(id));if(!ss.length||!stagePositions[id])return worlds();if(pendingWorldMedal(id))return medalAward(id);activeArea=Object.keys(areas).find(k=>areas[k][1].some(w=>w[0]===id))||'life';clear();document.body.classList.add('worldmap','stagemap');const map=el('section',undefined,'worldcanvas stagecanvas '+id);const bg=el('img',undefined,'worldbackground');bg.src='assets/maps/stage-map-'+id+'.webp';bg.alt=(worldNames[id]||entry[1])+'のステージ地図';map.append(bg);const hud=el('div',undefined,'maphud areahud');const wallet=el('div',undefined,'mapwallet');const star=el('img');star.src='assets/icons/star.png';star.alt='星';wallet.append(star,el('strong',String(balance())));const title=el('h1',(worldNames[id]||entry[1])+' '+worldRewardProgress(id).completed+'/'+worldRewardProgress(id).planned,'areatitle');if(worldComplete(id)){const badge=badgeImage(id);badge.className='stagebadge';title.append(badge)}else if(worldRetryReady(id)){const progressButton=btn('学習の進みぐあい',()=>worldStudyNotice(id),'study-progress-button');title.append(progressButton)}const back=()=>areaEntry(activeArea), configure=()=>settings(()=>world(id));
hud.append(id==='w25'?secretControl('もどる','back',back):iconButton('もどる','back',back,'mapsettings'),title,wallet,id==='w25'?secretControl('設定','settings',configure):iconButton('設定','settings',configure,'mapsettings'));map.append(hud);
ss.forEach((s,i)=>{const status=stageStatus(s,i,ss),[x,y]=stagePositions[id][i];const b=btn('',()=>start(s),'mapentry stageentry '+status);b.style.left=x+'%';b.style.top=y+'%';b.disabled=status==='locked'||status==='excluded';const num=el('span',String(i+1),'stagenumber');if(status==='cleared'||status==='locked'){const im=el('img');im.src='assets/icons/'+(status==='cleared'?'star':'locked')+'.png';im.alt='';num.append(im)}if(id!=='w05')b.append(num,el('span',s.title,'stagelabel'));b.append(el('small',({cleared:'クリア',next:'ちょうせん',locked:'まだ',excluded:'学年の対象外'})[status]));b.setAttribute('aria-label',(i+1)+' '+s.title+' '+b.lastChild.textContent);map.append(b)});
const nav=el('nav',undefined,'mapnav');nav.setAttribute('aria-label','共通メニュー');for(const [label,icon,fn] of [['ぼうけん','adventure',worlds],['自分の家','home',houseEntry],['ふく習','review',review],['学習記ろく','records',records]])nav.append(iconButton(label,icon,fn,'mapnavbutton'));nav.firstChild.setAttribute('aria-current','page');app.append(map,nav)}
function shuffled(items){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function start(s){if(s.walkVideo)return startSecretWalk(s);const book=worldStoryBookOf(s.id);if(book){if(!worldStoryState().unlocked)return areaEntry('story');if(!worldStoryPages(book.id).includes(s)||!eligible(s).length)return worldStoryCover(book.id);}reviewing=false;stage=s;qi=0;order=shuffled(eligible(s));if(!order.length){world(s.id.slice(0,3));return}if(cfg().count&&order.length>cfg().count){order=order.slice().sort((a,b)=>Number(state.earned.includes(s.id+':'+a.wordId))-Number(state.earned.includes(s.id+':'+b.wordId))||0).slice(0,cfg().count)}order=shuffled(order);question()}
function clueText(t){const n=el('span',undefined,'cluetext');const a=t.clueRuby||t.clue;let last=0;for(const m of a.matchAll(/([一-龯々]+)\[([^\]]+)\]/g)){n.append(document.createTextNode(a.slice(last,m.index)));const r=el('ruby');r.append(document.createTextNode(m[1]),el('rt',m[2]));n.append(r);last=m.index+m[0].length}n.append(document.createTextNode(a.slice(last)));return n}
// Return the closest non-overlapping centers, in pixels, without reducing the common card size.
function arrangeSceneFrames(points,width,height,cardW,cardH){
 const gap=4, hx=cardW/2,hy=cardH/2,dx=cardW+gap,dy=cardH+gap;
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 if(width<cardW||height<cardH)return points.map(p=>({x:width/2,y:height/2}));
 const wanted=points.map(p=>({x:clamp(p.x*width,hx,width-hx),y:clamp(p.y*height,hy,height-hy)}));
 const free=(p,used)=>used.every(q=>Math.abs(p.x-q.x)>=dx-.001||Math.abs(p.y-q.y)>=dy-.001);
 if(wanted.every((p,i)=>free(p,wanted.slice(0,i))))return wanted;
 const d=(p,q)=>(p.x-q.x)**2+(p.y-q.y)**2,ids=wanted.map((_,i)=>i);
 const candidates=(w,used)=>{
  const xs=[w.x,hx,width-hx],ys=[w.y,hy,height-hy];
  for(let x=hx;x<=width-hx;x+=dx)xs.push(x);
  for(let y=hy;y<=height-hy;y+=dy)ys.push(y);
  for(let x=width-hx;x>=hx;x-=dx)xs.push(x);
  for(let y=height-hy;y>=hy;y-=dy)ys.push(y);
  for(const q of used){xs.push(q.x-dx,q.x+dx);ys.push(q.y-dy,q.y+dy)}
  let best=null,score=Infinity;
  for(const x0 of xs)for(const y0 of ys){
   const p={x:clamp(x0,hx,width-hx),y:clamp(y0,hy,height-hy)},cost=d(p,w);
   if(cost<score&&free(p,used)){best=p;score=cost}
  }return best;
 };
 let best=null,bestCost=Infinity;
 const dense=[...ids].sort((a,b)=>wanted.filter(q=>!free(wanted[b],[q])).length-wanted.filter(q=>!free(wanted[a],[q])).length);
 const orders=[ids,[...ids].reverse(),dense,...ids.slice(1).map(i=>[...ids.slice(i),...ids.slice(0,i)])];
 for(const order of orders){const out=[],used=[];let cost=0,ok=true;
  for(const i of order){const p=candidates(wanted[i],used);if(!p){ok=false;break}out[i]=p;used.push(p);cost+=d(p,wanted[i]);if(cost>=bestCost){ok=false;break}}
  if(ok){best=out;bestCost=cost}
 }
 if(best)return best;
 // A regular lattice guarantees fitting whenever there is sufficient space.
 const grid=[];for(let y=hy;y<=height-hy+.001;y+=dy)for(let x=hx;x<=width-hx+.001;x+=dx)grid.push({x,y});
 if(grid.length>=points.length){return wanted.map(w=>{let i=0;for(let j=1;j<grid.length;j++)if(d(grid[j],w)<d(grid[i],w))i=j;return grid.splice(i,1)[0]})}
 return wanted;
}
// Adventure story passages: preserve all non-selected words as readable ruby.
function storyText(parent,stage,meanings,makeFrame){
 const targets=new Map(stage.targets.filter(t=>t.mode==='meaning').map(t=>[t.word,t]));
 const active=new Set(meanings),source=stage.storyRuby;
 let last=0;
 const appendText=text=>{if(text)parent.append(clueText({clueRuby:text}))};
 for(const m of source.matchAll(/\{\{([^}]+)\}\}/g)){
  appendText(source.slice(last,m.index));
  const t=targets.get(m[1]);
  if(t&&active.has(t)){parent.append(makeFrame(t))}
  else if(t){const r=el('ruby');r.append(document.createTextNode(t.word),el('rt',t.reading));r.className='story-known-word';parent.append(r)}
  else appendText(m[1]);
  last=m.index+m[0].length;
 }
 appendText(source.slice(last));
}
function question(){
 clear();document.body.classList.add("learning");const hintMode=()=>cfg().rubyMode==='hint';const batch=[...order], placed=new Set(), frames=new Map(), cards=new Map();let selected=null, revealed=false, hinted=null, hintButton=null;
 const scene=stage.targets.filter(t=>t.mode==='scene'&&batch.includes(t)), meanings=shuffled(batch.filter(t=>t.mode==='meaning'));
 const top=el('div',undefined,'learningtop');top.append(operationLabel(btn('',()=>reviewing?review():worldStoryBookOf(stage.id)?worldStoryMap(worldStoryBookOf(stage.id).phase):world(stage.id.slice(0,3))),'back','もどる'),el('h2',stage.title));app.append(top);
 const progress=el('p'),bar=el('div',undefined,'bar'),fill=el('div');bar.append(fill);top.append(progress,bar);
 const board=el('div',undefined,'matchboard'),pic=el('div',undefined,'picture'),img=el('img');img.src=stage.image;img.alt=stage.title;if(stage.id==='w06-03')pic.classList.add('wide-scene');pic.append(img);board.append(pic);
 if(!reviewing&&worldStoryBookOf(stage.id))worldStoryOpenLearning(stage,board);
 const storyMode=!reviewing&&typeof stage.storyRuby==='string'&&stage.storyRuby.length>0;const meaningArea=el('div',undefined,'meaningarea');if(meanings.length||storyMode){if(storyMode)meaningArea.classList.add('story-area');meaningArea.append(el('h3',storyMode?(meanings.length?'お話を かんせいさせよう':'お話を よもう'):'ことばの いみ（絵だけではわからないことば）'));board.append(meaningArea)}
 const tray=el('div',undefined,'cardtray'),feedback=el('p','カードをえらんで、合うわくにおこう。','feedback');feedback.setAttribute('role','status');
 const controls=el('div',undefined,'actions');const foot=el("div",undefined,"learningfoot");foot.append(controls,feedback);app.append(board,tray,foot);
 board.classList.toggle("withmeanings",meanings.length>0||storyMode);board.classList.toggle("meaningonly",scene.length===0&&!storyMode);meaningArea.style.setProperty("--rows",meanings.length);let limit=cfg().visibleCards||3;
 // Measure actual text (including fallback fonts) after layout and after card resizes.
 function fitFace(n){
  if(!n.isConnected)return;const w=n.querySelector('.fit-word'),r=n.querySelector('small.ruby');if(!w||!r)return;
  const cs=getComputedStyle(n),px=k=>parseFloat(cs[k])||0,availW=n.clientWidth-px('paddingLeft')-px('paddingRight'),availH=n.clientHeight-px('paddingTop')-px('paddingBottom');
  if(availW<=0||availH<=0)return;
  // Compute fresh pixel sizes from the actual card box, not the previous fitted size.
  // This is independent of the stage image, font zoom and the former size setting.
  const glyphs=x=>Math.max(1,Array.from(x.textContent).length);
  const isTray=n.classList.contains('traycard')||n.classList.contains('ghost');
  const wordSize=Math.min(isTray?44:36,availW*.95/glyphs(w),availH*(r.hidden ? .84 : .62));
  const rubySize=Math.min(isTray?22:18,wordSize*.48,availW*.95/glyphs(r),availH*.24);
  const nodes=r.hidden?[w]:[r,w],base=r.hidden?[wordSize]:[rubySize,wordSize];
  nodes.forEach((x,i)=>x.style.fontSize=Math.max(1,base[i])+'px');
  // Measure the actual Japanese/fallback font and proportionally shrink only if needed.
  const bounds=nodes.map(x=>({width:x.offsetWidth||x.getBoundingClientRect().width,height:x.offsetHeight||x.getBoundingClientRect().height}));
  const ratio=Math.min(1,availW*.96/Math.max(1,...bounds.map(b=>b.width)),availH*.96/Math.max(1,bounds.reduce((a,b)=>a+b.height,0)));
  if(ratio<1)nodes.forEach((x,i)=>x.style.fontSize=Math.max(1,base[i]*ratio)+'px');
 }
 let faceFrame=0;function fitAll(){if(!tray.isConnected)return;layoutSceneFrames();for(const n of [...frames.values(),...cards.values()])fitFace(n)}
 function refit(){cancelAnimationFrame(faceFrame);faceFrame=requestAnimationFrame(fitAll)}
 function observeFaces(){matchFaceObserver?.disconnect();if(window.ResizeObserver){matchFaceObserver=new ResizeObserver(refit);matchFaceObserver.observe(tray);matchFaceObserver.observe(board);matchFaceObserver.observe(pic);for(const n of [...frames.values(),...cards.values()])matchFaceObserver.observe(n)}fitAll();refit();document.fonts?.ready.then(()=>{if(tray.isConnected)refit()})}
 function face(n,t,show){n.replaceChildren();const r=el('small',t.reading,'ruby');r.hidden=!(cfg().rubyMode==='always'||(hintMode()&&show));const w=el('span',t.word);w.classList.add('fit-word');w.style.setProperty('--glyphs',Math.max(1,Array.from(t.word).length));r.style.setProperty('--glyphs',Math.max(1,Array.from(t.reading||'').length));n.append(r,w);if(n.isConnected)fitFace(n);refit();}
 // Assign distinct frame positions near original target centers, with a non-overlapping fallback.
 const scenePreferred=[],occupied=scene.filter(t=>t.framePosition).map(t=>t.framePosition);let frameIndex=0;for(const t of scene){const r=t.regions[0],cx=r.x+r.width/2,cy=r.y+r.height/2;const candidates=[];for(let y=0;y<=10;y++)for(let x=0;x<=10;x++){const px=.09+x*.082,py=.075+y*.085;candidates.push({x:px,y:py,d:(px-cx)**2+(py-cy)**2})}candidates.sort((a,b)=>a.d-b.d);const pos=t.framePosition||candidates.find(p=>occupied.every(q=>Math.abs(p.x-q.x)>=.18||Math.abs(p.y-q.y)>=.15))||candidates[0];if(!t.framePosition)occupied.push(pos);scenePreferred.push(pos);frameIndex++;const f=btn('',()=>attempt(t),'matchframe matchcard');f.style.left=pos.x*100+'%';f.style.top=pos.y*100+'%';f.setAttribute('aria-label','絵の空いているわく '+frameIndex);pic.append(f);frames.set(t,f)}
 let lastFrameGeometry="";function layoutSceneFrames(){if(!scene.length)return;const width=pic.clientWidth,height=pic.clientHeight,first=frames.get(scene[0]);if(!width||!height||!first?.offsetWidth||!first?.offsetHeight)return;const geometry=[width,height,first.offsetWidth,first.offsetHeight].join(':');if(geometry===lastFrameGeometry)return;lastFrameGeometry=geometry;const positions=arrangeSceneFrames(scenePreferred,width,height,first.offsetWidth,first.offsetHeight);scene.forEach((t,i)=>{const f=frames.get(t);f.style.left=positions[i].x/width*100+'%';f.style.top=positions[i].y/height*100+'%'})}
 if(storyMode){
  const passage=el('p',undefined,'story-copy');
  storyText(passage,stage,meanings,t=>{const f=btn('',()=>attempt(t),'matchcard meaningframe story-blank');f.setAttribute('aria-label',t.clue+' の答えのわく');frames.set(t,f);return f});
  meaningArea.append(passage);
 }else for(const t of meanings){const row=el('div',undefined,'meaningrow'),f=btn('',()=>attempt(t),'matchcard meaningframe');f.setAttribute('aria-label',t.clue+' の答えのわく');row.append(reviewing?nbClue(t):clueText(t),f);meaningArea.append(row);frames.set(t,f)}
 let hintDeadline=0;function arm(delay=15000){clearTimeout(hintTimer);hintDeadline=0;if(!hintMode()||placed.size===batch.length)return;hintDeadline=Date.now()+delay;hintTimer=setTimeout(()=>{hintDeadline=0;if(!app.contains(tray))return;const t=selected||[...cards.keys()][0];if(t){hinted=t;refreshHint();playCue("hint")}},delay)}
 function refreshHint(){if(hintButton){operationLabel(hintButton,'hint',revealed?'ふりがなを けす':'よみのヒント');hintButton.setAttribute('aria-pressed',String(revealed))}for(const t of placed)face(frames.get(t),t,revealed);for(const [t,f] of frames)f.classList.toggle('matchhint',t===hinted&&!placed.has(t));for(const [t,c] of cards){c.classList.toggle('matchhint',t===hinted);face(c,t,revealed||t===hinted)}}
 function select(t){playCue("select");selected=t;for(const [x,c] of cards)c.setAttribute('aria-pressed',String(x===t));hinted=null;refreshHint();arm()}
 function attempt(target,source=selected){if(!source||placed.has(target)||placed.has(source))return;const ok=source===target;record(source,ok);if(!ok){playCue("wrong");if(reviewing)reviewMistakes++;feedback.textContent='もういちど やってみよう。';arm();return}placed.add(source);const id=recordKey(source);const before=total();if(reviewing)awardDailyStars('review','scene:'+id);else earnAnswer(recordKey(source),false);save();playCue(["correct",...rewardCues(before,total())]);const f=frames.get(source);face(f,source,revealed||source===hinted);f.disabled=true;f.classList.add('placed');f.classList.remove('matchhint');matchFaceObserver?.unobserve(cards.get(source));cards.get(source).remove();cards.delete(source);selected=null;hinted=null;feedback.textContent='○ せいかい！';update();if(placed.size===batch.length){clearTimeout(hintTimer);if(!reviewing&&worldStoryBookOf(stage.id)){feedback.textContent='つぎのページへ';worldStoryPageCleared(stage,board);return}controls.append(btn('クリア！',()=>reviewing?nextReview():finish(),'primary'));feedback.textContent='ぜんぶ おけたね！';playCue("clear")}else arm()}
 function add(t){const c=btn('',()=>select(t),'matchcard traycard');c.setAttribute('aria-pressed','false');face(c,t,revealed);cards.set(t,c);tray.append(c);fitFace(c);matchFaceObserver?.observe(c);c.onpointerdown=e=>{if(e.button!==0)return;const g=el('div',undefined,'ghost matchcard');g.style.width=c.offsetWidth+'px';g.style.height=c.offsetHeight+'px';face(g,t,revealed||t===hinted);document.body.append(g);fitFace(g);drag={g,x:e.clientX,y:e.clientY};c.setPointerCapture(e.pointerId);move(e)};function move(e){if(drag){drag.g.style.left=e.clientX+'px';drag.g.style.top=e.clientY+'px'}}c.onpointermove=move;c.onpointerup=e=>{if(!drag)return;const d=drag;d.g.remove();drag=null;if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<8)return;playCue("select");const f=document.elementFromPoint(e.clientX,e.clientY)?.closest('.matchcard');for(const [target,node] of frames)if(node===f){attempt(target,t);break}};c.onpointercancel=()=>{if(drag)drag.g.remove();drag=null}}
 function update(){progress.textContent=`おけたカード ${placed.size} / ${batch.length}`;fill.style.width=100*placed.size/batch.length+'%';for(const t of batch)if(cards.size<limit&&!placed.has(t)&&!cards.has(t))add(t);refreshHint()}
 function syncHintButton(){if(!hintMode()){hintButton?.remove();hintButton=null;return}if(!hintButton){hintButton=btn('よみのヒント',()=>{revealed=!revealed;hinted=null;refreshHint();if(revealed)playCue('hint')});controls.prepend(hintButton)}refreshHint()}syncHintButton();update();observeFaces();arm();
 function openLearningSettings(){
  const nodes=[...app.childNodes],before={...cfg()}, remaining=hintDeadline?Math.max(0,hintDeadline-Date.now()):null;
  settings(()=>{
   clear();document.body.classList.add('learning');app.replaceChildren(...nodes);resumeLearning=openLearningSettings;
   limit=cfg().visibleCards||3;
   for(const [t,c] of [...cards].slice(limit)){c.remove();cards.delete(t);if(selected===t)selected=null;if(hinted===t)hinted=null}
   if(before.rubyMode!==cfg().rubyMode){revealed=false;hinted=null}
   if(!hintMode())hinted=null;
   syncHintButton();update();observeFaces();for(const [t,c] of cards)c.setAttribute('aria-pressed',String(t===selected));
   if(before.rubyMode!==cfg().rubyMode)arm();else if(remaining!==null)arm(remaining);else if(!hinted)arm();
  },true);
 }
 resumeLearning=openLearningSettings;
}
function worldRetryReady(id){
 const p=worldStudyProgress(id),selected=p.rows.filter(r=>r.stage&&eligible(r.stage).length);
 return p.ready&&!worldComplete(id)&&(worldStagesCleared(id)||(selected.length>0&&selected.every(r=>r.cleared)));
}
function worldStudyNotice(id){
 const p=worldStudyProgress(id);
 if(pendingWorldMedal(id))return medalAward(id);
 if(worldComplete(id))return world(id);
 clear();
 const isStory=areas.story[1].some(w=>w[0]===id),reward=isStory?'ピンズ':secretStageIds[id]?'たからもの':'メダル';
 const h=el('section',undefined,'hero world-study-notice');
 h.append(el('h1',worldStagesCleared(id)?'ワールドクリア！':'今の設定の ステージクリア！'),
  el('p','よく がんばったね！'),
  el('h2',p.total>p.answered?reward+'まで あと '+(p.total-p.answered)+'問':reward+'まで あと '+p.rows.filter(r=>!r.cleared).length+'ステージ'),
  el('p','すべてのステージと すべての問題を クリアすると '+reward+'が もらえるよ。'),
  el('p','正解した問題：'+p.answered+' / '+p.total+'問'));
 const progress=el('progress');progress.max=p.total||1;progress.value=p.answered;progress.setAttribute('aria-label','正解した問題');h.append(progress);
 h.append(el('p','設定で 1・2・3年生を すべてえらび、問題の数を「全部」にして、もう一度 チャレンジしよう。','world-study-instruction'),
  btn('設定をひらく',()=>settings(()=>worldStudyNotice(id)),'primary'));
 const list=el('div',undefined,'world-study-list');
 for(const row of p.rows.filter(r=>r.stage&&(!r.cleared||r.answered<r.total))){
  const text='ステージ '+String(row.index).padStart(2,'0')+'　'+row.stage.title+'　'+row.answered+' / '+row.total+'問'+(!row.cleared?'（未クリア）':'');
  const needsSettings=!eligible(row.stage).some(t=>!state.earned.includes(row.sid+':'+t.wordId))&&row.answered<row.total;
  const ss=p.rows.map(r=>r.stage).filter(Boolean),status=stageStatus(row.stage,ss.indexOf(row.stage),ss);
  const b=btn(text,()=>needsSettings||!eligible(row.stage).length?settings(()=>worldStudyNotice(id)):status==='locked'?world(id):start(row.stage));
  list.append(b);
 }
 h.append(list);const a=areaOfStage(p.rows[0]?.sid);if(a&&pendingAreaGlobe(a))h.append(btn('エリアの宝物を うけとる',()=>areaGlobeAward(a)));h.append(btn('ステージをえらぶ',()=>world(id)),btn('世界をえらぶ',worlds));app.append(h);
}
function finish(completedNow=true){
 if(reviewing)return nextReview();
 if(completedNow)studyRhythm.confirmStageClear();
 clear();
 const before=total(),areaId=areaOfStage(stage.id),hadArea=hasAreaGlobe(areaId),fresh=earnClear(stage.id);
 save();
 const openWorldStories=areaId==='story'&&worldStoryIntroPending();
 const nextArea=(!hadArea||openWorldStories)&&pendingAreaGlobe(areaId)?areaId:null;
 const wid=stage.id.slice(0,3),secret=!!secretStageIds[wid],medal=!secret&&pendingWorldMedal(wid);
 if(medal&&pendingMasterTitle()){masterTitleRecord().pendingMedal=wid;save()}
 if(fresh&&rewardCues(before,total()).length)playCue(rewardCues(before,total()));
 if(wid==='w25'&&stage.walkVideo)playCue('clear');
 const h=el('section',undefined,'hero');h.classList.add('celebrate');
 h.append(operationLabel(el('h1'),'star','ステージクリア！'),el('p',stage.title),el('p',fresh?'クリアボーナス ★ 3':total()>before?'再チャレンジボーナス ★ '+(total()-before):'もういちど クリアできたね！'));
 if(secret&&pendingGlobe(wid)){h.append(btn('たからものを うけとる',()=>globeAward(wid,nextArea),'primary'));app.append(h);return}
 if(medal){h.append(btn(areas.story[1].some(w=>w[0]===wid)?'ピンズを うけとる':'メダルを うけとる',()=>medalAward(wid,nextArea),'primary'));app.append(h);return}
 if(worldRetryReady(wid)){worldStudyNotice(wid);return}
 if(nextArea&&!pendingMasterTitle()){h.append(btn('エリアの宝物を うけとる',()=>areaGlobeAward(nextArea),'primary'));app.append(h);return}
 if(pendingMasterTitle()){h.append(btn('つぎへ',masterTitleNext,'primary'));app.append(h);return}
 if(openWorldStories){h.append(btn('世界の物語へ すすむ',()=>areaEntry('story'),'primary'));app.append(h);return}
 const ss=stages.filter(s=>s.id.slice(0,3)===wid&&eligible(s).length),n=ss[ss.indexOf(stage)+1];
 if(n)h.append(btn('つぎの ステージ',()=>start(n),'primary'));
 h.append(btn('ステージをえらぶ',()=>world(wid)),btn('もういちど',()=>start(stage)));app.append(h);
}
function settings(onClose=backHome,inLearning=false,reviewOnly=false,dialogOptions=null){
 reviewOnly=reviewOnly||reviewing||document.body.classList.contains('reviewroom');
 if(typeof onClose!=='function')onClose=backHome;
 const container=dialogOptions?.container||app;
 if(!dialogOptions){clear();container.classList.add('settingsview');}
 const readings={'勉強':'べんきょう','何年生':'なんねんせい','年生':'ねんせい','漢字':'かんじ','問題':'もんだい','数':'かず','問':'もん','全部':'ぜんぶ','見':'み','方':'かた','文字':'もじ','大':'おお','遊':'あそ','動':'うご','運':'はこ','使':'つか','出':'だ','音':'おと','先生':'せんせい','消':'け'};
 function withRuby(node,label){const re=new RegExp(Object.keys(readings).sort((a,b)=>b.length-a.length).join('|'),'g');let pos=0;for(const m of label.matchAll(re)){node.append(document.createTextNode(label.slice(pos,m.index)));const r=el('ruby',m[0]);r.append(el('rt',readings[m[0]]));node.append(r);pos=m.index+m[0].length}node.append(document.createTextNode(label.slice(pos)));return node}
 function labelEl(tag,label){return withRuby(el(tag),label)}
 const top=el('div',undefined,'settingtop'),status=el('p','せっていは じどうで ほぞんされます','settingstatus');
 status.setAttribute('role','status');const close=btn('',()=>onClose(),'settingclose');close.append(operationImage('close'));close.setAttribute('aria-label','せっていを とじる');top.append(el('h1','せってい'),close);container.append(top,status);
 const box=el('div',undefined,'settingpanels');container.append(box);
 function persist(){if(!cfg().sound||!cfg().volume)stopAudio();apply();save();dialogOptions?.onChange();status.textContent=document.getElementById('save-warning').hidden?'✓ せっていを ほぞんしました':'ほぞんできませんでした';}
 function panel(title){const p=el('section',undefined,'settingpanel');p.append(labelEl('h2',title));box.append(p);return p}
 function group(p,title){const g=el('fieldset',undefined,'settinggroup');g.append(labelEl('legend',title));const row=el('div',undefined,'settingchoices');g.append(row);p.append(g);return row}
 function options(p,title,k,opts){const row=group(p,title);for(const [v,label,sample] of opts){const l=el('label',undefined,'settingchoice'),r=el('input');r.type='radio';r.name=k;r.checked=cfg()[k]===v;r.onchange=()=>{cfg()[k]=v;if(k==='rubyMode')cfg().hintMode=v==='hint'?'manual':'none';persist()};l.append(r);if(k==='sound')l.append(operationImage(v?'sound-on':'sound-off'));if(sample){const ex=el('span',undefined,'settingsample');if(k==='rubyMode'&&v==='always'){const ru=el('ruby','山');ru.append(el('rt','やま'));ex.append(ru)}else {if(sample==='山'||sample==='？ 山'){const ru=el('ruby',sample);ru.append(el('rt','やま'));ex.append(ru);if(k==='rubyMode')ru.className='rubyexample-hidden'}else ex.textContent=sample;}if(k==='size')ex.dataset.preview=v;l.append(ex)}l.append(labelEl('span',label));row.append(l)}return row}
 const study=panel('📖 勉強'),grades=group(study,'何年生の漢字？');if(inLearning)study.append(el('p','勉強の設定は つぎのステージから かわります。','settingnote'));
 for(const n of [1,2,3]){const l=el('label',undefined,'settingchoice'),c=el('input');c.type='checkbox';c.checked=cfg().grades.includes(n);c.onchange=()=>{const next=c.checked?[...cfg().grades,n]:cfg().grades.filter(x=>x!==n);if(!next.length){c.checked=true;return}cfg().grades=next;persist()};l.append(c,el('strong',String(n),'settingsample'),labelEl('span','年生'));grades.append(l)}
 options(study,'問題の数','count',[[3,'3問'],[5,'5問'],[8,'8問'],[0,'全部'],...[4,6,7,9,10].filter(n=>cfg().count===n).map(n=>[n,n+'問'])]);
 const view=panel('👀 見え方');options(view,'カードの ふりがな・ヒント','rubyMode',[['always','いつも出す','山'],['hint','ヒントを使う','？ 山'],['none','出さない','山']]);view.append(el('p','いみの もんだいの ふりがなは いつも でます。','settingnote'));
 const op=panel('👆 遊び方');options(op,'カードの数','visibleCards',[[3,'3まい'],[4,'4まい'],[5,'5まい']]);
 const audio=panel('🔊 音');options(audio,'音','sound',[[true,'ON（あり）'],[false,'OFF（なし）']]);
 const details=el('details',undefined,'teacherreset');details.append(labelEl('summary','先生のメニュー'),btn('きろくを 全部 消す',()=>{if(confirm('星・クリア・たからもの・庭・きろくを 全部 消しますか？')){state.earned=[];state.cleared=[];delete state.retainedStars;delete state.starBonuses;delete state.japaneseStoryAccess;state.spent=0;state.owned=[];state.garden={};state.records={};state.unlocked=[];state.rewards={};delete state.reviewProgress;delete state.world29;save();home()}}));container.append(details);const reset=details.querySelector('button');reset.textContent='';withRuby(reset,'きろくを 全部 消す');
}


const groups=[['花と木',4,'🌷🌻🌼🌸🌹🪻🌱🌿🍀🌳','チューリップ,ひまわり,白い花,桜,バラ,ラベンダー,芽,ハーブ,クローバー,木,にんじん,レタス,ラディッシュ,パンジー,マーガレット,松の盆栽,もみじの盆栽,すずらんの鉢植え,パキラ,モンステラ,ヤシ,ガジュマル,サボテン'],['どうぶつ',6,'','うさぎ,りす,ことり,ねこ,フレンチブルドッグ,ひつじ,くま,きつね,かめ,はりねずみ,ハムスター,モルモット'],['庭の道具',5,'','ベンチ,じょうろ,植木鉢,木のブランコ,風車,ランタン,小さな橋,噴水,柵,石の道,鳥の巣,手おし車,小鳥の水あび台,ピクニックシート,石のアーチ,クリスマスツリー,プール,すべり台,街灯,お地蔵さま（三人）,バーベキューセット,ソロテント,キャンプファイヤー,雪だるま'],['おやつ',3,'','りんご,いちご,ぶどう,みかん,さくらんぼ,ケーキ,クッキー,プリン,ドーナツ,アイス'],['空と海',8,'','星,月,太陽,雲,虹,貝がら,魚,イルカのぬいぐるみ,帆船,灯台'],['学校の宝物',5,'','本,絵本,色鉛筆,折り紙,ノート,筆箱,地球儀,時計,絵の具,ピクニックバスケット']];
const treasurePrices = [
 [12,14,11,18,17,15,12,13,14,22,12,13,14,16,15,32,32,22,26,27,28,28,21],
 [18,18,16,22,23,21,25,25,23,24,21,23],
 [23,13,12,20,28,22,36,40,25,28,17,21,23,19,32,42,48,44,32,36,45,39,35,30],
 [4,4,4,6,6,6,8,9,9,11],
 [16,18,18,17,23,19,24,28,33,36],
 [12,13,12,11,12,14,22,21,18,24],
 [39,42,45,41,72,35],
 [24,26,30,29,34,39],
 [48,54,60,66,74,135,104],
 [4,5,5,6,6,9],
 [20,19,21,25,25,33],
 [20,31,15,19,31],
 [19,26,22,18,22],
 [84,66,165,165,165],
 [58,58,69]
];
const treasureSeries = [
 ...groups.map(([label,,,names])=>[label,names]),
 ['宝石','ルビー,サファイア,エメラルド,アメジスト,ダイヤモンド,アクアマリン'],
 ['星の砂','朝焼け,夕焼け,星空,月明かり,オーロラ,銀河'],
 ['ミニスノードーム','花畑,森林,海,星空,月夜,お城,クリスマス'],
 ['こんぺいとう','桜色,水色,若草色,すみれ色,たまご色,虹色'],
 ['ぬいぐるみ','くま,うさぎ,ねこ,きつね,ペンギン,恐竜'],
 ['池のなかま','金魚,こい,メダカ,ハス,ウーパールーパー'],
 ['原宿スイーツ','わたあめ,レインボークレープ,フルーツあめ,虹色ロリポップ,デコドーナツ'],
 ['特別な宝物','ピンズの額縁,天体望遠鏡,ゲーム機（赤と青）,ゲーム機（パステル）,ゲーム機（黄と青）'],
 ['庭の季節','雪,枯れ葉,桜の木']
].map(([label,names],series)=>({
 label,
 items:names.split(',').map((name,index)=>({
  id:`${series}-${index}`,name,series,price:treasurePrices[series][index]
 }))
}));
const isFoodSeries=series=>series===3||series===9;
const retiredFoodIds=new Set(treasureSeries.flatMap((group,series)=>
 isFoodSeries(series)?group.items.map(item=>item.id):[]
));
const discontinuedTreasureIds=new Set(['4-0','4-1','4-2','4-3','2-2','1-6','1-7','10-3']);
const retiredTreasureIds=new Set([...retiredFoodIds,...discontinuedTreasureIds]);
const items=treasureSeries.flatMap(group=>group.items.filter(item=>!retiredTreasureIds.has(item.id)));
const treasureById=new Map(items.map(item=>[item.id,item]));

function removeRetiredTreasures(){
 state.owned=state.owned.filter(id=>!retiredTreasureIds.has(id));
 for(const [slot,id] of Object.entries(state.garden)){
  if(retiredTreasureIds.has(id))delete state.garden[slot];
 }
}
const allTreasureIds=series=>items.filter(item=>item.series===series).map(item=>item.id);
const treasureDepartments=[
 ['plants','花・植物',[
  '0-0','0-1','0-2','0-4','0-5','0-13','0-14','0-17','0-6','0-7','0-8',
  '0-10','0-11','0-12','0-9','0-3','0-15','0-16','0-18','0-19','0-20','0-21','0-22'
 ]],
 ['animals','どうぶつ',['1-3','1-4','1-0','1-10','1-11','1-1','1-2','1-5','1-8','1-9']],
 ['pond','池と水辺',['11-0','11-1','11-2','11-4','11-3','4-6','4-8','4-5','4-9','4-4']],
 ['garden','庭と遊具',['2-0','2-3','2-17','2-16','2-10','2-12','2-1','2-11','2-4','2-5','2-18','2-6','2-7','2-8','2-9','2-14','2-19']],
 ['outdoor','ピクニック・キャンプ',['5-9','2-13','2-20','2-21','2-22','13-1']],
 ['seasons','季節の飾り',['14-2','14-1','14-0','2-23','2-15']],
 ['sweets','原宿スイーツ',allTreasureIds(12)],
 ['plush','ぬいぐるみ',[...allTreasureIds(10),'4-7']],
 ['gems','宝石',allTreasureIds(6)],
 ['sand','星の砂',allTreasureIds(7)],
 ['globes','スノードーム',allTreasureIds(8)],
 ['keepsakes','小物・特別な宝物',[...allTreasureIds(5).filter(id=>id!=='5-9'),'13-0','13-2','13-3','13-4']]
];
const displayTreasureIds=treasureDepartments.flatMap(([, ,ids])=>ids);
const orderedTreasures=displayTreasureIds.map(id=>treasureById.get(id));
const treasureDepartmentByItem=new Map(treasureDepartments.flatMap(([department,,ids])=>ids.map(id=>[id,department])));
const treasurePages=treasureDepartments.flatMap(([department,,ids])=>
 Array.from({length:Math.ceil(ids.length/6)},(_,page)=>({
  department,items:ids.slice(page*6,page*6+6).map(id=>treasureById.get(id))
 }))
);
function treasureImage(item){
 const picture=el('img',undefined,'treasure-picture');
 picture.alt='';
 picture.src='assets/treasures/'+item.id+'.webp?v='+(['0-22','1-4','2-3','2-20','2-23','4-7','5-9'].includes(item.id)?'garden-release':'step07-r2');
 picture.decoding='async';
 picture.draggable=false;
 return picture;
}
function treasureName(item){
 return item.series>=7&&item.series<=10?item.name+'の'+treasureSeries[item.series].label:item.name;
}
function treasureDetails(item,fromShop){
 const owned=state.owned.includes(item.id);
 const dialog=el('dialog',undefined,'treasure-dialog');
 const title=el('h2',treasureName(item));
 title.id='treasure-detail-title';
 dialog.setAttribute('aria-labelledby',title.id);
 dialog.append(title,treasureImage(item));
 if(fromShop){
  const rank=1+[18,30,45,70].filter(price=>item.price>=price).length;
  const cost=owned?'交換ずみ':`星 ${item.price} 個　（もっている星 ${balance()} 個）`;
  dialog.append(el('p',cost),el('p','レア度 '+ '★'.repeat(rank)));
  if(!owned){
   if(balance()<item.price)dialog.append(el('p','星が あと '+(item.price-balance())+' 個 ひつようだよ。'));
   else dialog.append(btn('交換する',()=>{
    if(!purchase(item.id))return;
    dialog.close();
    playCue('item');
    shop(treasureName(item)+' を手に入れたよ！');
   },'primary'));
  }
 }
 dialog.append(btn('とじる',()=>dialog.close()));
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);
 dialog.showModal();
}
function page(title,sub){clear();app.append(operationLabel(btn('',worlds),'back','ホーム'),el('h1',title),el('p',sub))}
function wallet(){return el('p',`つかえる星 ★ ${balance()}　／　集めた星 ★ ${total()}`,'wallet')}
function purchase(id){const it=treasureById.get(id);if(!it||state.owned.includes(id)||balance()<it.price)return false;state.spent+=it.price;state.owned.push(id);save();return true}
function room(id,title,back,refresh){clear();document.body.classList.add('worldmap','rewardroom');const map=el('section',undefined,'worldcanvas roomcanvas room-'+id);const bg=el('img',undefined,'worldbackground');bg.src='assets/home/'+id+'.webp'+(id==='shop'?'?v=treasure07':id==='garden'?'?v=garden-pond-bench-v4':'');bg.alt=title;map.append(bg);const hud=el('div',undefined,'maphud areahud');const w=el('div',undefined,'mapwallet');const star=el('img');star.src='assets/icons/star.png';star.alt='星';w.append(star,el('strong',String(balance())));hud.append(iconButton('もどる','back',back,'mapsettings'),el('h1',title,'areatitle'),w,iconButton('設定','settings',()=>settings(refresh),'mapsettings'));map.append(hud);const nav=el('nav',undefined,'mapnav');for(const [label,icon,fn] of [['ぼうけん','adventure',worlds],['自分の家','home',houseEntry],['ふく習','review',review],['学習記ろく','records',records]])nav.append(iconButton(label,icon,fn,'mapnavbutton'));nav.children[1].setAttribute('aria-current','page');app.append(map,nav);return map}
let shopPage=0, bookPage=0, selectedItem=null, gardenPage=0;
function shop(message=''){
 const map=room('shop','お店',houseEntry,shop);
 const current=treasurePages[shopPage];
 const tools=el('div',undefined,'treasure-shop-tools');
 const select=el('select');
 select.setAttribute('aria-label','宝物の種類');
 for(const [department,label] of treasureDepartments){
  const option=el('option',label);
  option.value=department;
  select.append(option);
 }
 select.value=current.department;
 select.onchange=()=>{
  shopPage=treasurePages.findIndex(page=>page.department===select.value);
  shop();
  app.querySelector('.treasure-shop-tools select')?.focus();
 };
 const prev=btn('〈',()=>{shopPage--;shop();app.querySelector('.shop-prev:not(:disabled)')?.focus()},'shop-edge shop-prev');
 const next=btn('〉',()=>{shopPage++;shop();app.querySelector('.shop-next:not(:disabled)')?.focus()},'shop-edge shop-next');
 prev.setAttribute('aria-label','前の商品ページ');
 next.setAttribute('aria-label','次の商品ページ');
 prev.disabled=shopPage===0;
 next.disabled=shopPage===treasurePages.length-1;
 tools.append(select);
 map.append(tools,prev,next);
 const shelf=el('div',undefined,'treasure-shelves');
 for(const item of current.items){
  const owned=state.owned.includes(item.id);
  const product=btn('',()=>treasureDetails(item,true),'treasure-product');
  product.classList.toggle('owned',owned);
  product.disabled=owned;
  product.append(treasureImage(item),el('strong',item.name),el('span',owned?'交換ずみ':'★ '+item.price));
  shelf.append(product);
 }
 map.append(shelf);
 if(typeof message==='string'&&message){
  const status=el('p',message,'treasure-shop-status');
  status.setAttribute('role','status');
  map.append(status);
 }
}
const bookPageSize=6;
function collection(){
 const map=room('collection','たからもの図鑑',houseEntry,collection);
 const spreadSize=bookPageSize*2;
 const spreadCount=Math.ceil(items.length/spreadSize);
 for(const side of [0,1]){
  const start=bookPage*spreadSize+side*bookPageSize;
  const sheet=el('div',undefined,'treasure-sheet treasure-sheet-'+side);
  for(const item of orderedTreasures.slice(start,start+bookPageSize)){
   if(state.owned.includes(item.id)){
    const entry=btn('',()=>treasureDetails(item,false),'treasure-entry');
    entry.append(treasureImage(item),el('strong',treasureName(item)));
    sheet.append(entry);
   }else{
    const unknown=el('span','？','treasure-entry treasure-unknown');
    unknown.setAttribute('aria-label','まだ見つけていない宝物');
    sheet.append(unknown);
   }
  }
  map.append(sheet);
 }
 const prev=btn('〈',()=>{bookPage--;collection();app.querySelector('.treasure-prev:not(:disabled)')?.focus()},'treasure-edge treasure-prev');
 const next=btn('〉',()=>{bookPage++;collection();app.querySelector('.treasure-next:not(:disabled)')?.focus()},'treasure-edge treasure-next');
 prev.setAttribute('aria-label','前の見開き');
 next.setAttribute('aria-label','次の見開き');
 prev.disabled=bookPage===0;
 next.disabled=bookPage>=spreadCount-1;
 const found=items.filter(item=>state.owned.includes(item.id)).length;
 const left=bookPage*2+1;
 const last=Math.ceil(items.length/bookPageSize);
 const pages=left===last?String(left):left+'–'+(left+1);
 map.append(prev,next,el('p',`宝もの ${found} / ${items.length}　・　${pages} / ${last} ページ`,'treasure-book-count'));
}

const gardenZones=[
 ['畑','planter',5],
 ['木の台の上段','bonsai',4],
 ['どうぶつの広場','animals',3],
 ['丸テーブル','table',4],
 ['庭の石と道具置き場','tools',4],
 ['切り株と石の台','display',4],
 ['芝生','lawn',22],
 ['小道わき','pathside',2],
 ['池','pond',5],
 ['木の台の手前の段','bonsai-front',4],
 ['木のプランター','raised',3],
 ['木の枝','tree',3],
 ['プールの水面','pool',1]
];
const gardenZoneOffsets=gardenZones.map((_,zone)=>gardenZones.slice(0,zone).reduce((sum,[,,count])=>sum+count,0));
const gardenPageSize=gardenZones.reduce((sum,[,,count])=>sum+count,0);
const blockedGardenOffset=gardenZoneOffsets[7];
const gardenPlantIds=new Set(['0-6','0-8','0-9','0-10','0-11','0-12','0-13','0-14']);
const gardenWaterIds=new Set(['4-6']);
const boatId='4-8', poolId='2-16';
const gardenSeasons=new Map([['14-0','winter'],['14-1','autumn'],['14-2','spring']]);
const pondTreasureSeries=11;
const gardenGroundIds=new Set(['2-0','2-2','2-3','2-4','2-6','2-7','2-8','2-9','2-11','2-12','2-13','2-14','2-15','2-16','2-17','2-18','2-19','2-20','2-21','2-22','2-23','14-2']);
const gardenPickerGroups=[
 ['植物',['plants']],['動物',['animals']],['水辺',['pond']],
 ['お庭',['garden','outdoor','seasons']],['おやつ',['sweets']],
 ['小物',['plush','gems','sand','globes','keepsakes']]
];
let gardenPickerGroup=0, gardenPickerScroll=0, gardenPickerOpen=false;
function enterGarden(){
 gardenPickerOpen=false;
 selectedItem=null;
 gardenVisits.clear();
 garden();
}
function legacyGardenZone(item){
 if(item.series===0)return gardenPlantIds.has(item.id)?0:1;
 if(item.series===1)return 2;
 if(item.series===2)return 4;
 return 5;
}
function fittingGardenZones(item){
 if(item.series===pondTreasureSeries)return [8];
 if(gardenWaterIds.has(item.id))return [8,3,5];
 if(item.id===boatId)return [8,12,3,5];
 if(gardenSeasons.has(item.id)||item.id===poolId)return [6];
 if(item.id==='13-1')return [4,6,7];
 if(item.id==='2-10')return [5,6,7,11];
 if(item.id==='2-5')return [1,3,4,5,7,11];
 if(item.id==='2-6'||item.id==='2-9')return [7,6];
 if(item.series===2)return gardenGroundIds.has(item.id)?[4,6,7]:[1,3,4,5,7];
 if(item.series===0)return gardenPlantIds.has(item.id)?[0,6,10]:[1,9,5,6];
 if(item.series===1)return [2,6];
 return [5,3,1];
}
function gardenSlot(page,zone,index){
 return page*gardenPageSize+gardenZoneOffsets[zone]+index;
}
function firstFreeGardenSlot(zones,startPage=0){
 for(let page=startPage;;page++){
  for(const zone of zones){
   for(let index=0;index<gardenZones[zone][2];index++){
    const slot=gardenSlot(page,zone,index);
    if(!state.garden[slot]&&gardenSlotAvailable(slot))return slot;
   }
  }
 }
}
function migrateGarden(){
 if(state.gardenZonesV10)return;
 const oldPlacements=Object.entries(state.garden);
 state.garden={};
 if(state.gardenZonesV9||state.gardenZonesV8||state.gardenZonesV7||state.gardenZonesV6||state.gardenZonesV5||state.gardenZonesV4||state.gardenZonesV3||state.gardenZonesV2||state.gardenZonesV1){
  const oldPageSize=(state.gardenZonesV9||state.gardenZonesV8)?61:state.gardenZonesV7?50:state.gardenZonesV6?49:state.gardenZonesV5?38:state.gardenZonesV4?34:state.gardenZonesV3?30:state.gardenZonesV2?22:18;
  const oldOffsets=(state.gardenZonesV9||state.gardenZonesV8)?[0,5,9,12,16,20,24,43,45,50,54,57,60]:state.gardenZonesV7?[0,5,9,12,16,20,24,32,34,39,43,46,49]:
   state.gardenZonesV6?[0,5,9,12,16,20,24,32,34,39,43,46]:
   state.gardenZonesV5?[0,5,9,12,16,20,24,27,29,34]:[0,3,7,10,14,18,22,25,27,30];
  const misplaced=[];
  for(const [key,id] of oldPlacements){
   const slot=Number(key);
   if(!Number.isSafeInteger(slot)||slot<0||!treasureById.has(id))continue;
   const offset=slot%oldPageSize;
   const page=Math.floor(slot/oldPageSize);
   const zone=oldPageSize===18?Math.floor(offset/3):oldOffsets.findLastIndex(start=>start<=offset);
   const index=offset-(oldPageSize===18?zone*3:oldOffsets[zone]);
   if(id==='4-7'&&zone===8){
    misplaced.push({id,page,zones:[3,5,1]});
   }else if(zone===7&&index===0){
    const allowed=fittingGardenZones(treasureById.get(id));
    misplaced.push({id,page,zones:allowed.includes(7)?[7,...allowed.filter(z=>z!==7)]:allowed});
   }else state.garden[gardenSlot(page,zone,index)]=id;
  }
  for(const {id,page,zones} of misplaced)state.garden[firstFreeGardenSlot(zones,page)]=id;
 }else{
  for(const id of new Set(oldPlacements.map(([,id])=>id))){
   const item=treasureById.get(id);
   if(item)state.garden[firstFreeGardenSlot([legacyGardenZone(item)])]=id;
  }
 }
 state.gardenZonesV10=true;
 save();
}
function onGardenPage(page,visit){
 const start=page*gardenPageSize;
 for(let slot=start;slot<start+gardenPageSize;slot++){
  if(visit(state.garden[slot],slot))return slot;
 }
 return null;
}
function gardenSlotAvailable(slot){
 const offset=slot%gardenPageSize;
 if(offset===blockedGardenOffset)return false;
 if(offset!==gardenZoneOffsets[12])return true;
 return onGardenPage(Math.floor(slot/gardenPageSize),id=>id===poolId)!==null;
}
function gardenSlotAllowed(slot,item,zones=fittingGardenZones(item)){
 if(!gardenSlotAvailable(slot))return false;
 const occupant=state.garden[slot];
 if(occupant)return occupant===item.id||gardenSeasons.has(occupant)&&gardenSeasons.has(item.id);
 const offset=slot%gardenPageSize;
 return zones.some(zone=>offset>=gardenZoneOffsets[zone]&&offset<gardenZoneOffsets[zone]+gardenZones[zone][2]);
}
function place(slot,id){
 const item=treasureById.get(id);
 if(!item||!state.owned.includes(id)||!Number.isSafeInteger(slot)||slot<0)return false;
 if(!gardenSlotAllowed(slot,item))return false;
 const page=Math.floor(slot/gardenPageSize);
 if(gardenSeasons.has(id)){
  const previous=onGardenPage(page,value=>gardenSeasons.has(value));
  if(previous!==null)delete state.garden[previous];
 }
 if(id===poolId){
  const previous=Object.keys(state.garden).find(key=>state.garden[key]===poolId);
  if(previous!==undefined){
   const oldWater=gardenSlot(Math.floor(Number(previous)/gardenPageSize),12,0);
   const newWater=gardenSlot(page,12,0);
   if(oldWater!==newWater&&state.garden[oldWater]){
    state.garden[newWater]=state.garden[oldWater];
    delete state.garden[oldWater];
   }
  }
 }
 for(const key of Object.keys(state.garden)){
  if(state.garden[key]===id)delete state.garden[key];
 }
 state.garden[slot]=id;
 save();
 return true;
}
function gardenItemClass(item,zone){
 if(zone===12)return 'garden-pool-boat';
 if(zone===8)return item.id==='11-3'?'garden-lotus':item.id===boatId?'garden-floats':'garden-swimmer';
 if(item.id===poolId)return 'garden-pool';
 if(item.id==='14-2')return 'garden-cherry';
 if(item.id==='2-20')return 'garden-large garden-grill';
 if(item.id==='2-22')return 'garden-large garden-fire';
 if(zone===0||zone===10)return 'garden-bed-plant';
 if(item.id==='2-6')return 'garden-bridge';
 if(item.id==='2-9')return 'garden-paving';
 if(gardenGroundIds.has(item.id))return 'garden-large';
 if(item.series===0)return gardenPlantIds.has(item.id)?'garden-seedling':'garden-potted';
 if(item.series===1)return 'garden-animal';
 if(item.series===6)return 'garden-mini';
 return 'garden-ornament';
}
function gardenPicker(owned,selected,onDrag){
 const panel=el('div',undefined,'garden-picker');
 panel.id='garden-item-picker';
 panel.setAttribute('aria-label','庭に置く宝もの');
 if(!owned.length){
  panel.append(el('p','お店で宝ものを手に入れると、ここに並ぶよ。'),btn('お店へ',shop));
  return panel;
 }
 const categories=el('div',undefined,'garden-picker-categories');
 categories.setAttribute('role','group');
 categories.setAttribute('aria-label','宝ものの種類');
 const matches=([,departments],item)=>departments.includes(treasureDepartmentByItem.get(item.id));
 const available=gardenPickerGroups.map(group=>owned.some(item=>matches(group,item)));
 if(!available[gardenPickerGroup]){
  gardenPickerGroup=available.indexOf(true);
  gardenPickerScroll=0;
 }
 for(const [index,group] of gardenPickerGroups.entries()){
  const button=btn(group[0],()=>{
   gardenPickerGroup=index;
   gardenPickerScroll=0;
   garden('category-'+index);
  });
  button.disabled=!available[index];
  button.dataset.gardenFocus='category-'+index;
  button.setAttribute('aria-pressed',String(index===gardenPickerGroup));
  categories.append(button);
 }
 const row=el('div',undefined,'garden-picker-row');
 const track=el('div',undefined,'garden-picker-track');
 track.setAttribute('role','group');
 track.setAttribute('aria-label','持っている宝もの');
 const placed=new Set(Object.values(state.garden));
 for(const item of owned.filter(item=>matches(gardenPickerGroups[gardenPickerGroup],item))){
  const button=btn('',()=>{
   gardenPickerScroll=track.scrollLeft;
   selectedItem=selected?.id===item.id?null:item.id;
   gardenPickerOpen=false;
   if(selectedItem){
    const start=gardenPage*gardenPageSize;
    const reachable=Array.from({length:gardenPageSize},(_,offset)=>start+offset).some(slot=>gardenSlotAllowed(slot,item));
    if(!reachable)gardenPage=Math.floor(firstFreeGardenSlot(fittingGardenZones(item))/gardenPageSize);
   }
   garden('picker-toggle');
  },'garden-picker-item');
  button.dataset.gardenFocus=item.id;
  button.setAttribute('aria-pressed',String(selected?.id===item.id));
  button.setAttribute('aria-label',treasureName(item)+(placed.has(item.id)?'、配置ずみ':''));
  button.append(treasureImage(item),el('span',treasureName(item),'garden-picker-name'));
  onDrag(button,item,track);
  if(placed.has(item.id))button.append(el('small','配置ずみ','garden-picker-placed'));
  track.append(button);
 }
 const scroll=direction=>track.scrollBy({left:direction*track.clientWidth,behavior:'auto'});
 const prev=btn('〈',()=>scroll(-1),'garden-picker-arrow');
 const next=btn('〉',()=>scroll(1),'garden-picker-arrow');
 prev.setAttribute('aria-label','前の宝ものを見る');
 next.setAttribute('aria-label','次の宝ものを見る');
 function updateArrows(){
  prev.disabled=track.scrollLeft<2;
  next.disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-2;
 }
 track.addEventListener('scroll',()=>{
  if(!track.isConnected||track.closest('.garden-dragging'))return;
  gardenPickerScroll=track.scrollLeft;
  updateArrows();
 },{passive:true});
 row.append(prev,track,next);
 panel.append(categories,row);
 panel.restorePickerScroll=()=>{
  track.scrollLeft=gardenPickerScroll;
  updateArrows();
 };
 return panel;
}
const gardenVisits=new Map();
let gardenSuppressClickUntil=0;
const gardenMotionClock=performance.now();
function applyGardenPerspective(target,item,zone){
 const allowsGround=[4,6,7].includes(zone);
 const y=parseFloat(getComputedStyle(target).getPropertyValue('--y'));
 const x=parseFloat(getComputedStyle(target).getPropertyValue('--x'));
 if(!Number.isFinite(y)||!Number.isFinite(x))return;
 const depth=Math.min(1.19,Math.max(.69,.68+(y-30)*.008));
 const footprint={
  '2-20':[6.2,10.8], // Grill
  '2-21':[12.4,19], // Tent
  '2-16':[13.5,16], // Pool
  '2-17':[10.5,18], // Slide
  '2-3':[10.5,17], // Swing
  '2-18':[5.2,23], // Garden lamp
  '2-19':[5.8,10.7], // Jizo statues
  '2-22':[7.4,12] // Campfire
 }[item.id];
 if(allowsGround&&footprint){
  target.style.setProperty('--item-width',footprint[0]*depth+'%');
  target.style.setProperty('--item-height',footprint[1]*depth+'%');
 }else{
  const visualScale=allowsGround?depth:.91+depth*.09;
  target.style.setProperty('--perspective-scale',visualScale);
 }
 if(!allowsGround||item.series===1)return;
 if(item.id==='2-9'){
  const direction=getComputedStyle(target).getPropertyValue('--path-heading').trim()||'-8deg';
  target.style.setProperty('--paving-heading',direction);
  return;
 }
 if(['2-4','2-7','2-12','2-14','2-18'].includes(item.id)){
  if(item.id==='2-4'||item.id==='2-14')target.style.setProperty('--fixture-facing',x>=50?-1:1);
  return;
 }
 const roll=(x-50)*.13;
 target.style.setProperty('--perspective-roll',roll.toFixed(2)+'deg');
}

function gardenWalkFinder(map,point){
 // Features painted into the scene, measured in percentages of the garden.
 const fixed=[
  [9,30,26,55],[5,59,10,82],[21,59,11,9],[19.5,49,7,5],
  [38,38,13,7],[27,43,4,4],[55,50,8,6],[80,49,10,7],
  [76,66,11,9],[41,71,7,5],[95,34,4,8],[92,78,8,9]
 ];
 const furnished=[...map.querySelectorAll('.garden-target-filled:not(.garden-animal,.garden-swimmer)')].map(target=>{
  const [x,y]=point(target);
  const width=100*target.offsetWidth/map.clientWidth;
  const height=100*target.offsetHeight/map.clientHeight;
  return [x,y-height*.18,Math.max(2,width*.43),Math.max(2,height*.24)];
 });
 const obstacles=[...fixed,...furnished];
 const lawn=(x,y)=>x>=11&&x<=94&&y>=31&&y<=92&&!(x<21&&y<53)&&!(x>87&&y>79);
 const free=(x,y)=>lawn(x,y)&&obstacles.every(([cx,cy,rx,ry])=>((x-cx)/rx)**2+((y-cy)/ry)**2>=1);
 const cell=2.5;
 const nodes=new Map();
 const key=(x,y)=>x+','+y;
 for(let y=32.5;y<=92;y+=cell){
  for(let x=12.5;x<=94;x+=cell){
   if(free(x,y))nodes.set(key(x,y),[x,y]);
  }
 }
 const closest=([x,y])=>{
  let best=null,least=Infinity;
  for(const p of nodes.values()){
   const score=Math.hypot((p[0]-x)*1.78,p[1]-y);
   if(score<least){least=score;best=p;}
  }
  return best;
 };
 function path(from,to){
  if(!from||!to)return null;
  const initial=key(...from),end=key(...to);
  const arrived=new Map([[initial,null]]);
  const queue=[from];
  for(let i=0;i<queue.length;i++){
   const [x,y]=queue[i],current=key(x,y);
   if(current===end){
    const route=[];
    for(let id=end;id!==null;id=arrived.get(id))route.push(nodes.get(id));
    return route.reverse();
   }
   for(const [dx,dy] of [[cell,0],[-cell,0],[0,cell],[0,-cell],[cell,cell],[-cell,cell],[cell,-cell],[-cell,-cell]]){
    const next=key(x+dx,y+dy);
    if(arrived.has(next)||!nodes.has(next)||!free(x+dx/2,y+dy/2))continue;
    if(dx&&dy&&(!nodes.has(key(x+dx,y))||!nodes.has(key(x,y+dy))))continue;
    arrived.set(next,current);
    queue.push(nodes.get(next));
   }
  }
  return null;
 }
 return {closest,path};
}

function calmGardenRoute(map,point,animal,stations){
 const walk=gardenWalkFinder(map,point);
 const id=animal.dataset.gardenItem;
 const [x,y]=point(animal);
 const first=walk.closest([x,y]);
 if(!first)return null;
 let current=first;
 const route=[[...first,0,1,1]];
 function walkTo(goal){
  const next=walk.closest(goal);
  const steps=walk.path(current,next);
  if(!steps)return false;
  route.push(...steps.slice(1).map(p=>[...p,0,1,1]));
  current=next;
  return true;
 }
 const upper=y<54;
 const walks=upper?[[64,41],[87,39],[68,52]]:[[33,79],[51,84],[65,71]];
 const bias=Number(id.split('-')[1])%walks.length;
 const stroll=walks[bias];
 walkTo(stroll);
 route.push([...current,1700,1,1]);
 const isClimber=id==='1-1'||id==='1-3';
 if(isClimber&&walkTo([91,40])){
  route.push([92.3,33.9,550,1,.96],[94,27,700,1,.90],[94,27,3600,1,.90],
   [92.3,33.9,500,1,.96],[...current,850,1,1]);
 }
 if(id!=='1-1')for(const {id:station,x:sx,y:sy} of stations){
  if(!walkTo([sx,sy+4]))continue;
  if(station===poolId){
   route.push([sx,sy-1.7,600,.85,.84],[sx+1.3,sy-2.2,4400,.85,.84]);
  }else if(station==='2-17'){
   route.push([sx+2.7,sy,450,1,1],[sx+1.4,sy-5.8,800,1,.91],
    [sx-2.4,sy-1.1,350,1,1]);
  }else{
   route.push([sx,sy-2.6,600,1,.93],[sx-.7,sy-3.6,650,1,.93],
    [sx+.7,sy-2.6,650,1,.93],[sx,sy-3.6,650,1,.93]);
  }
  route.push([...current,800,1,1]);
 }
 walkTo(walks[(bias+1)%walks.length]);
 walkTo(first);
 const speeds={ '1-1':4.0,'1-3':3.5 };
 const speed=speeds[id]??3.05;
 let elapsed=0;
 const frames=route.map(([px,py,hold,opacity,scale],i)=>{
  if(i){
   const [lastX,lastY]=route[i-1];
   elapsed+=Math.hypot((px-lastX)*1.45,py-lastY)*1000/speed+hold;
  }
  return [px,py,elapsed,opacity,scale];
 });
 if(elapsed<1000)return null;
 for(const frame of frames)frame[2]/=elapsed;
 return {frames,duration:elapsed};
}

function animateGarden(map){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return null;
 const animals=[...map.querySelectorAll('.garden-animal,.garden-swimmer')];
 if(!animals.length)return null;
 const point=node=>{
  const style=getComputedStyle(node);
  return [parseFloat(style.getPropertyValue('--x')),parseFloat(style.getPropertyValue('--y'))];
 };
 const getItem=id=>map.querySelector('[data-garden-item="'+id+'"]');
 const birdStops=['2-10','2-12'].flatMap(id=>{
  const target=getItem(id);
  if(!target)return [];
  const [x,y]=point(target);
  const height=100*target.querySelector('img').getBoundingClientRect().height/map.clientHeight;
  return [[x,y-height*(id==='2-10'?.21:.54)]];
 });
 const playStations=['2-16','2-17','2-3'].flatMap(id=>{
  const target=getItem(id);
  if(!target)return [];
  const [x,y]=point(target);
  return [{id,x,y}];
 });
 const animationByAnimal=new Map();
 const startAnimation=(animal,route,ms,time,leftFacing=false)=>{
  const picture=animal.firstElementChild;
  const frames=[];
  const poses=[];
  const [x,y]=point(animal);
  let facing=leftFacing?-1:1;
  for(const [index,[px,py,phase,opacity=1,scale=1]] of route.entries()){
   const next=route[index+1];
   const direction=Math.sign((next?.[0]??px)-px);
   const offset=phase;
   const pose={offset,transform:'scaleX('+facing+')'};
   if(direction&&phase<1){
    facing=direction*(leftFacing?-1:1);
    pose.offset=Math.max(0,phase-.001);
    if(phase>0)poses.push(pose);
   }
   poses.push({offset,transform:'scaleX('+facing+')'});
   frames.push({
    offset,
    transform:'translate(-50%, -100%) translate('+((px-x)*map.clientWidth/100)+'px,'+((py-y)*map.clientHeight/100)+'px) scale('+scale+')',
    opacity,
    easing:route.length>18?'linear':'ease-in-out'
   });
  }
  const settings={duration:ms,iterations:Infinity};
  const movement=animal.animate(frames,settings);
  const look=picture.animate(poses,settings);
  movement.currentTime=look.currentTime=time;
  animationByAnimal.set(animal,[movement,look]);
 };
 function draw(){
  const now=performance.now();
  for(const animal of animals){
   animationByAnimal.get(animal)?.forEach(animation=>animation.cancel());
   const id=animal.dataset.gardenItem;
   const [x,y]=point(animal);
   const serial=Number(id.split('-')[1]);
   if(animal.classList.contains('garden-swimmer')){
    const variant=serial%3;
    const low=48.6+variant*.55;
    const high=51.2-variant*.22;
    startAnimation(animal,[[77,low,0],[80.5,low-.3,.22],[84,low,.39,.55,.8],
     [83,high,.57,.55,.8],[79.5,high,.77],[77,high-.5,.93],[77,low,1]],
     9200+variant*1400,now-gardenMotionClock+variant*2500);
    continue;
   }
   if(id==='1-2'&&birdStops.length){
    const visitKey=gardenPage+':'+birdStops.map(stop=>stop.map(n=>n.toFixed(1)).join(',')).join(';');
    if(!gardenVisits.has(visitKey))gardenVisits.set(visitKey,now);
    const pauses=birdStops.flatMap(([sx,sy],i)=>{
     const t=.09+i*.39;
     return [[(x+sx)/2,Math.min(y,sy)-4,t],[sx,sy,t+.12],[sx,sy,t+.25]];
    });
    startAnimation(animal,[[x,y,0],...pauses,[x,y-6,.88],[x,y,1]],16500,now-gardenVisits.get(visitKey));
    continue;
   }
   if(id==='1-2'){
    startAnimation(animal,[[x,y,0],[x+3,y-1,.35],[x+1,y-2,.72],[x,y,1]],19000,now-gardenMotionClock);
    continue;
   }
   const route=calmGardenRoute(map,point,animal,playStations);
   if(route)startAnimation(animal,route.frames,route.duration,now-gardenMotionClock+serial*1750);

  }
 }
 if(!map.clientWidth)return null;
 draw();
 let size=[map.clientWidth,map.clientHeight];
 const resize=new ResizeObserver(()=>{
  const next=[map.clientWidth,map.clientHeight];
  if(!next.every(Boolean)||next.every((value,i)=>value===size[i]))return;
  size=next;
  draw();
 });
 resize.observe(map);
 return ()=>{
  resize.disconnect();
  for(const pair of animationByAnimal.values())pair.forEach(animation=>animation.cancel());
 };
}

let gardenView=null;
function garden(focusId=''){
 migrateGarden();
 const selection=treasureById.get(selectedItem);
 const usedPages=1+Math.floor(Math.max(0,...Object.keys(state.garden).map(Number))/gardenPageSize);
 const neededPage=selection?1+Math.floor(firstFreeGardenSlot(fittingGardenZones(selection))/gardenPageSize):1;
 const pageCount=Math.max(usedPages,neededPage);
 gardenPage=Math.min(gardenPage,pageCount-1);
 const pageStart=gardenPage*gardenPageSize;
 const sceneKey=gardenPage+':'+Array.from({length:gardenPageSize},(_,offset)=>state.garden[pageStart+offset]??'').join(',');
 if(gardenView?.map.isConnected&&gardenView.sceneKey===sceneKey){
  gardenView.refresh(selection,pageCount,focusId);
  return;
 }
 let selected=selection;
 const map=room('garden','自分の庭',houseEntry,garden);
 for(const kind of ['vegetable-bed','wooden-planter']){
  const surface=el('img',undefined,'garden-surface garden-'+kind);
  surface.src='assets/home/garden-'+kind+'.webp';
  surface.alt='';
  surface.draggable=false;
  map.append(surface);
 }
 const targets=new Map();
 const slotByTarget=new Map();
 let dragged=null;
 map.addEventListener('click',event=>{
  if(performance.now()>=gardenSuppressClickUntil)return;
  event.preventDefault();
  event.stopPropagation();
 },true);
 function updateTargets(item){
  map.classList.toggle('garden-dragging',Boolean(dragged));
  map.classList.toggle('garden-placing',Boolean(item));
  const zones=item?fittingGardenZones(item):[];
  for(const [slot,target] of targets){
   const ready=Boolean(item&&gardenSlotAllowed(slot,item,zones));
   target.disabled=item?!ready&&!target.classList.contains('garden-target-filled'):!state.garden[slot];
   target.classList.toggle('garden-target-ready',ready);
   target.classList.remove('garden-drop-hover');
  }
 }
 function addDragSource(button,item,track=null){
  button.draggable=false;
  let gesture=null;
  const moveGhost=event=>{
   gesture.ghost.style.translate=`${event.clientX}px ${event.clientY}px`;
  };
  function dropTarget(event){
   return document.elementFromPoint(event.clientX,event.clientY)?.closest('.garden-target-ready')??null;
  }
  button.addEventListener('pointerdown',event=>{
   if(!event.isPrimary||event.button!==0)return;
   gardenSuppressClickUntil=0;
   gesture={id:event.pointerId,x:event.clientX,y:event.clientY,scroll:track?.scrollLeft,ghost:null,target:null};
   button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointermove',event=>{
   if(gesture?.id!==event.pointerId)return;
   if(!gesture.ghost){
    if(Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)<7)return;
    if(track)gardenPickerScroll=gesture.scroll;
    dragged=item;
    gesture.ghost=treasureImage(item);
    gesture.ghost.classList.add('garden-drag-ghost');
    gesture.ghost.setAttribute('aria-hidden','true');
    document.body.append(gesture.ghost);
    updateTargets(item);
   }
   moveGhost(event);
   const target=dropTarget(event);
   gesture.target?.classList.remove('garden-drop-hover');
   gesture.target=target;
   target?.classList.add('garden-drop-hover');
  });
  function release(event,drop){
   if(gesture?.id!==event.pointerId)return;
   const ghost=gesture.ghost;
   const savedScroll=gesture.scroll;
   const target=ghost&&drop?dropTarget(event):null;
   gesture=null;
   if(!ghost)return;
   ghost.remove();
   dragged=null;
   gardenSuppressClickUntil=performance.now()+300;
   updateTargets(selected);
   if(target&&slotByTarget.has(target)){
    if(track)gardenPickerScroll=savedScroll;
    finishPlacement(slotByTarget.get(target),item,Boolean(track));
   }
  }
  button.addEventListener('pointerup',event=>release(event,true));
  button.addEventListener('pointercancel',event=>release(event,false));
  button.addEventListener('lostpointercapture',event=>release(event,false));
 }
 function finishPlacement(slot,item,reopen=true){
  if(!place(slot,item.id))return;
  gardenPickerOpen=reopen;
  selectedItem=null;
  playCue('garden');
  garden('picker-toggle');
 }
 const seasonSlot=onGardenPage(gardenPage,id=>gardenSeasons.has(id));
 if(seasonSlot!==null){
  const season=gardenSeasons.get(state.garden[seasonSlot]);
  map.querySelector('.worldbackground').src='assets/home/garden-'+season+'.webp';
  map.dataset.season=season;
 }
 for(const [zone,[label,className,count]] of gardenZones.entries()){
  if(zone===12&&!gardenSlotAvailable(gardenSlot(gardenPage,zone,0)))continue;
  const group=el('div',undefined,'garden-zone garden-zone-'+className);
  group.setAttribute('role','group');
  group.setAttribute('aria-label',label);
  for(let index=0;index<count;index++){
   const slot=gardenSlot(gardenPage,zone,index);
   if(!gardenSlotAvailable(slot)){
    const placeholder=el('span');
    placeholder.hidden=true;
    group.append(placeholder);
    continue;
   }
   const item=treasureById.get(state.garden[slot]);
   const target=btn(item?'':'+',()=>{
    if(dragged)return;
    if(selected){finishPlacement(slot,selected);return;}
    if(!item)return;
    delete state.garden[slot];
    if(item.id===poolId)delete state.garden[gardenSlot(gardenPage,12,0)];
    save();
    playCue('garden');
    garden('picker-toggle');
   },'garden-target');
   targets.set(slot,target);
   slotByTarget.set(target,slot);
   target.classList.toggle('garden-target-filled',Boolean(item));
   target.setAttribute('aria-label',item?`${label}、${treasureName(item)}`:`${label}、置き場所 ${index+1}`);
   if(item){
    target.classList.add(...gardenItemClass(item,zone).split(' '));
    target.dataset.gardenItem=item.id;
    target.append(treasureImage(item));
    target.dataset.gardenZone=zone;
    if(item.id==='2-20'||item.id==='2-22'){
     const flames=el('span',undefined,'garden-flames');
     flames.setAttribute('aria-hidden','true');
     target.append(flames);
    }
    addDragSource(target,item);
   }
   group.append(target);
  }
  map.append(group);
 }
 const pool=map.querySelector('[data-garden-item="'+poolId+'"]');
 const water=map.querySelector('.garden-zone-pool .garden-target');
 if(pool&&water){
  const style=getComputedStyle(pool);
  water.style.setProperty('--x',style.getPropertyValue('--x'));
  water.style.setProperty('--y','calc('+style.getPropertyValue('--y')+' - 3%)');
 }
 for(const target of map.querySelectorAll('[data-garden-zone]')){
  applyGardenPerspective(target,treasureById.get(target.dataset.gardenItem),Number(target.dataset.gardenZone));
 }
 const controls=el('div',undefined,'garden-controls');
 map.append(controls);
 function refresh(nextSelection,pageCount,focusId){
  selected=nextSelection;
  updateTargets(selected);
  const savedPickerScroll=gardenPickerScroll;
  const actions=el('div',undefined,'garden-actions');
  const toggle=btn(gardenPickerOpen?'とじる':selected?'えらび直す':'アイテムを置く',()=>{
   gardenPickerOpen=!gardenPickerOpen;
   garden('picker-toggle');
  },'garden-picker-toggle');
  toggle.dataset.gardenFocus='picker-toggle';
  toggle.setAttribute('aria-expanded',String(gardenPickerOpen));
  if(gardenPickerOpen)toggle.setAttribute('aria-controls','garden-item-picker');
  actions.append(toggle);
  if(gardenPickerOpen&&state.owned.length){
   actions.append(el('p','宝ものを タップするか、置き場所まで ドラッグしてね。','garden-instruction'));
  }
  if(selected&&!gardenPickerOpen){
   const instruction=el('p',treasureName(selected)+'を置く場所の「＋」をタップ。','garden-instruction');
   instruction.setAttribute('role','status');
   const cancel=btn('×',()=>{
    selectedItem=null;
    garden('picker-toggle');
   });
   cancel.setAttribute('aria-label','配置をやめる');
   actions.append(instruction,cancel);
  }
  if(pageCount>1){
   const pages=el('div',undefined,'garden-pager');
   const prev=btn('〈',()=>{gardenPage--;garden('page-prev')});
   const next=btn('〉',()=>{gardenPage++;garden('page-next')});
   prev.disabled=gardenPage===0;
   next.disabled=gardenPage>=pageCount-1;
   prev.dataset.gardenFocus='page-prev';
   next.dataset.gardenFocus='page-next';
   prev.setAttribute('aria-label','前の庭');
   next.setAttribute('aria-label','次の庭');
   pages.append(prev,el('span',`庭 ${gardenPage+1} / ${pageCount}`),next);
   actions.append(pages);
  }
  controls.replaceChildren(actions);
  controls.classList.toggle('garden-controls-open',gardenPickerOpen);
  controls.classList.toggle('garden-controls-active',Boolean(selected));
  if(gardenPickerOpen){
   const owned=orderedTreasures.filter(item=>state.owned.includes(item.id));
   gardenPickerScroll=savedPickerScroll;
   controls.append(gardenPicker(owned,selected,addDragSource));
  }
  controls.querySelector('.garden-picker')?.restorePickerScroll();
  if(typeof focusId==='string'&&focusId){
   controls.querySelector('[data-garden-focus="'+focusId+'"]')?.focus({preventScroll:true});
  }
 }
 gardenView={map,sceneKey,refresh};
 refresh(selection,pageCount,focusId);
 disposeGardenMotion=animateGarden(map);
}
let medalPage=0;
function globeName(id){return areas.secret[1].find(w=>w[0]===id)?.[1]||''}
function globeImage(id){const im=el('img',undefined,'globe-image');im.src='assets/globes/'+id+'.png';im.alt=globeName(id)+'のスノードーム';return im}
function globeShelf(){medalPage=3;medals()}
function globeAward(id,nextArea=null,onReturn=null){if(!hasGlobe(id))return globeDetail(id);const r=ensureGlobeState(),rid='globe-'+id,isNew=r.pendingAwards.includes(rid);clear();const h=el('section',undefined,'hero globe-award celebrate');h.append(el('h1','ワールドクリア！'),el('p',globeName(id)+'の世界を ぜんぶ クリアしたね！'),globeImage(id),el('h2','スノードーム ゲット！'),el('p','メダルのへやに かざられたよ！'));const done=fn=>()=>{r.pendingAwards=r.pendingAwards.filter(x=>x!==rid);save();fn()};if(pendingMasterTitle())h.append(btn('つぎへ',done(masterTitleNext),'primary'));else if(nextArea&&pendingAreaGlobe(nextArea))h.append(btn('エリアの宝物を うけとる',done(()=>areaGlobeAward(nextArea)),'primary'));else h.append(btn('たからものを みる',done(globeShelf),'primary'),btn(onReturn?globeName(id)+'にもどる':'世界をえらぶ',done(onReturn||worlds),'globe-world-button'));app.append(h);if(isNew)playCue('globe')}
function globeDetail(id){if(pendingGlobe(id))return globeAward(id);rewardDetail(rewardEntry('secret',id),3)}
function appendGlobeSlots(map){areas.secret[1].forEach(([id],i)=>appendRewardSlot(map,rewardEntry('secret',id),i))}
function areaGlobeImage(id){const im=el('img',undefined,'globe-image');im.src='assets/globes/area-'+id+'.png?v=1.1-step02-rev01';im.alt=areas[id][0]+'エリアのスノードーム';return im}
function areaGlobeShelf(){medalPage=4;medals()}
function areaGlobeAward(id){
 if(!pendingAreaGlobe(id))return areaGlobeDetail(id);
 clear();
 const r=ensureGlobeState(),rid='globe-area-'+id,h=el('section',undefined,'hero globe-award celebrate');
 h.append(el('h1','エリアクリア！'),el('p',areas[id][0]+'エリアを ぜんぶ クリアしたね！'),areaGlobeImage(id),el('h2','エリアの宝物 ゲット！'),el('p','メダルのへやに かざられたよ！'));
 const done=fn=>()=>{r.pendingAwards=r.pendingAwards.filter(x=>x!==rid);save();fn()};
 if(id==='story'&&worldStoryIntroPending())h.append(btn('世界の物語へ すすむ',done(()=>areaEntry('story')),'primary'));
 else if(pendingMasterTitle())h.append(btn('つぎへ',done(masterTitleNext),'primary'));
 else h.append(btn('たからものを みる',done(areaGlobeShelf),'primary'),btn('世界をえらぶ',done(worlds),'globe-world-button'));
 app.append(h);
 playCue('globe');
}
// STEP 03-06: award sequence; prior rewards keep their original screens.
function masterTitleNext(){
 if(!pendingMasterTitle())return worlds();
 const r=masterTitleRecord(),medal=r.pendingMedal;
 if(medal)return medalAward(medal);
 const pending=masterTitlePriorRewards();
 const world=Object.keys(secretStageIds).find(id=>pending.includes('globe-'+id));
 if(world)return globeAward(world);
 const area=areaOrder.find(id=>pending.includes('globe-area-'+id));
 if(area)return areaGlobeAward(area);
 return masterTitleCelebration();
}
function masterTitleReady(){return pendingMasterTitle()&&!masterTitleRecord().pendingMedal&&!masterTitlePriorRewards().length}
function masterTitleScreen(kind){
 clear();document.body.classList.add('master-title-view');const h=el('section',undefined,'mt-stage mt-'+kind);h.setAttribute('aria-label','漢字マスターの授与');const inner=el('div',undefined,'mt-inner');h.append(inner);app.append(h);return inner;
}
function masterTitleActions(inner,label,fn){
 const row=el('div',undefined,'mt-actions');row.append(btn(label,fn,'mt-primary'),btn('あとで',home,'mt-later'));inner.append(row);
}
function masterTitleCelebration(){
 if(!masterTitleReady())return masterTitleNext();
 const h=masterTitleScreen('celebration');h.append(el('h1','すべての冒険 クリア！'),el('p','5つのエリアを ぜんぶ クリアしたね！','mt-sub'));
 const grid=el('div',undefined,'mt-areas');
 for(const id of ['nature','life','season','story','secret']){const a=el('div',undefined,'mt-area');const img=areaGlobeImage(id);img.className='mt-globe';a.append(img,el('strong',areas[id][0]),el('small','クリア！'));grid.append(a)}
 h.append(grid,el('p',masterTitlePlanLabel,'mt-achievement'));
 masterTitleActions(h,'つぎへ',masterTitleEmblem);
}
function masterTitleEmblem(){
 if(!masterTitleReady())return masterTitleNext();
 const h=masterTitleScreen('emblem');h.append(el('p','最高のしょうごう','mt-sub'),el('h1','漢字マスター！'));
 const art=el('div',undefined,'mt-emblem-art');const im=el('img');im.src='assets/master-title/emblem.png';im.alt='漢字マスターのエンブレム';art.append(im);h.append(art,el('p','おめでとう！','mt-achievement'));masterTitleActions(h,'賞状を見る',masterTitleCertificateAward);playCue('masterTitle');
}
function masterTitleDate(iso){const d=new Date(iso);return d.getFullYear()+'年 '+(d.getMonth()+1)+'月 '+d.getDate()+'日'}
function masterTitleCertificate(record){
 const paper=el('article',undefined,'mt-certificate');paper.setAttribute('aria-label','漢字マスターの賞状');
 const bg=el('img',undefined,'mt-certificate-bg');bg.src='assets/master-title/certificate.png';bg.alt='';paper.append(bg);
 const copy=el('div',undefined,'mt-certificate-copy');copy.append(el('div','賞 状','mt-cert-label'),el('div','漢字マスター','mt-cert-title'));
 const body=el('div',undefined,'mt-cert-body');
 for(const line of ['あなたは すべての世界を めぐり','たくさんの漢字と 出会い','すべての冒険を やりとげました。','その がんばりを たたえ','ここに 最高のしょうごう','「漢字マスター」を おくります。'])body.append(el('div',line));
 copy.append(body,el('div',masterTitlePlanLabel+' クリア','mt-cert-total'),el('div',masterTitleDate(record.earnedAt),'mt-cert-date'));paper.append(copy);paper.append(el('div','証','mt-cert-seal'));return paper;
}
// STEP 03-07: the house displays a title only after it has been received.
function receivedMasterTitle(){const r=masterTitleRecord();return r&&r.receivedAt!==null?r:null}
function appendMasterTitleDisplay(map){
 const record=receivedMasterTitle();if(!record)return null;
 const display=el('div',undefined,'mt-house-display');
 const frame=el('div',undefined,'mt-house-frame');frame.setAttribute('aria-hidden','true');
 const mat=el('div',undefined,'mt-house-mat');
 const paper=masterTitleCertificate(record);
 const art=el('img',undefined,'mt-house-frame-art');art.src='assets/master-title/frame.png';art.alt='';art.draggable=false;
 frame.append(mat,paper,art);
 const trigger=el('button',undefined,'mt-house-frame-hit');trigger.type='button';trigger.setAttribute('aria-label','漢字マスターの賞状を見る');trigger.setAttribute('aria-haspopup','dialog');trigger.onclick=()=>openMasterTitleViewer(trigger);
 display.append(frame,trigger);map.append(display);return display;
}
function openMasterTitleViewer(trigger){
 const record=receivedMasterTitle();if(!record||app.querySelector('.mt-house-viewer'))return false;
 const dialog=el('dialog',undefined,'mt-house-viewer');dialog.setAttribute('aria-label','漢字マスターの賞状');
 const paper=masterTitleCertificate(record);
 const close=el('button','× とじる','mt-house-viewer-close');close.type='button';close.autofocus=true;
 // A native modal traps focus, blocks taps on the house and supports Escape.
 close.onclick=()=>dialog.close();
 dialog.addEventListener('click',e=>{if(e.target===dialog&&e.clientX!==undefined){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
 dialog.addEventListener('close',()=>{dialog.remove();if(trigger?.isConnected)trigger.focus({preventScroll:true})},{once:true});
 dialog.append(paper,close);app.append(dialog);
 if(typeof dialog.showModal!=='function'){dialog.remove();return false}
 try{dialog.showModal()}catch(e){dialog.remove();return false}
 return true;
}
function masterTitleCertificateAward(){
 if(!masterTitleReady())return masterTitleNext();
 const h=masterTitleScreen('certificate');h.append(masterTitleCertificate(masterTitleRecord()));
 masterTitleActions(h,'賞状を うけとる',()=>{if(receiveMasterTitle())houseEntry();else masterTitleNext()});
}
// STEP 10: shared reward catalog, status, artwork and detail screen for all 34 slots.
function rewardEntry(kind,id){
 const isArea=kind==='area',entry=isArea?null:displayWorlds.find(w=>w[0]===id);
 const name=isArea?areas[id][0]:entry[1];
 const progress=isArea?rewardProgress(areaStageIds[id]):worldRewardProgress(id);
 const earned=isArea?hasAreaGlobe(id):kind==='secret'?hasGlobe(id):worldComplete(id);
 return {kind,id,name,progress,earned,status:earned?'earned':progress.ready?'unearned':'preparing',
  number:isArea?'AREA '+String(areaOrder.indexOf(id)+1).padStart(2,'0'):'WORLD '+displayWorldNumber(id),
  title:isArea?name+'エリア':name,need:entry?.[4]};
}
function rewardStatus(entry){return entry.earned?'獲得ずみ':entry.status==='preparing'?'じゅんび中':'まだ 手に入れていない'}
function rewardPlaceholder(){const p=el('div',undefined,'medalplaceholder');p.setAttribute('aria-hidden','true');return p}
function rewardArtwork(entry){
 const art=el('div',undefined,'medalart reward-art');
 const e=entry,im=e.kind==='area'?areaGlobeImage(e.id):e.kind==='secret'?globeImage(e.id):e.progress.implemented>0?badgeImage(e.id,!e.earned):null;
 if(im){if(!e.earned)im.classList.add(e.kind==='normal'?'lockedbadge':'globe-locked');im.alt='';im.addEventListener('error',()=>im.replaceWith(rewardPlaceholder()),{once:true});art.append(im)}else art.append(rewardPlaceholder());
 if(!e.earned){const lock=operationImage('locked');lock.className='medal-lock';art.append(lock)}
 if(e.status==='preparing')art.append(el('span','じゅんび中','medal-preparing'));
 return art;
}
function appendRewardSlot(map,e,i){
 const globe=e.kind!=='normal',page=medalPage;
 const c=btn('',()=>e.kind==='area'?areaGlobeDetail(e.id):e.kind==='secret'?globeDetail(e.id):rewardDetail(e,page),'medaldisplay reward-slot '+(globe?'globe-slot ':'')+(e.earned?'earned':'unearned')+(e.status==='preparing'?' preparing':''));
 c.dataset.rewardId=e.id;c.dataset.rewardKind=e.kind;c.dataset.status=e.status;
 c.style.left=(globe?[24,50,76,37,63][i]:[17.4,39.1,60.9,82.6][i%4])+'%';
 c.style.top=(i<(globe?3:4)?12:49.5)+'%';
 const label=el('div',undefined,'medalribbon');label.append(el('span',e.number),el('strong',e.name));
 c.append(rewardArtwork(e),label);c.setAttribute('aria-label',e.number+' '+e.name+' '+rewardStatus(e)+(e.earned?'・拡大する':'・条件を見る'));map.append(c);
}
function rewardDetail(e,returnPage){
 const back=()=>{medalPage=returnPage;medals();app.querySelector('[data-reward-id="'+e.id+'"]')?.focus({preventScroll:true})};
 const map=room('medals','メダルのへや',back,()=>rewardDetail(e,returnPage));map.classList.add('reward-detail-room');map.querySelector('.maphud').remove();
 const close=btn('↩',back,'medalback');close.setAttribute('aria-label','展示にもどる');map.append(close,el('strong',(returnPage+1)+' / '+(5+worldStoryMedalPages().length)+' ページ','medalcount'));
 const section=el('section',undefined,'reward-detail-panel '+(e.earned?'earned':'unearned'));
 const art=rewardArtwork(e),info=el('div',undefined,'reward-detail-info');art.querySelector('.medal-preparing')?.remove();
 info.append(el('p',e.number,'reward-detail-number'),el('h1',e.title),el('p',e.earned?(e.kind==='normal'?(areas.story[1].some(w=>w[0]===e.id)?'手に入れた ピンズ':'手に入れた メダル'):'手に入れた たからもの'):rewardStatus(e),'reward-detail-status'));
 if(!e.earned){
  info.append(el('p','全'+e.progress.planned+'ステージを クリアしよう！','reward-detail-condition'));if(e.kind!=='area'&&!customSecretWorlds.has(e.id)){const study=worldStudyProgress(e.id);info.append(el('p','すべての問題にも 正解しよう！'+(study.ready?' '+study.answered+' / '+study.total+'問':''),'reward-detail-condition'));}
  const p=el('progress');p.max=e.progress.planned;p.value=e.progress.completed;p.setAttribute('aria-label','クリアしたステージ');info.append(p,el('p',e.progress.completed+' / '+e.progress.planned+' クリア','reward-detail-progress'));
  if(e.need!==undefined&&!conditionMet(e.need))info.append(el('p','集めた星：'+total()+' / '+e.need+'こ','reward-detail-condition'));
  if(e.kind==='normal'&&areas.story[1].some(([id])=>id===e.id)&&!storyUnlocked())info.append(el('p','物語エリアを 開こう！','reward-detail-condition'));
 }
 const b=btn('展示にもどる',back,'reward-detail-close');info.append(b);
 section.append(art,info);map.append(section);
}
function areaGlobeDetail(id){if(pendingAreaGlobe(id))return areaGlobeAward(id);rewardDetail(rewardEntry('area',id),4)}
function appendAreaGlobeSlots(map){areaOrder.forEach((id,i)=>appendRewardSlot(map,rewardEntry('area',id),i))}
function medals(){
 const map=room('medals','メダルのへや',houseEntry,medals);map.querySelector('.maphud').remove();
 const entries=displayWorlds.filter(([id])=>!secretStageIds[id]),extraPages=worldStoryMedalPages(),max=5+extraPages.length;
 medalPage=Math.max(0,Math.min(medalPage,max-1));const change=n=>{medalPage=n;medals()};
 const title=el('h1',medalPage>=5?worldStoryMedalTitle(extraPages[medalPage-5]):medalPage===4?'エリアの宝物':medalPage===3?'ひみつの宝物':'メダルのへや',medalPage>=3?'medalheading globe-heading':'medalheading');
 map.append(title,el('strong',(medalPage+1)+' / '+max+' ページ','medalcount'));
 const back=btn('↩',houseEntry,'medalback');back.setAttribute('aria-label','自分の家へ戻る');map.append(back);
 if(medalPage>=5)worldStoryShelves(map,extraPages[medalPage-5]);else if(medalPage===4)appendAreaGlobeSlots(map);else if(medalPage===3)appendGlobeSlots(map);else entries.slice(medalPage*8,medalPage*8+8).forEach(([id],i)=>appendRewardSlot(map,rewardEntry('normal',id),i));
 for(const [delta,cls,txt] of [[-1,'prev','◀'],[1,'next','▶']]){const b=btn(txt,()=>change(medalPage+delta),'medalarrow '+cls);b.disabled=medalPage+delta<0||medalPage+delta>=max;b.setAttribute('aria-label',delta<0?'前のページ':'次のページ');map.append(b)}
 const dots=el('nav',undefined,'medaldots');dots.setAttribute('aria-label','展示ページ');
 for(let i=0;i<max;i++){const b=btn('',()=>change(i),'medaldot');b.setAttribute('aria-label',(i+1)+'ページ');if(i===medalPage)b.setAttribute('aria-current','page');dots.append(b)}map.append(dots);
}
const all=stages.flatMap(s=>s.targets.map(t=>({s,t,k:s.id+':'+t.wordId})));
function records(){page('学習の記録','先生といっしょに、学習をふりかえろう。');app.append(btn('ふく習の記録',notebookHistory));const attempts=Object.values(state.records).reduce((n,r)=>n+r.attempts,0),correct=Object.values(state.records).reduce((n,r)=>n+r.correct,0);app.append(el('p',`回答 ${attempts} 回　正答 ${correct} 回　正答率 ${attempts?Math.round(correct/attempts*100):0}%`),wallet());const table=el('table',undefined,'recordtable'),head=el('tr');for(const x of ['漢字・ことば','読み','学年','正答','誤答','状態','最終学習'])head.append(el('th',x));table.append(head);for(const {t,k} of all){const r=state.records[k],tr=el('tr');for(const x of [t.word,t.reading,t.grade+'年',r?.correct||0,r?.wrong||0,r?.needsReview?'要復習':r?'学習済み':state.earned.includes(k)?'旧版で正解':'未学習',r?.last?new Date(r.last).toLocaleString('ja-JP'):'—'])tr.append(el('td',String(x)));table.append(tr)}const wrap=el('div',undefined,'tablewrap');wrap.append(table);app.append(wrap,btn('復習する',review),btn('記録を保存（JSON）',()=>{const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({records:state.records,earned:state.earned,cleared:state.cleared},null,2)],{type:'application/json'}));a.download='kanji-records.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}))}
let reviewQueue=[], reviewLast=[], reviewOrigin=0;
const reviewNotes=[
 {title:'まちがえた漢字',desc:'もう一度 チャレンジ',ruby:'まちがえた|漢字:かんじ',color:'#873b47'},
 {title:'漢字の読み方',desc:'カードで おぼえよう',ruby:'漢字:かんじ|の|読:よ|み|方:かた',color:'#28527c'},
 {title:'じゅく語作り',desc:'漢字を つなげよう',ruby:'じゅく|語:ご|作:つく|り',color:'#35694d'},
 {title:'漢字作り',desc:'漢字を 組み立てよう',ruby:'漢字:かんじ|作:つく|り',color:'#664280'}
];
function reviewRuby(node,parts){for(const part of parts.split('|')){const [text,reading]=part.split(':');if(reading&&cfg().rubyMode==='always'){const r=el('ruby',text);r.append(el('rt',reading));node.append(r)}else node.append(document.createTextNode(text))}return node}
const reviewAsset=(name)=>'assets/review/'+name+'?v='+((name==='review-shelf.webp'||name.startsWith('shelf-note'))?'step09-rev04':name==='review-room.webp'?'step07-rev02':name==='open-note-common.webp'?'step07-rev03':'step04-01');
function reviewNav(){const nav=el('nav',undefined,'mapnav reviewnav');nav.setAttribute('aria-label','共通メニュー');for(const [label,icon,fn] of [['ぼうけん','adventure',worlds],['自分の家','home',houseEntry],['ふく習','review',review],['学習記ろく','records',records]])nav.append(iconButton(label,icon,fn,'mapnavbutton'));nav.children[2].setAttribute('aria-current','page');return nav}
function reviewShell(title,back,refresh,detail=false){clear();document.body.classList.add('reviewroom');const room=el('section',undefined,'reviewscene'+(detail?' reviewdetail':''));room.style.backgroundImage='url("'+reviewAsset('review-room.webp')+'")';const hud=el('div',undefined,'reviewhud');const heading=el('h1');reviewRuby(heading,title);hud.append(iconButton('もどる','back',back,'mapsettings'),heading,iconButton('せってい','settings',()=>settings(refresh,false,true),'mapsettings'));room.append(hud);app.append(room,reviewNav());return room}
const nbGrade12=new Set(["一", "右", "雨", "円", "王", "音", "下", "火", "花", "貝", "学", "気", "九", "休", "玉", "金", "空", "月", "犬", "見", "五", "口", "校", "左", "三", "山", "子", "四", "糸", "字", "耳", "七", "車", "手", "十", "出", "女", "小", "上", "森", "人", "水", "正", "生", "青", "夕", "石", "赤", "千", "川", "先", "早", "草", "足", "村", "大", "男", "竹", "中", "虫", "町", "天", "田", "土", "二", "日", "入", "年", "白", "八", "百", "文", "木", "本", "名", "目", "立", "力", "林", "六", "引", "羽", "雲", "園", "遠", "何", "科", "夏", "家", "歌", "画", "回", "会", "海", "絵", "外", "角", "楽", "活", "間", "丸", "岩", "顔", "汽", "記", "帰", "弓", "牛", "魚", "京", "強", "教", "近", "兄", "形", "計", "元", "言", "原", "戸", "古", "午", "後", "語", "工", "公", "広", "交", "光", "考", "行", "高", "黄", "合", "谷", "国", "黒", "今", "才", "細", "作", "算", "止", "市", "矢", "姉", "思", "紙", "寺", "自", "時", "室", "社", "弱", "首", "秋", "週", "春", "書", "少", "場", "色", "食", "心", "新", "親", "図", "数", "西", "声", "星", "晴", "切", "雪", "船", "線", "前", "組", "走", "多", "太", "体", "台", "地", "池", "知", "茶", "昼", "長", "鳥", "朝", "直", "通", "弟", "店", "点", "電", "刀", "冬", "当", "東", "答", "頭", "同", "道", "読", "内", "南", "肉", "馬", "売", "買", "麦", "半", "番", "父", "風", "分", "聞", "米", "歩", "母", "方", "北", "毎", "妹", "万", "明", "鳴", "毛", "門", "夜", "野", "友", "用", "曜", "来", "里", "理", "話"]);
const nbWordForms={"にほん":"日本","おかね":"お金","こどもたち":"子どもたち","こども":"子ども","がっこう":"学校","せんせい":"先生","きょうしつ":"教室","としょかん":"図書かん","とけい":"時計","じかん":"時間","じこく":"時こく","まいにち":"毎日","まいあさ":"毎朝","あさごはん":"朝ごはん","うしろ":"後ろ","ふたつ":"二つ","みっつ":"三つ","よっつ":"四つ","いつつ":"五つ","でんき":"電気","でんしゃ":"電車","くるま":"車","きしゃ":"汽車","てんき":"天気","くうき":"空気","ひかり":"光","あめ":"雨","ゆき":"雪","ほし":"星","つち":"土","いけ":"池","からだ":"体","あたま":"頭","こころ":"心","なまえ":"名前","もじ":"文字","えほん":"絵本","てがみ":"手紙","みせ":"店","むら":"村","おとこ":"男","おんな":"女","おとうさん":"お父さん","おかあさん":"お母さん","ともだち":"友だち","たべる":"食べる","たべたり":"食べたり","よむ":"読む","はなす":"話す","はしる":"走る","あるく":"歩く","かんがえる":"考える","おしえる":"教える","みえる":"見える","うれる":"売れる","やすむ":"休む","とおる":"通る","おおきな":"大きな","おおきい":"大きい","ちいさな":"小さな","ちいさい":"小さい","ながい":"長い","おおい":"多い","すくない":"少ない","あたらしい":"新しい","ふるい":"古い","あさ":"朝","ひる":"昼","よる":"夜","ひだり":"左","みぎ":"右","みず":"水","そら":"空","やま":"山","うみ":"海","もり":"森","くさ":"草","さかな":"魚","いぬ":"犬","いろ":"色","かたち":"形","おと":"音","ひと":"人","ほん":"本","あたらしく":"新しく","あかるく":"明るく","おおきく":"大きく","ちいさく":"小さく","ながく":"長く","かんがえて":"考えて","たべて":"食べて","たべた":"食べた","たべない":"食べない","よんで":"読んで","よんだり":"読んだり","きいて":"聞いて","きいたり":"聞いたり","はなしたり":"話したり","はなして":"話して","かいて":"書いて","かいたり":"書いたり","おしえて":"教えて","はしって":"走って","あるいて":"歩いて","みて":"見て","みたり":"見たり","みえない":"見えない","あわせる":"合わせる","あわせて":"合わせて","わける":"分ける","わけて":"分けて","あめが":"雨が","みずが":"水が","みずを":"水を","みずで":"水で","ひかりが":"光が","ひとが":"人が","ひとに":"人に","ひとの":"人の","ひとを":"人を","ほんを":"本を","ほんが":"本が","そらに":"空に","そらを":"空を","やまの":"山の","やまに":"山に","くさが":"草が","くさを":"草を","うみの":"海の","うみに":"海に","いえの":"家の","いえに":"家に","あめの":"雨の","あさに":"朝に","よるに":"夜に","あした":"明日","きょう":"今日","まえに":"前に","まえの":"前の","うえに":"上に","うえの":"上の","なかに":"中に","なかの":"中の","そとに":"外に","そとの":"外の","とき":"時","ときに":"時に","ときの":"時の","ふゆ":"冬","なつ":"夏","いろが":"色が","いろの":"色の","おとが":"音が","おとを":"音を","えを":"絵を","こえを":"声を","くるまに":"車に","くるまの":"車の","みちを":"道を","みちの":"道の","ちから":"力","ちからで":"力で","ちからを":"力を","くに":"国","くにの":"国の","じぶん":"自分","いっぽん":"一本","いっかい":"一回","いちにち":"一日"};
function nbMeaning(text,avoid=''){return String(text||'').split(/(\s+|[、。・])/).map(t=>{const v=nbWordForms[t];return v&&![...avoid].some(c=>v.includes(c))?v:t}).join('')}
function nbClue(t){const n=el('span',undefined,'cluetext nb-clue'),a=t.clueRuby||t.clue;let pos=0;for(const m of a.matchAll(/([一-龯々]+)\[([^\]]+)\]/g)){n.append(document.createTextNode(a.slice(pos,m.index)));if([...m[1]].every(c=>nbGrade12.has(c)||c==='々')){const ruby=el('ruby',m[1]);ruby.append(el('rt',m[2]));n.append(ruby)}else n.append(document.createTextNode(m[2]));pos=m.index+m[0].length}n.append(document.createTextNode(a.slice(pos)));return n}
function reviewCoverArt(i){const n=el('span',undefined,'review-art');n.setAttribute('aria-hidden','true');const card=(k,cls='')=>el('span',k,'review-art-card '+cls);const arrow=()=>el('span','→','review-art-arrow');if(i===0){const wrong=card('白','review-art-wrong'),right=card('百','review-art-correct');wrong.append(el('i','×'));right.append(el('i','○'));n.append(wrong,arrow(),right)}else if(i===1){n.append(card('山'),arrow(),card('やま','review-art-reading'))}else if(i===2){n.append(card('花'),card('火'))}else{const bits=el('span',undefined,'review-art-bits');bits.append(card('日'),card('月'));n.append(bits,arrow(),card('明'))}return n}
function review(){reviewing=false;reviewQueue=[];const room=reviewShell('ふく|習:しゅう',worlds,review);room.classList.add('review-shelf');room.style.backgroundImage='url("'+reviewAsset('review-shelf.webp')+'")';const grid=el('div',undefined,'review-mode-grid');reviewNotes.forEach((n,i)=>{const b=btn('',()=>openReviewNote(i),'review-mode-tile');b.style.setProperty('--note-color',n.color);b.setAttribute('aria-label',n.title);const cover=el('span',undefined,'review-cover-book');const image=el('img');image.src=reviewAsset('shelf-note0'+(i+1)+'.webp');image.alt='';image.draggable=false;cover.append(image);b.append(cover,reviewRuby(el('span',undefined,'review-mode-title'),n.ruby));grid.append(b)});room.append(grid,btn('これまでの ふく習',legacyReview,'reviewlegacy'),el('p',bonusProgress(),'review-star-progress'))}
function reviewPool(grades=cfg().grades){return all.filter(({s,t})=>(!worldStoryBookOf(s.id)||worldStoryState().unlocked)&&grades.includes(t.grade)&&(cfg().mode==='both'||t.mode===cfg().mode)&&(!cfg().custom||cfg().custom.includes(String.fromCodePoint(parseInt(t.wordId.split('-')[0].slice(1),16)))))}
function launchReview(list,count,origin,legacy=false){if(!list.length)return;reviewQueue=list.slice(0,count||(legacy?10:list.length));reviewLast=[...reviewQueue];reviewOrigin=origin;reviewMistakes=0;reviewing=true;nextReview()}
function legacyReview(){reviewing=false;reviewQueue=[];page('これまでの ふく習','もう一度、ことばを見つけよう。正解すると 星を もらえるよ。');operationLabel(app.firstChild,'back','もどる');app.firstChild.onclick=()=>{playCue('click');review()};const pool=reviewPool();for(const [name,list] of [['まちがえた問題',pool.filter(x=>state.records[x.k]?.needsReview)],['まだ学んでいない問題',pool.filter(x=>!state.records[x.k]&&!state.earned.includes(x.k))],['すべての問題',pool]]){const b=btn(`${name}（${list.length}問）`,()=>launchReview(list,cfg().count,0,true),'primary');b.disabled=!list.length;app.append(el('div',undefined,'actions'));app.lastChild.append(b)}}
function nextReview(){if(!reviewQueue.length){reviewing=false;page('復習できたね！',reviewMistakes?'何度も挑戦できたね。':'よくできました！');app.append(btn('もう一度',()=>launchReview(reviewLast,reviewLast.length,reviewOrigin)),btn('もどる',review));return}const x=reviewQueue.shift();stage=x.s;order=[x.t];qi=0;question()}
function special(){page('特別な世界','集めた星の数で開く世界。イラスト完成後に遊べるようになります。');for(const [i,name] of ['お城','海底王国','恐竜','宇宙','お菓子'].entries()){const need=thresholds[i];if(total()>=need&&!state.unlocked.includes(i))state.unlocked.push(i);app.append(el('p',`${name}　★ ${need}　${state.unlocked.includes(i)?'解放条件達成・制作中':'あと '+Math.max(0,need-total())+' 個'}`))}save()}
// Ver.1.1 STEP 05 – shared notebook session foundation. No new question content.
const notebookIds=['note01','note02','note03','note04'];
const notebookDefaults={count:3,mode:'count',minutes:5,scope:'learned',difficulty:'normal'};
const notebookLookup=new Map(all.map(x=>[x.k,x]));
let notebookClock=null, notebookClockAt=0, notebookClockSession=null;
function notebookData(){const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};const d=state.reviewProgress=obj(state.reviewProgress);d.preferences=obj(d.preferences);d.records=obj(d.records);d.activeSessions=obj(d.activeSessions);d.sessions=Array.isArray(d.sessions)?d.sessions:[];return d}
function notebookPref(id){const d=notebookData(),p={...notebookDefaults,...d.preferences[id]};if(![3,5,0].includes(p.count))p.count=3;if(![3,5,10].includes(p.minutes))p.minutes=5;if(!['count','time'].includes(p.mode))p.mode='count';if(id!=='note03'||!['easy','normal','hard'].includes(p.difficulty))p.difficulty='normal';if(!['learned','all'].includes(p.scope))p.scope='learned';return d.preferences[id]=p}
// STEP 06: mastery is independent of legacy needsReview and never changes stars.
const masteryLabels=['','チャレンジ中','分かってきた','あと少し','身に付いた'];
function masteryData(){const d=notebookData();if(!d.mastery01||typeof d.mastery01!=='object'||Array.isArray(d.mastery01))d.mastery01={items:{},serial:0};const m=d.mastery01;m.items=m.items&&typeof m.items==='object'&&!Array.isArray(m.items)?m.items:{};m.serial=Number.isSafeInteger(m.serial)&&m.serial>=0?m.serial:0;return m}
function masteryDay(date=new Date()){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')}
function masteryEnsure(k){const m=masteryData(),r=state.records[k]||{};return m.items[k] ||= {level:1,lastWrong:r.last||'',firstDay:null,lastSeen:0,lastStudy:'',wrongBase:r.wrong||0,wrongRecent:r.wrong||0}}
function masterySync(){const m=masteryData();for(const {k} of all){const r=state.records[k],n=notebookData().records.note01?.[k];if(!m.items[k]&&(r?.needsReview||(n?.needsReview&&n.last&&(!r?.last||n.last>=r.last))))masteryEnsure(k)}return m}
function masteryWrong(k,now=new Date().toISOString()){const existed=!!masteryData().items[k],v=masteryEnsure(k);v.level=1;v.firstDay=null;v.lastWrong=now;v.wrongRecent=existed?(v.wrongRecent||0)+1:Math.max(1,state.records[k]?.wrong||1);v.wrongBase=state.records[k]?.wrong||0;return v}
function masteryOutcome(k,outcome,day=masteryDay(),now=new Date().toISOString()){const v=masteryEnsure(k);const before=v.level;v.lastStudy=now;if(outcome==='independent'){if(v.level===4)return false;if(v.level===3&&v.firstDay&&day>v.firstDay){v.level=4;v.firstDay=null;v.wrongRecent=0}else{v.level=3;v.firstDay=v.firstDay&&v.firstDay<=day?v.firstDay:day}}else{v.firstDay=null;v.level=['hint','retry'].includes(outcome)?2:1}return before!==4&&v.level===4}
function masteryRank(x,m,now=Date.now()){const v=m.items[x.k],days=Math.max(0,(now-Date.parse(v.lastWrong||v.lastStudy||'1970-01-01'))/86400000);const tier=v.level===1?((v.wrongRecent||0)>=2?40:30):v.level===2?20:10;return tier+Math.min(8,Math.max(0,v.wrongRecent||0))+Math.max(0,5-days)+Math.max(0,m.serial-(v.lastSeen||0))*9}
function masterySelect(pool,p){const m=masterySync(),unique=[...new Map(pool.map(x=>[x.k,x])).values()];const ranked=unique.sort((a,b)=>masteryRank(b,m)-masteryRank(a,m)||a.k.localeCompare(b.k));const n=p.mode==='time'||!p.count?ranked.length:Math.min(p.count,ranked.length);if(n===ranked.length)return ranked;const pending=ranked.filter(x=>m.items[x.k].level!==3),confirm=ranked.filter(x=>m.items[x.k].level===3);const quota=n===3?2:n===5?3:Math.ceil(n*.6),first=pending.slice(0,quota),second=confirm.slice(0,n-quota);const chosen=[...first,...second];for(const x of ranked){if(chosen.length>=n)break;if(!chosen.includes(x))chosen.push(x)}return chosen}
function masteryCounts(){const m=masterySync(),items=all.filter(x=>m.items[x.k]),counts=[0,0,0,0,0];for(const x of items)counts[m.items[x.k].level]++;return {items,counts}}
function notebookPool(i){const m=i===0?masterySync():null,custom=cfg().custom;return all.filter(({s,t,k})=>(!worldStoryBookOf(s.id)||worldStoryState().unlocked)&&[1,2,3].includes(t.grade)&&(!custom||custom.includes(String.fromCodePoint(parseInt(t.wordId.split('-')[0].slice(1),16))))&&(i===0?(m.items[k]&&m.items[k].level!==4):(notebookPref(notebookIds[i]).scope==='all'||state.records[k]||state.earned.includes(k))))}
function notebookActive(id){if(id==='note02')return n2Active();if(id==='note03')return n3Active();if(id==='note04')return n4Active();const x=notebookData().activeSessions[id];return x&&Array.isArray(x.keys)&&Array.isArray(x.results)&&Number.isInteger(x.index)&&x.index>=0&&x.index<=x.keys.length&&x.keys.every(k=>notebookLookup.has(k))?x:null}
function tickNotebookClock(){if(!notebookClockSession||!notebookClockAt)return;const now=performance.now();notebookClockSession.elapsedMs+=Math.max(0,now-notebookClockAt);notebookClockAt=now;const clock=app.querySelector('.nb-clock');if(clock)clock.textContent=nbClockText(notebookClockSession.elapsedMs)}
function pauseNotebookClock(persist=true){if(notebookClockSession){tickNotebookClock();notebookClockSession=null;notebookClockAt=0;if(notebookClock)clearInterval(notebookClock);notebookClock=null;if(persist)save()}}
function runNotebookClock(s){pauseNotebookClock();if(document.hidden||document.querySelector('dialog[data-study-rest][open]'))return;notebookClockSession=s;notebookClockAt=performance.now();notebookClock=setInterval(()=>{tickNotebookClock();const node=app.querySelector('.nb-elapsed');if(node)node.textContent=notebookTime(s.elapsedMs);const clock=app.querySelector('.nb-clock');if(clock)clock.textContent=nbClockText(s.elapsedMs);save()},2000)}
function notebookTime(ms){const n=Math.floor((ms||0)/1000);return Math.floor(n/60)+'分 '+n%60+'秒'}
document.addEventListener('visibilitychange',()=>{if(document.hidden){pauseNotebookClock();if(window.speechSynthesis)window.speechSynthesis.cancel()}else{const node=app.querySelector('.nb-question');const s=node&&notebookActive(node.dataset.note);if(s&&s.index<s.keys.length&&!s.current?.outcome)runNotebookClock(s)}});
window.addEventListener('pagehide',()=>{pauseNotebookClock();if(window.speechSynthesis)window.speechSynthesis.cancel()});
function notebookSpeak(text,status,queue=false){if(!cfg().sound){status.textContent='音の設定が OFF です。';return}if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){status.textContent='この端末では 読み上げが 使えません。';return}try{if(!queue)speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='ja-JP';u.rate=.85;u.volume=cfg().volume/100;const voice=speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith('ja'));if(voice)u.voice=voice;u.onerror=()=>{if(status.isConnected)status.textContent='読み上げが 使えません。'};speechSynthesis.speak(u)}catch(e){status.textContent='読み上げが 使えません。'}}
// Rev.02: independent, icon-only reading control.
const nbExtraReadings={川原:'かわら',育つ:'そだつ',起きる:'おきる',本気:'ほんき',作者:'さくしゃ',読者:'どくしゃ',見送る:'みおくる',こわす:'こわす',一部:'いちぶ',半分:'はんぶん',悲しみ:'かなしみ',心配:'しんぱい',海辺:'うみべ',運動会:'うんどうかい',観察:'かんさつ',南風:'みなみかぜ',休み:'やすみ',春休み:'はるやすみ',計画:'けいかく',約束:'やくそく',順番:'じゅんばん',おつり:'おつり',おこづかい:'おこづかい',二回:'にかい',三回:'さんかい',人数:'にんずう',回数:'かいすう',新緑:'しんりょく',落葉:'らくよう',図工:'ずこう',書道:'しょどう',日付:'ひづけ',手紙:'てがみ',予想:'よそう',明治:'めいじ',平成:'へいせい',大工:'だいく',牛乳:'ぎゅうにゅう',昼寝:'ひるね',早起き:'はやおき',正午:'しょうご',夕方:'ゆうがた',働く:'はたらく',長さ:'ながさ',重さ:'おもさ',冷水:'れいすい',和服:'わふく',手袋:'てぶくろ',七夕:'たなばた',節分:'せつぶん',十二月:'じゅうにがつ',一日:'いちにち、ついたち',夢:'ゆめ'};
function nbWordReading(word,x){if(word===x.t.word)return x.t.reading;const local=[...new Set(x.s.targets.filter(t=>t.word===word).map(t=>t.reading))];if(local.length===1)return local[0];const candidates=[...new Set([...all.map(a=>a.t),...n2Cards.values()].filter(t=>t.word===word).map(t=>t.reading).filter(Boolean))];return candidates.length?candidates.join('、'):nbExtraReadings[word]||''}
function nbSpeaker(label,action){const b=btn('',action,'nb-speaker');b.dataset.silent='1';b.append(operationImage('sound-on'));b.setAttribute('aria-label',label);b.title=label;return b}
function nbClockText(ms){const t=Math.floor((ms||0)/1000);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
function notebookPanel(i,back,refresh,animate=false){reviewing=false;const n=reviewNotes[i],room=reviewShell(n.ruby,back,refresh,true);room.classList.add('review-fullbook','review-flat');const hud=room.querySelector('.reviewhud'),heading=hud.querySelector('h1');heading.classList.add('nb-small-title');hud.firstElementChild.setAttribute('aria-label','もどる');hud.lastElementChild.setAttribute('aria-label','せってい');const clock=el('span',nbClockText(notebookActive(notebookIds[i])?.elapsedMs),'nb-clock');clock.setAttribute('aria-label','学習時間');hud.insertBefore(clock,hud.lastElementChild);const panel=el('section',undefined,'nb-spread nb-flat'+(animate?' reviewopen':''));panel.style.setProperty('--note-color',n.color);const left=el('div',undefined,'nb-page nb-left'),right=el('div',undefined,'nb-page nb-right');panel.append(left,right);room.append(panel);return {panel,left,right}}
function notebookHeading(i,left){left.append(reviewRuby(el('h2',undefined,'nb-setup-title'),reviewNotes[i].ruby))}
function nbOptions(parent,title,values,current,change){const f=el('fieldset',undefined,'nb-field');f.append(el('legend',title));const row=el('div',undefined,'nb-options');for(const [value,label] of values){const b=btn(label,()=>change(value),'nb-choice');b.setAttribute('aria-pressed',String(value===current));row.append(b)}f.append(row);parent.append(f);return f}
function openReviewNote(i,prefs=null,animate=true){if(i===1)return n2Open(prefs||{},animate);if(i===2)return n3Open(prefs||{},animate);if(i===3)return n4Open(prefs||{},animate);const id=notebookIds[i],p=notebookPref(id),{left,right}=notebookPanel(i,review,()=>openReviewNote(i,prefs,false),animate);notebookHeading(i,left);if(i!==0){right.append(el('p','このノートは じゅんび中です。'),btn('もどる',review,'primary'));return}const exclude=prefs?.exclude||[],pool=notebookPool(i).filter(x=>!exclude.includes(x.k)),active=notebookActive(id);left.append(el('p','勉強できる問題','nb-desc'),el('strong',pool.length+'問','nb-amount'));if(active){left.append(el('p','前のつづき：'+active.index+' / '+active.keys.length+'問'),btn('つづきから',()=>notebookQuestion(i),'primary'))}
 const redraw=()=>openReviewNote(i,{exclude},false);const change=(key,value)=>{p[key]=value;save();redraw()};nbOptions(right,'どのくらい 勉強する？',[[3,'3問'],[5,'5問'],[0,'全問']],p.mode==='count'?p.count:-1,v=>{p.mode='count';change('count',v)});
 const detail=el('details',undefined,'nb-details');detail.open=!!prefs?.expanded;detail.append(el('summary','くわしいせってい'));const detailChange=(k,v)=>{p[k]=v;save();openReviewNote(i,{expanded:true,exclude},false)};nbOptions(detail,'時間を目安にする',[[3,'短い 3分'],[5,'ふつう 5分'],[10,'長い 10分']],p.mode==='time'?p.minutes:-1,v=>{p.mode='time';detailChange('minutes',v)});detail.append(el('p','まちがえた問題が 出るよ。時間は 目安です。','nb-desc'));right.append(detail);
 const msg=p.mode==='time'?p.minutes+'分を目安に':Math.min(pool.length,p.count||pool.length)+'問に チャレンジ';right.append(el('p',pool.length?msg:exclude.length?'ほかの ふく習する問題は ないよ。':masteryCounts().counts[4]>0?'まちがえた問題が できるようになったね！':'まちがえた問題は まだないよ。','nb-desc'));if(!pool.length&&!active){right.append(btn('もどる',review),btn('ぼうけんへ',worlds))}const start=btn(active?'はじめから':'はじめる ▶',()=>{if(active&&!confirm('前回の学習を おわりにして、新しく はじめますか？'))return;if(active)notebookFinish(i,true,false);notebookStart(i,pool,p)},'primary');start.disabled=!pool.length;right.append(start)}
function notebookStart(i,pool,p,replay=false){if(!pool.length)return;const id=notebookIds[i],m=masterySync();if(i===0){for(const x of pool)masteryEnsure(x.k);m.serial++}const keys=(i===0?(replay?[...new Map(pool.map(x=>[x.k,x])).values()]:masterySelect(pool,p)):shuffled(pool)).map(x=>x.k);const s={id:Date.now()+'-'+Math.random().toString(36).slice(2),note:id,preferences:{...p,grades:[1,2,3]},keys:replay||p.mode==='time'?keys:keys.slice(0,p.count||keys.length),index:0,current:null,results:[],elapsedMs:0,started:new Date().toISOString(),timeAcknowledged:false};notebookData().activeSessions[id]=s;save();notebookQuestion(i)}
function notebookRecordAttempt(s,x,ok){const r=state.records[x.k]||{attempts:0,correct:0,wrong:0,needsReview:false};r.attempts++;if(ok){r.correct++;r.needsReview=false}else{r.wrong++;r.needsReview=true}r.last=new Date().toISOString();state.records[x.k]=r;if(!ok&&s.note==='note01')masteryWrong(x.k,r.last);}
function notebookResolve(s,x,outcome){if(s.current.outcome)return false;s.current.outcome=outcome;pauseNotebookClock(false);if(['answer','skip'].includes(outcome)){const r=state.records[x.k]||{attempts:0,correct:0,wrong:0};r.needsReview=true;r.last=new Date().toISOString();state.records[x.k]=r}const d=notebookData();d.records[s.note] ||= {};const r=d.records[s.note][x.k]||{attempts:0,correct:0,wrong:0,independent:0,retry:0,hint:0,answer:0,skip:0};r.attempts+=s.current.wrong+(outcome==='answer'||outcome==='skip'?0:1);r.wrong+=s.current.wrong;r[outcome]=(r[outcome]||0)+1;if(['independent','retry','hint'].includes(outcome)){r.correct++;awardDailyStars('review','scene:'+x.k);}r.needsReview=['answer','skip','hint'].includes(outcome);r.last=new Date().toISOString();d.records[s.note][x.k]=r;if(s.note==='note01')s.current.mastered=masteryOutcome(x.k,outcome);save();return true}
function notebookAdvance(i){const id=notebookIds[i],s=notebookActive(id);if(!s?.current?.outcome)return;pauseNotebookClock();s.results.push({key:s.keys[s.index],outcome:s.current.outcome,wrong:s.current.wrong,hint:!!s.current.hint,mastered:!!s.current.mastered});s.index++;s.current=null;save();if(s.index>=s.keys.length)return notebookFinish(i);if(s.preferences.mode==='time'&&!s.timeAcknowledged&&s.elapsedMs>=s.preferences.minutes*60000)return notebookTimePrompt(i);notebookQuestion(i)}
function notebookTimePrompt(i){const s=notebookActive(notebookIds[i]);if(!s)return openReviewNote(i);const {left,right}=notebookPanel(i,review,()=>notebookTimePrompt(i));notebookHeading(i,left);left.append(el('h3',s.preferences.minutes+'分 勉強できたね！'));right.append(el('p','もう少し つづける？'),btn('つづける',()=>{s.timeAcknowledged=true;save();notebookQuestion(i)},'primary'),btn('おわる',()=>notebookFinish(i)))}
function notebookPosition(t){const r=t.regions[0];return t.framePosition||{x:r.x+r.width/2,y:r.y+r.height/2}}
function notebookSceneChoices(x,difficulty){const count={easy:2,normal:3,hard:5}[difficulty]||3;const out=[x.t];for(const t of shuffled(x.s.targets.filter(t=>t.mode==='scene'&&t!==x.t))){const p=notebookPosition(t);if(out.every(z=>{const q=notebookPosition(z);return Math.abs(p.x-q.x)>.13||Math.abs(p.y-q.y)>.16}))out.push(t);if(out.length>=count)break}return shuffled(out).map(t=>t.wordId)}
function notebookQuestion(i){const id=notebookIds[i],s=notebookActive(id);if(!s)return openReviewNote(i);if(s.index>=s.keys.length)return notebookFinish(i);if(!s.current&&s.preferences.mode==='time'&&!s.timeAcknowledged&&s.elapsedMs>=s.preferences.minutes*60000)return notebookTimePrompt(i);const x=notebookLookup.get(s.keys[s.index]),t=x.t,scene=t.mode==='scene';if(!s.current){const choices=scene?notebookSceneChoices(x,'normal'):shuffled([...new Set([t.word,...(t.choices||[])])]);s.current={wrong:0,hint:false,hintVisible:false,hintStage:0,outcome:null,choices};save()}const c=s.current;if(i===0){const m=masteryData(),v=masteryEnsure(x.k);if(c.masterySeen!==s.id){v.lastSeen=m.serial;c.masterySeen=s.id}if(!Number.isInteger(c.hintStage))c.hintStage=c.hint?3:0;save()}
 const {panel,left,right}=notebookPanel(i,review,()=>notebookQuestion(i));panel.classList.add('nb-question',scene?'nb-scene-question':'nb-meaning-question');panel.dataset.note=id;notebookHeading(i,left);const progress=el('progress');progress.max=s.keys.length;progress.value=s.index;left.append(el('p',(s.index+1)+' / '+s.keys.length+'問','nb-progress'),progress,el('p',notebookTime(s.elapsedMs),'nb-elapsed'));const prompt=el('p',scene?'絵の わくを えらぼう。':'合う ことばは？','nb-desc');left.append(prompt);const feedback=el('p','','nb-feedback');feedback.setAttribute('role','status');const hintInfo=el('p','','nb-hint');let selected=null;const buttons=[];let targetNodes=[];
 function hintText(){const h=c.hintStage||1;if(scene){const pos=notebookPosition(t),horizontal=pos.x<.34?'左':pos.x>.66?'右':'まん中',vertical=pos.y<.34?'上':pos.y>.66?'下':'まん中';return h===1?'ヒント 1：絵の '+vertical+'・'+horizontal+' あたりを 見よう。':h===2?'ヒント 2：読み方は「'+t.reading+'」。絵の '+vertical+'・'+horizontal+' あたりだよ。':'ヒント 3：光る わくを 見よう。'}return h===1?'ヒント 1：文の 意味を もう一度 考えよう。':h===2?'ヒント 2：読み方は「'+t.reading+'」だよ。':'ヒント 3：えらぶ カードを へらしたよ。'}
 function updateHint(){hintInfo.hidden=!c.hintVisible;hintInfo.replaceChildren(document.createTextNode(hintText()));if(c.hintVisible&&c.hintStage===1&&!scene){const clue=nbClue(t);clue.classList.add('nb-hint-clue');hintInfo.append(clue)}const narrow=c.hintVisible&&c.hintStage>=3&&!scene&&!c.outcome;const decoys=targetNodes.filter(n=>!n.correct);for(const n of targetNodes){n.node.classList.toggle('nb-highlight',!!c.hintVisible&&c.hintStage>=3&&scene&&n.correct);n.node.hidden=narrow&&!n.correct&&(decoys.length<=1||n!==decoys[0]);if(n.wrap)n.wrap.hidden=n.node.hidden;if(n.node.hidden&&selected===n.node.textContent)selected=null}}
 function solve(ok){if(c.outcome)return;if(ok){notebookRecordAttempt(s,x,true);notebookResolve(s,x,c.hint?'hint':c.wrong?'retry':'independent');playCue('correct');notebookQuestion(i)}else{c.wrong++;notebookRecordAttempt(s,x,false);save();playCue('wrong');feedback.textContent=c.wrong>=3?'ヒントや 答えを 見ても いいよ。':c.wrong===2?'ヒントを 使ってみよう。':'もう一度 やってみよう。'}}
 function card(word,reading,action){const b=btn('',action,'nb-card');b.append(el('strong',word));if(reading&&cfg().rubyMode==='always')b.append(el('small',reading));return b}
 function dragCard(b,value,choose){let from=null;b.onpointerdown=e=>{if(e.button!==0)return;from={x:e.clientX,y:e.clientY};b.setPointerCapture(e.pointerId)};b.onpointercancel=()=>{from=null};b.onpointerup=e=>{if(!from)return;const moved=Math.hypot(e.clientX-from.x,e.clientY-from.y)>8;from=null;if(!moved)return;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-nb-drop]');if(target)choose(value,target.dataset.nbDrop);b.dataset.dragged='1';setTimeout(()=>delete b.dataset.dragged,50)}}
 if(scene){const pic=el('div',undefined,'nb-picture'),im=el('img');pic.style.setProperty('--scene-ratio',String(({"w01-01":1.33333333,"w01-02":1.33333333,"w01-03":1.33333333,"w01-04":1.33333333,"w01-05":1.33333333,"w01-06":1.33333333,"w02-01":1.33333333,"w02-02":1.33333333,"w02-03":1.33333333,"w02-04":1.33333333,"w02-05":1.33333333,"w02-06":1.33333333,"w02-07":1.33333333,"w02-08":1.33333333,"w03-01":1.33333333,"w03-02":1.33333333,"w03-03":1.33333333,"w03-04":1.33333333,"w03-05":1.33333333,"w03-06":1.33333333,"w04-01":1.33333333,"w04-02":1.33333333,"w04-03":1.33333333,"w04-04":1.33333333,"w04-05":1.33333333,"w04-06":1.33333333,"w05-01":1.33333333,"w05-02":1.33333333,"w05-03":1.33333333,"w05-04":1.33333333,"w05-05":1.33333333,"w06-01":1.33333333,"w06-02":1.33333333,"w06-03":1.77683316,"w06-04":1.33333333,"w06-05":1.33333333,"w07-01":1.33333333,"w07-02":1.33333333,"w07-03":1.33333333,"w07-04":1.33333333,"w07-05":1.33333333,"w08-01":1.33333333,"w08-02":1.33333333,"w08-03":1.33333333,"w08-04":1.33333333,"w08-05":1.33333333,"w10-01":1.33333333,"w10-02":1.33333333,"w10-03":1.33333333,"w10-04":1.33333333,"w09-01":1.33333333,"w09-02":1.33333333,"w09-03":1.33333333,"w09-04":1.33333333,"w09-05":1.33333333,"w21-01":1.33333333,"w21-02":1.33333333,"w21-03":1.33333333,"w21-04":1.33333333,"w22-01":1.33333333,"w22-02":1.33333333,"w22-03":1.33333333,"w22-04":1.33333333,"w23-01":1.33333333,"w23-02":1.33333333,"w23-03":1.33333333,"w23-04":1.33333333,"w24-01":1.33333333,"w24-02":1.33333333,"w24-03":1.33333333,"w24-04":1.33333333})[x.s.id]||4/3));im.src=x.s.image;im.alt=x.s.title;pic.append(im);const targets=x.s.targets.filter(z=>c.choices.includes(z.wordId));for(const [j,z] of targets.entries()){const pos=notebookPosition(z),b=btn(String(j+1),()=>{if(selected&&!c.outcome&&cfg().operation!=='drag')solve(z===t)},'nb-frame');b.style.left=(pos.x*100)+'%';b.style.top=(pos.y*100)+'%';b.dataset.nbDrop=z.wordId;b.setAttribute('aria-label','絵のわく '+(j+1));b.disabled=!!c.outcome;pic.append(b);targetNodes.push({node:b,correct:z===t})}left.append(pic);const b=card(t.word,t.reading,()=>{if(cfg().operation==='drag'||c.outcome||b.dataset.dragged)return;selected=t.wordId;b.setAttribute('aria-pressed','true')});b.setAttribute('aria-pressed','false');dragCard(b,t.wordId,(v,d)=>solve(d===v));b.disabled=!!c.outcome;right.append(cardWithSpeech(b,t.word,t.reading));buttons.push(b)}else{const clue=nbClue(t);clue.classList.add('nb-clue');left.append(clue);const row=el('div',undefined,'nb-options nb-meaning-options');for(const w of c.choices){const b=card(w,null,()=>{if(c.outcome)return;solve(w===t.word)});b.disabled=!!c.outcome;const wrap=cardWithSpeech(b,w,nbWordReading(w,x));row.append(wrap);buttons.push(b);targetNodes.push({node:b,wrap,correct:w===t.word})}right.append(row)}
 function cardWithSpeech(b,word,reading){const wrap=el('div',undefined,'nb-card-unit');const speak=nbSpeaker(word+' の読みを聞く',()=>{if(!reading)return;if(!c.outcome&&cfg().sound&&cfg().volume&&window.speechSynthesis&&window.SpeechSynthesisUtterance){c.hint=true;save()}notebookSpeak(reading,feedback)});speak.disabled=!reading;wrap.append(b,speak);return wrap}
 const hints=el('div',undefined,'nb-options');const hintBtn=btn('',()=>{if(c.outcome)return;if(c.hintVisible)c.hintVisible=false;else{c.hintVisible=true;c.hintStage=Math.max(1,c.hintStage);c.hint=true;playCue('hint')}refreshHints();save()});hintBtn.disabled=!!c.outcome;const more=btn('もう少し ヒント',()=>{if(c.outcome)return;c.hint=true;c.hintVisible=true;c.hintStage=Math.min(3,Math.max(1,c.hintStage)+1);playCue('hint');refreshHints();save()});hints.append(hintBtn,more);const actions=el('div',undefined,'nb-flat-actions');actions.append(hints);right.append(actions,hintInfo);function refreshHints(){hintBtn.textContent=c.hintVisible?'ヒントを とじる':'ヒント';more.hidden=!c.hintVisible||c.hintStage>=3||!!c.outcome;updateHint()}refreshHints();const extra=btn('答えを見る',()=>{if(notebookResolve(s,x,'answer'))notebookQuestion(i)});extra.hidden=!!c.outcome;actions.append(extra);right.append(feedback);if(c.outcome){feedback.textContent={independent:'○ よくできたね！',retry:'○ もう一度で できたね！',hint:'○ ヒントで できたね！',answer:'答え：'+t.word+'（'+t.reading+'）',skip:'また チャレンジしよう。'}[c.outcome];if(c.outcome==='answer'||c.outcome==='hint'||c.outcome==='independent'||c.outcome==='retry')for(const n of targetNodes)if(n.correct)n.node.classList.add('nb-highlight');right.append(btn('つぎへ ▶',()=>notebookAdvance(i),'primary'))}else{actions.append(btn('あとで ふく習する',()=>{if(notebookResolve(s,x,'skip'))notebookQuestion(i)}));if(c.wrong)feedback.textContent=c.wrong>=3?'ヒントや 答えを 見ても いいよ。':c.wrong===2?'ヒントを 使ってみよう。':'もう一度 やってみよう。';runNotebookClock(s)}}
function notebookFinish(i,interrupted=false,render=true){const id=notebookIds[i],s=notebookActive(id);if(!s)return openReviewNote(i);pauseNotebookClock();if(interrupted&&s.current&&!s.current.outcome&&(s.current.wrong||s.current.hint))notebookResolve(s,notebookLookup.get(s.keys[s.index]),'skip');if(s.current?.outcome){s.results.push({key:s.keys[s.index],outcome:s.current.outcome,wrong:s.current.wrong,hint:!!s.current.hint,mastered:!!s.current.mastered});s.index++;s.current=null}const d=notebookData(),result={id:s.id,note:id,preferences:s.preferences,started:s.started,ended:new Date().toISOString(),elapsedMs:s.elapsedMs,keys:s.keys,results:s.results,interrupted};if(!d.sessions.some(x=>x.id===s.id))d.sessions.push(result);if(d.sessions.length>300)d.sessions=d.sessions.slice(-300);delete d.activeSessions[id];save();if(render)notebookResult(i,result)}
function notebookResult(i,r){const {left,right}=notebookPanel(i,review,()=>notebookResult(i,r));app.querySelector('.nb-clock').textContent=nbClockText(r.elapsedMs);notebookHeading(i,left);left.append(el('h3','よく がんばったね！'),el('strong',r.results.length+'問','nb-amount'),el('p',notebookTime(r.elapsedMs)));const labels={independent:'一人で できた',retry:'もう一度で できた',hint:'ヒントで できた',answer:'答えを 見た',skip:'これから チャレンジ'};for(const [k,label] of Object.entries(labels))right.append(el('p',label+'：'+r.results.filter(x=>x.outcome===k).length+'問','nb-result-line'));if(i===0){const mastered=r.results.filter(x=>x.mastered);if(mastered.length){const panel=el('div',undefined,'nb-mastered');panel.append(el('strong','また一つ、できるようになったね！'),el('p','身に付いた問題：'+mastered.length+'問'),el('p',mastered.map(x=>notebookLookup.get(x.key)?.t.word||'').join('・')));left.append(panel)}}const done=r.results.map(x=>x.key);const again=btn('もう一度',()=>notebookStart(i,done.map(k=>notebookLookup.get(k)).filter(Boolean),r.preferences,true),'primary');again.disabled=!done.length;right.append(again,btn('つぎの問題へ',()=>openReviewNote(i,{exclude:done})),btn('もどる',review))}
function notebookHistory(){page('ふく習の記録','先生といっしょに ふりかえろう。');const d=notebookData();app.append(btn('学習の記録へ',records),el('p','学習回数：'+d.sessions.length+'回'));const stats=masteryCounts(),summary=el('section',undefined,'mastery-summary');summary.append(el('h2','NOTE 01　定着の記録'),el('p','対象：'+stats.items.length+'問　身に付いた：'+stats.counts[4]+'問　ふく習対象：'+(stats.items.length-stats.counts[4])+'問'));const bar=el('div',undefined,'mastery-bar');for(let j=1;j<=4;j++){const seg=el('span',undefined,'mastery-level-'+j);seg.style.flexGrow=String(stats.counts[j]);if(stats.counts[j])bar.append(seg)}summary.append(bar);const legend=el('div',undefined,'mastery-legend');for(let j=1;j<=4;j++)legend.append(el('span',masteryLabels[j]+'：'+stats.counts[j]+'問','mastery-level-'+j));summary.append(legend);const det=el('details');det.append(el('summary','問題別の 学習状況'));const wrap=el('div',undefined,'tablewrap'),mt=el('table',undefined,'recordtable'),mh=el('tr');for(const label of ['漢字・ことば','読み','問題','誤答','定着','最終学習'])mh.append(el('th',label));mt.append(mh);for(const x of stats.items){const v=masteryData().items[x.k],row=el('tr');for(const value of [x.t.word,x.t.reading,x.s.title+' / '+(x.t.mode==='scene'?'場面':x.t.clue),state.records[x.k]?.wrong||0,masteryLabels[v.level],v.lastStudy?new Date(v.lastStudy).toLocaleString('ja-JP'):'—'])row.append(el('td',String(value)));mt.append(row)}wrap.append(mt);det.append(wrap);summary.append(det);app.append(summary,n2History(),n3History(),n4History());const table=el('table',undefined,'recordtable');const head=el('tr');for(const t of ['日時','ノート','問題数','初回自力正解','最終正解','時間'])head.append(el('th',t));table.append(head);for(const s of [...d.sessions].reverse()){const row=el('tr');for(const v of [new Date(s.started).toLocaleString('ja-JP'),reviewNotes[notebookIds.indexOf(s.note)]?.title||s.note,s.results.length,s.note==='note02'?'—（自己評価）':s.results.filter(r=>r.outcome==='independent').length,s.note==='note02'?'—（自己評価）':s.results.filter(r=>['independent','retry','hint'].includes(r.outcome)).length,notebookTime(s.elapsedMs)])row.append(el('td',String(v)));table.append(row)}app.append(table)}

// STEP 07 – independent self-assessment notebook. No adventure or NOTE 01 writes.
const n2Id='note02',n2Modes=[['read','漢字から 読み方'],['write','読み方から 書く'],['meaning','読み方から 意味'],['kanji','意味から 漢字'],['random','ランダム']];
const n2Entries=new Map((window.NOTE02_DATA?.entries||[]).map(e=>[e.kanji,e])),n2Cards=new Map((window.NOTE02_DATA?.cards||[]).map(c=>[c.id,c]));
const n2Readings=new Map();for(const c of n2Cards.values()){if(!n2Readings.has(c.reading))n2Readings.set(c.reading,new Set());n2Readings.get(c.reading).add(c.word)}
function n2Pref(){const p=notebookPref(n2Id);if(!n2Modes.some(([v])=>v===p.studyMode))p.studyMode='read';return p}
function n2Learned(){const chars=new Set();for(const {k,t} of all)if(state.records[k]?.attempts>0||state.earned.includes(k))chars.add(String.fromCodePoint(parseInt(t.wordId.split('-')[0].slice(1),16)));return chars}
function n2Pool(p=n2Pref()){const learned=n2Learned(),custom=cfg().custom;return [...n2Cards.values()].filter(c=>(p.scope==='all'||learned.has(c.kanji))&&(!custom||custom.includes(c.kanji)))}
function n2Active(){const s=notebookData().activeSessions[n2Id];return s&&Array.isArray(s.keys)&&Array.isArray(s.results)&&Number.isInteger(s.index)&&s.index>=0&&s.index<=s.keys.length&&s.keys.every(k=>n2Cards.has(k))&&Array.isArray(s.modes)&&s.modes.length===s.keys.length&&s.modes.every(m=>n2Modes.slice(0,4).some(([v])=>v===m))?s:null}
function n2RecordKey(id,mode){return mode+':'+id}
function n2Records(){const d=notebookData();return d.records[n2Id] ||= {}}
function n2Rank(c,mode,now=Date.now()){const r=n2Records()[n2RecordKey(c.id,mode)];if(!r)return 40;const age=Math.max(0,(now-Date.parse(r.last||'1970-01-01'))/86400000);return (r.latest==='again'?65:r.knownDays>=2?10:25)+Math.min(100,age*3)}
function n2Select(pool,p){const unique=[...new Map(pool.map(c=>[c.id,c])).values()];const bag=shuffled(unique).map(c=>{const mode=p.studyMode==='random'?n2Modes[Math.floor(Math.random()*4)][0]:p.studyMode;return {c,mode,rank:n2Rank(c,mode)+(p.difficulty==='hard'&&c.kind==='alternate'?5:p.difficulty==='easy'&&c.kind==='primary'?5:0)}}).sort((a,b)=>b.rank-a.rank);return bag.slice(0,p.mode==='time'||!p.count?bag.length:p.count)}
function n2Open(opts={},animate=true){const p=n2Pref(),exclude=opts.exclude||[],pool=n2Pool(p).filter(c=>!exclude.includes(c.id)),active=n2Active();const {left,right}=notebookPanel(1,review,()=>n2Open(opts,false),animate);notebookHeading(1,left);left.append(el('p','勉強できるカード','nb-desc'),el('strong',pool.length+'枚','nb-amount'));if(active){left.append(el('p','前のつづき：'+active.index+' / '+active.keys.length+'枚'),btn('つづきから',()=>n2Resume(),'primary'))}
 const change=(k,v,expanded=false,styles=false)=>{p[k]=v;save();n2Open({...opts,expanded,styles},false)};
 const style=el('details',undefined,'nb-details n2-mode');style.open=!!opts.styles;style.append(el('summary','学び方：'+n2Modes.find(([v])=>v===p.studyMode)[1]+'　変える'));nbOptions(style,'学び方',n2Modes,p.studyMode,v=>change('studyMode',v,!!opts.expanded,false));right.append(style);
 nbOptions(right,'どのくらい 勉強する？',[[3,'3問'],[5,'5問'],[0,'全問']],p.mode==='count'?p.count:-1,v=>{p.mode='count';change('count',v)});
 const detail=el('details',undefined,'nb-details');detail.open=!!opts.expanded;detail.append(el('summary','くわしいせってい'));nbOptions(detail,'勉強する漢字',[['learned','学んだ漢字'],['all','すべての漢字']],p.scope,v=>change('scope',v,true));nbOptions(detail,'時間を目安にする',[[3,'短い 3分'],[5,'ふつう 5分'],[10,'長い 10分']],p.mode==='time'?p.minutes:-1,v=>{p.mode='time';change('minutes',v,true)});detail.append(el('p','時間は 目安です。','nb-desc'));right.append(detail);
 right.append(el('p',pool.length?(p.mode==='time'?p.minutes+'分を目安に':Math.min(pool.length,p.count||pool.length)+'枚に チャレンジ'):exclude.length?'ほかのカードは ないよ。':'カードが まだないよ。くわしいせっていで「すべての漢字」を えらべるよ。','nb-desc'));
 const start=btn(active?'はじめから':'はじめる ▶',()=>{if(active&&!confirm('前回の学習を おわりにして、新しく はじめますか？'))return;if(active)n2Finish(true,false);n2Start(n2Select(pool,p),p)},'primary');start.disabled=!pool.length;right.append(start);if(!pool.length)right.append(btn('もどる',review));}
function n2Start(items,p){if(!items.length)return;const s={id:Date.now()+'-n2-'+Math.random().toString(36).slice(2),note:n2Id,preferences:{...p,grades:[1,2,3]},keys:items.map(x=>x.c.id),modes:items.map(x=>x.mode),index:0,current:null,results:[],elapsedMs:0,started:new Date().toISOString(),timeAcknowledged:false};notebookData().activeSessions[n2Id]=s;save();n2Question()}
function n2Resume(){const s=n2Active();if(!s)return n2Open();if(s.index>=s.keys.length)return n2Finish();if(s.preferences.mode==='time'&&!s.timeAcknowledged&&s.elapsedMs>=s.preferences.minutes*60000&&!s.current)return n2TimePrompt();n2Question()}
function n2View(c,m,difficulty){const clue=c.maskedWord,meaning=nbMeaning(c.meaning,c.kanji),ambig=(n2Readings.get(c.reading)?.size||0)>1;let front,back,instruction,context='',hint='',frontSpeak='',backSpeak='';
 if(m==='read'){front=c.word;back=c.reading;instruction='読み方は？';hint='読み方の はじめ：'+c.reading.slice(0,1)+'…';backSpeak=c.reading}
 else if(m==='write'){front=c.reading;back=c.kanji;instruction='□に 入る 漢字を 書こう。';context=clue+'　'+meaning;hint='ことばの中の □ を 書こう。'+c.maskedWord;frontSpeak=c.reading+'。'+meaning;backSpeak=c.reading}
 else if(m==='meaning'){front=c.reading;back=meaning;instruction='意味は？';context=ambig||difficulty!=='hard'?c.word:'';hint='ことば：'+c.word;frontSpeak=c.reading;backSpeak=meaning}
 else{front=meaning;back=c.kanji;instruction='□に 入る 漢字は？';context=clue+(c.word.length===1?'（'+c.reading+'）':'');hint='読み方：'+c.reading;frontSpeak=meaning;backSpeak=c.reading}
 if(difficulty==='easy'&&m==='meaning'&&!context)context=c.word;
 return {front,back,instruction,context,hint,frontSpeak,backSpeak};}
function n2Question(){const s=n2Active();if(!s)return n2Open();if(s.index>=s.keys.length)return n2Finish();const c=n2Cards.get(s.keys[s.index]),m=s.modes[s.index],v=n2View(c,m,'normal');const cur=s.current ||= {flipped:false,seenBack:false,hintUsed:false,hintVisible:false};const {panel,left,right}=notebookPanel(1,review,n2Question);panel.classList.add('nb-question','n2-question');panel.dataset.note=n2Id;resumeLearning=()=>settings(n2Question,true,true);notebookHeading(1,left);left.append(el('p',n2Modes.find(([k])=>k===m)[1],'nb-desc'),el('strong',`${s.index+1} / ${s.keys.length}`,'nb-progress'));const progress=el('progress');progress.max=s.keys.length;progress.value=s.index;left.append(progress,el('p',notebookTime(s.elapsedMs),'nb-elapsed'),el('p',v.instruction,'nb-clue'));
 const card=btn('',()=>{if(cur.outcome)return;cur.flipped=!cur.flipped;if(cur.flipped)cur.seenBack=true;save();renderCard(true)},'n2-flash');const status=el('p','','nb-feedback');const hint=btn('',()=>{cur.hintVisible=!cur.hintVisible;if(cur.hintVisible){cur.hintUsed=true;playCue('hint')}save();renderCard(false)});const speech=nbSpeaker('ことばの読みを聞く',()=>{if(!cur.flipped&&m==='kanji'&&cfg().sound&&cfg().volume&&window.speechSynthesis&&window.SpeechSynthesisUtterance){cur.hintUsed=true;save()}notebookSpeak(c.reading,status)});const rating=el('div',undefined,'nb-options n2-ratings');rating.append(btn('もう一度',()=>n2Rate('again'),'n2-again'),btn('おぼえた！',()=>n2Rate('known'),'primary'));const hintText=el('p','','nb-hint');const controls=el('div',undefined,'nb-options');controls.classList.add('n2-controls');controls.append(hint);const speechRow=el('div',undefined,'n2-speech-row');speechRow.append(speech);const toolbar=el('div',undefined,'n2-flat-tools');toolbar.append(controls,speechRow);right.append(card,toolbar,hintText,rating,status);
 function makeFace(flipped){const face=el('span',undefined,'n2-face');const main=el('span',flipped?v.back:v.front,'n2-main');if(!flipped&&m==='read'){main.replaceChildren();const pos=c.word.indexOf(c.kanji);main.append(document.createTextNode(c.word.slice(0,pos)),el('strong',c.kanji,'n2-target'),document.createTextNode(c.word.slice(pos+1)))}if(flipped&&m==='write'||flipped&&m==='kanji')main.classList.add('n2-large');face.append(main);
  if(flipped){const line=el('span',undefined,'n2-context');const ruby=el('ruby',c.word);if(m!=='read'&&cfg().rubyMode!=='none')ruby.append(el('rt',c.reading));line.append(ruby);if(m!=='read'&&cfg().rubyMode==='none')line.append(document.createTextNode('（'+c.reading+'）'));face.append(line);if(m!=='read')face.append(el('span',`${c.readingType==='音'?'音読み':'訓読み'}：${c.targetReading}`,'n2-context'));if(m!=='meaning')face.append(el('span',nbMeaning(c.meaning),'n2-context'));const e=n2Entries.get(c.kanji);if(m==='read'&&e){face.append(el('span','音：'+(e.onReadings.join('・')||'—')+' ／ 訓：'+(e.kunReadings.join('・')||'—'),'n2-context'))}}
  else if(v.context)face.append(el('span',v.context,'n2-context'));face.append(el('small',flipped?'':'タップして 答えを見る','n2-side'));return face;}
 const frontFace=makeFace(false),backFace=makeFace(true);card.append(frontFace,backFace);
 function renderCard(animate){frontFace.classList.toggle('n2-concealed',cur.flipped);backFace.classList.toggle('n2-concealed',!cur.flipped);frontFace.setAttribute('aria-hidden',String(cur.flipped));backFace.setAttribute('aria-hidden',String(!cur.flipped));card.setAttribute('aria-label',cur.flipped?'答え。タップして おもてへ':'問題。タップして 答えを見る');if(animate&&cfg().animation){card.classList.remove('n2-turn');void card.offsetWidth;card.classList.add('n2-turn')};hint.textContent=cur.hintVisible?'ヒントを とじる':'ヒント';hint.hidden=cur.flipped;hint.disabled=cur.flipped;hintText.hidden=!cur.hintVisible;hintText.classList.toggle('n2-concealed',cur.flipped);hintText.setAttribute('aria-hidden',String(cur.flipped||!cur.hintVisible));hintText.textContent=v.hint;speech.disabled=!cur.flipped&&m==='read';rating.hidden=!cur.flipped;status.textContent=cur.flipped?'思い出せたかな？':'';}
 renderCard(false);save();runNotebookClock(s);}
function n2Rate(outcome){const s=n2Active();if(!s||!s.current?.flipped||s.current.outcome||!['known','again'].includes(outcome))return;pauseNotebookClock(false);const id=s.keys[s.index],mode=s.modes[s.index],r=n2Records()[n2RecordKey(id,mode)] ||= {cardId:id,mode,known:0,again:0,knownDays:0,lastKnownDay:null,hints:0};const day=masteryDay();r[outcome]++;if(outcome==='known'){if(r.lastKnownDay!==day){r.knownDays++;r.lastKnownDay=day}}else{r.knownDays=0;r.lastKnownDay=null}if(s.current.hintUsed)r.hints++;r.latest=outcome;r.last=new Date().toISOString();s.current.outcome=outcome;s.results.push({key:id,mode,outcome,hint:!!s.current.hintUsed});s.index++;s.current=null;save();if(s.index>=s.keys.length)return n2Finish();if(s.preferences.mode==='time'&&!s.timeAcknowledged&&s.elapsedMs>=s.preferences.minutes*60000)return n2TimePrompt();n2Question()}
function n2TimePrompt(){const s=n2Active();if(!s)return n2Open();const {left,right}=notebookPanel(1,review,n2TimePrompt);notebookHeading(1,left);left.append(el('h3',s.preferences.minutes+'分 勉強できたね！'));right.append(el('p','もう少し つづける？'),btn('つづける',()=>{s.timeAcknowledged=true;save();n2Question()},'primary'),btn('おわる',()=>n2Finish()))}
function n2Finish(interrupted=false,render=true){const s=n2Active();if(!s)return n2Open();pauseNotebookClock();const d=notebookData(),r={id:s.id,note:n2Id,preferences:s.preferences,started:s.started,ended:new Date().toISOString(),elapsedMs:s.elapsedMs,keys:s.keys,results:s.results,interrupted};if(!d.sessions.some(x=>x.id===r.id)){d.sessions.push(r);const totals=d.note02Totals ||= {sessions:0,elapsedMs:0};totals.sessions++;totals.elapsedMs+=r.elapsedMs||0}if(d.sessions.length>300)d.sessions=d.sessions.slice(-300);delete d.activeSessions[n2Id];save();if(render)n2Result(r)}
function n2Result(r){const {left,right}=notebookPanel(1,review,()=>n2Result(r));app.querySelector('.nb-clock').textContent=nbClockText(r.elapsedMs);notebookHeading(1,left);left.append(el('h3','よく がんばったね！'),el('strong',r.results.length+'枚','nb-amount'),el('p',notebookTime(r.elapsedMs)));const retry=r.results.filter(x=>x.outcome==='again'),known=r.results.filter(x=>x.outcome==='known');for(const [label,rows,cls] of [['おぼえた！',known,'n2-known-result'],['もう一度',retry,'n2-again-result']]){const section=el('div',undefined,'n2-result '+cls);section.append(el('strong',label+'：'+rows.length+'枚'),el('p',rows.slice(0,20).map(x=>n2Cards.get(x.key)?.word).filter(Boolean).join('・')+(rows.length>20?' ほか':'')));right.append(section)}const replay=rows=>n2Start(rows.map(x=>({c:n2Cards.get(x.key),mode:x.mode})).filter(x=>x.c),r.preferences);if(retry.length)right.append(btn('もう一度のカードを 勉強する',()=>replay(retry),'primary'));const same=btn('同じカードを もう一度',()=>replay(r.results));same.disabled=!r.results.length;right.append(same,btn('つぎのカードへ',()=>n2Open({exclude:r.results.map(x=>x.key)})),btn('もどる',review))}
function n2History(){const stats=Object.values(n2Records()).filter(r=>n2Cards.has(r.cardId)),seen=new Set(stats.map(r=>n2Cards.get(r.cardId).kanji)),d=notebookData(),sessions=d.sessions.filter(s=>s.note===n2Id),totals=d.note02Totals||{sessions:sessions.length,elapsedMs:sessions.reduce((n,s)=>n+(s.elapsedMs||0),0)},sec=el('section',undefined,'mastery-summary n2-history');sec.append(el('h2','NOTE 02　カード学習の記録'),el('p','学習した漢字：'+seen.size+'字　学習回数：'+totals.sessions+'回'),el('p','累計学習時間：'+notebookTime(totals.elapsedMs)));for(const g of [1,2,3]){const count=[...seen].filter(k=>n2Entries.get(k)?.grade===g).length;const p=el('progress');p.max=[80,160,200][g-1];p.value=count;sec.append(el('p',g+'年生：'+count+' / '+p.max+'字'),p)}const detail=el('details');detail.append(el('summary','カード別の 自己評価'));const wrap=el('div',undefined,'tablewrap'),table=el('table',undefined,'recordtable'),head=el('tr');for(const t of ['漢字','ことば・読み','学び方','おぼえた','もう一度','ヒント','最新評価'])head.append(el('th',t));table.append(head);for(const r of stats){const c=n2Cards.get(r.cardId),row=el('tr');for(const v of [c.kanji,c.word+'（'+c.reading+'）',n2Modes.find(([m])=>m===r.mode)?.[1]||r.mode,r.known,r.again,r.hints,r.latest==='known'?'おぼえた':'もう一度'])row.append(el('td',String(v)));table.append(row)}wrap.append(table);detail.append(wrap);sec.append(detail);return sec}

// STEP 08 – NOTE 03: one face-up matching game, independent records.
const n3Id='note03',n3Sizes={easy:2,normal:4,hard:6};
const n3Words=new Map((window.NOTE03_DATA?.words||[]).map(w=>[w.id,w]));
const n3Sets=window.NOTE03_DATA?.sets||[],n3Compare=new Set(window.NOTE03_DATA?.comparisonWords||[]);
function n3Pref(){return notebookPref(n3Id)}
function n3Pool(p=n3Pref()){const learned=n2Learned(),custom=cfg().custom;return [...n3Words.values()].filter(w=>[...w.word].every(c=>p.scope==='all'||learned.has(c))&&(!custom||[...w.word].some(c=>custom.includes(c))))}
function n3Compatible(a,b){return [...a.word].every(c=>[...b.word].every(d=>c!==d&&!n3Compare.has(c+d)&&!n3Compare.has(d+c)))}
function n3Valid(ids,size){if(!Array.isArray(ids)||ids.length!==size||new Set(ids).size!==size)return false;const ws=ids.map(id=>n3Words.get(id));return ws.every((w,i)=>w&&[...w.word].length===2&&w.word[0]!==w.word[1]&&!n3Compare.has(w.word[1]+w.word[0])&&ws.slice(0,i).every(v=>n3Compatible(w,v)))}
function n3Select(p,avoid=[]){
 const d=notebookData(),pool=n3Pool(p),size=n3Sizes[p.difficulty],sig=ids=>[...ids].sort().join('|'),old=sig(avoid),allowed=new Set(pool.map(w=>w.id));
 const history=d.note03Exposure||{},records=d.records[n3Id]||{},recent=d.note03Recent||[];
 const score=id=>{const r=records[id]||{},h=history[id]||{};return Math.max(h.count||0,(r.independent||0)+(r.retry||0)+(r.hint||0))*10+(recent.includes(id)?8:0)+(avoid.includes(id)?12:0)};
 const bag=shuffled(pool).filter(w=>w.word[0]!==w.word[1]&&!n3Compare.has(w.word[1]+w.word[0])).sort((a,b)=>score(a.id)-score(b.id));
 if(bag.length<size)return null;
 let best=null,bestScore=Infinity;const consider=ids=>{if(sig(ids)===old||!n3Valid(ids,size))return;const v=ids.reduce((n,id)=>n+score(id),0);if(v<bestScore){best=[...ids];bestScore=v}};
 for(const set of shuffled(n3Sets.filter(s=>s.difficulty===p.difficulty&&s.wordIds.every(id=>allowed.has(id)))))consider(set.wordIds);
 // Search with least-seen words as anchors, even when a prefabricated deck exists.
 // Compatibility is checked against the same audit vocabulary as the approved decks.
 let total=0;const budget=90000;
 for(const anchor of bag){if(total>=budget||bestScore===0)break;if(score(anchor.id)*size>bestScore&&score(anchor.id)>=bestScore)break;const rest=bag.filter(w=>w!==anchor&&n3Compatible(anchor,w));let steps=0;
  function search(start,chosen,cost){if(++steps>1800||++total>budget)return;if(chosen.length===size){consider(chosen.map(w=>w.id));return}if(cost>=bestScore)return;for(let j=start;j<=rest.length-(size-chosen.length);j++){if(steps>1800||total>budget)break;const w=rest[j],next=cost+score(w.id);if(next>=bestScore)break;if(chosen.every(v=>n3Compatible(w,v)))search(j+1,[...chosen,w],next)}}
  search(0,[anchor],score(anchor.id));
 }
 if(best)return best;
 // If the only compatible set is the current one, preserve the chosen scope.
 return avoid.every(id=>allowed.has(id))&&n3Valid(avoid,size)?[...avoid]:null;
}
function n3Active(){const s=notebookData().activeSessions[n3Id];if(!s||!n3Valid(s.keys,n3Sizes[s.preferences?.difficulty])||!Array.isArray(s.cards)||!Array.isArray(s.results)||!Array.isArray(s.used)||!Array.isArray(s.hints)||!Array.isArray(s.retries)||!Array.isArray(s.unmatched))return null;const target=s.keys.flatMap(id=>[...n3Words.get(id).word]).sort().join('');if([...s.cards].sort().join('')!==target||s.cards.length!==target.length||new Set(s.used).size!==s.used.length||s.used.some(i=>!Number.isInteger(i)||i<0||i>=s.cards.length)||s.results.length*2!==s.used.length||s.index!==s.results.length||new Set(s.results.map(r=>r.key)).size!==s.results.length||s.results.some(r=>!s.keys.includes(r.key)||![...n3Words.get(r.key).word].every(c=>s.used.includes(s.cards.indexOf(c)))))return null;if(s.selected!==-1&&(!Number.isInteger(s.selected)||s.selected<0||s.selected>=s.cards.length||s.used.includes(s.selected)))s.selected=-1;return s}
function n3Open(opts={},animate=true){const p=n3Pref(),s=n3Active(),pool=n3Pool(p),ids=n3Select(p,s?.keys||[]),{left,right,panel}=notebookPanel(2,review,()=>n3Open(opts,false),animate);panel.classList.add('n3-setup');notebookHeading(2,left);left.append(el('p','漢字を 2つ えらんで、ことばを 作ろう。','nb-desc'),el('strong',n3Sizes[p.difficulty]*2+'枚のカード','nb-amount'),el('p',n3Sizes[p.difficulty]+'つの じゅく語','nb-desc'));const mini=el('div',undefined,'n3-mini');for(const c of ['青','花','空','火'])mini.append(el('span',c));left.append(mini);if(s)left.append(btn(s.index===s.keys.length?'前回の結果を見る':'つづきから（'+s.index+' / '+s.keys.length+'）',n3Game,'primary'));
 const detail=el('details',undefined,'nb-details');detail.open=!!opts.expanded;detail.append(el('summary','くわしいせってい'));const change=(k,v)=>{p[k]=v;save();n3Open({expanded:true},false)};nbOptions(detail,'カードの数',[['easy','4枚'],['normal','8枚'],['hard','12枚']],p.difficulty,v=>change('difficulty',v));nbOptions(detail,'勉強する漢字',[['learned','学んだ漢字'],['all','すべての漢字']],p.scope,v=>change('scope',v));right.append(el('p','勉強できる じゅく語：'+pool.length+'語','nb-desc'));const start=btn(s?'新しく はじめる':'はじめる ▶',()=>{if(s&&s.index<s.keys.length&&!confirm('前回の学習を おわりにして、新しく はじめますか？'))return;if(s&&s.index<s.keys.length)n3Archive(s,true);n3Start(ids,p,s?.cards||[])},'primary');start.disabled=!ids;right.append(start,detail);if(!ids){detail.open=true;right.append(el('p','この設定では カードの組み合わせが まだないよ。カードの数や 勉強する漢字を 変えてね。','nb-desc'))}right.append(btn('もどる',review));}
function n3Start(ids,p,oldCards=[]){if(!n3Valid(ids,n3Sizes[p.difficulty]))return n3Open();let cards=shuffled(ids.flatMap(id=>[...n3Words.get(id).word]));if(cards.join('')===oldCards.join(''))cards.push(cards.shift());const s={id:Date.now()+'-n3-'+Math.random().toString(36).slice(2),note:n3Id,preferences:{...p},keys:[...ids],cards,index:0,selected:-1,used:[],results:[],hints:[],retries:[],unmatched:[],mistakes:0,message:'',hintText:'',meaningId:null,elapsedMs:0,started:new Date().toISOString(),current:null};const d=notebookData();d.activeSessions[n3Id]=s;const exposure=d.note03Exposure||={};for(const id of ids){const e=exposure[id]||={count:0};e.count++;e.last=new Date().toISOString()}d.note03Recent=[...ids,...(d.note03Recent||[]).filter(id=>!ids.includes(id))].slice(0,24);save();n3Game()}
function n3Archive(s,interrupted=false){pauseNotebookClock(false);const d=notebookData();if(s.archived||d.sessions.some(r=>r.id===s.id))return;s.archived=true;const r={id:s.id,note:n3Id,preferences:{...s.preferences},started:s.started,ended:new Date().toISOString(),elapsedMs:s.elapsedMs,keys:[...s.keys],results:s.results.map(r=>({...r})),mistakes:s.mistakes,unmatched:[...s.unmatched],interrupted};d.sessions.push(r);if(d.sessions.length>300)d.sessions=d.sessions.slice(-300);const t=d.note03Totals ||= {sessions:0,clears:0,elapsedMs:0,mistakes:0};t.sessions++;if(!interrupted)t.clears++;t.elapsedMs+=s.elapsedMs||0;t.mistakes+=s.mistakes;save()}
function n3Record(s,id){const d=notebookData(),records=d.records[n3Id] ||= {},r=records[id] ||= {wordId:id,independent:0,retry:0,hint:0};const outcome=s.hints.includes(id)?'hint':s.retries.includes(id)?'retry':'independent';r[outcome]++;r.last=new Date().toISOString();s.results.push({key:id,outcome});s.index=s.results.length;awardDailyStars('review','compound:'+id);}
function n3Game(){const s=n3Active();if(!s)return n3Open();const {left,right,panel}=notebookPanel(2,review,n3Game);panel.classList.add('n3-game','nb-question');panel.dataset.note=n3Id;panel.dataset.count=String(s.cards.length);const progress=el('p',undefined,'nb-progress'),bar=el('progress');bar.max=s.keys.length;bar.setAttribute('aria-label','できた じゅく語');const completed=el('div',undefined,'n3-completed');completed.dataset.count=String(s.keys.length);left.append(progress,bar,completed);const meaning=el('p',undefined,'n3-meaning');meaning.setAttribute('aria-live','polite');left.append(meaning);
 const grid=el('div',undefined,'n3-grid');grid.dataset.count=String(s.cards.length);const status=el('p',undefined,'n3-status');status.setAttribute('aria-live','polite');const controls=el('div',undefined,'n3-controls');right.append(grid,status,controls);const cards=s.cards.map((c,i)=>{const b=btn(c,()=>choose(i),'nb-card n3-card');b.dataset.silent='1';b.setAttribute('aria-label',c);grid.append(b);return b});
 function draw(){const done=s.index===s.keys.length;progress.textContent=s.index+' / '+s.keys.length;bar.value=s.index;cards.forEach((b,i)=>{const used=s.used.includes(i);b.classList.toggle('n3-used',used);b.disabled=used||done;b.setAttribute('aria-pressed',String(s.selected===i));b.classList.toggle('n3-selected',s.selected===i)});completed.replaceChildren();for(let i=0;i<s.keys.length;i++){const r=s.results[i],slot=el('div',undefined,'n3-word'+(r?' n3-word-filled':''));if(r){const w=n3Words.get(r.key),text=btn('',()=>{s.meaningId=s.meaningId===w.id?null:w.id;save();draw()},'n3-word-text');text.append(el('strong',w.word),el('span',w.reading));text.setAttribute('aria-label',w.word+' の意味');slot.append(text,nbSpeaker(w.word+' の読み',()=>notebookSpeak(w.reading,status)));}else slot.append(el('span','―'));completed.append(slot)}meaning.textContent=s.meaningId?nbMeaning(n3Words.get(s.meaningId)?.meaning||''):'';status.textContent=done?'全部 できたね！':s.selected>=0?'つぎの 漢字は？':s.hintText||s.message||'漢字を 2つ えらぼう。';controls.replaceChildren();if(done){const next=btn('つぎのカードへ',()=>{const ids=n3Select(s.preferences,s.keys);if(ids&&[...ids].sort().join('|')!==[...s.keys].sort().join('|'))n3Start(ids,s.preferences,s.cards);else{status.textContent='この範囲では 新しいセットが ないよ。設定を 変えてね。'}},'primary');controls.append(next,btn('もう一度',()=>n3Start(s.keys,s.preferences,s.cards)),btn('おわる',review))}else{controls.append(btn('ヒント',()=>{const id=s.keys.find(k=>!s.results.some(r=>r.key===k)&&(s.selected<0||n3Words.get(k).word.includes(s.cards[s.selected])))||s.keys.find(k=>!s.results.some(r=>r.key===k));if(!id)return;const w=n3Words.get(id);if(!s.hints.includes(id))s.hints.push(id);s.selected=-1;s.hintText='「'+w.reading+'」を 作ってみよう。';s.message='';playCue('hint');save();draw()}),btn('あとで つづける',review))}}
 function choose(i){if(s.used.includes(i)||s.index===s.keys.length)return;if(s.selected===i){s.selected=-1;s.message='';save();draw();return}if(s.selected<0){s.selected=i;s.message='';playCue('select');save();draw();return}const first=s.selected,pair=s.cards[first]+s.cards[i],id=s.keys.find(k=>n3Words.get(k).word===pair&&!s.results.some(r=>r.key===k));s.selected=-1;s.hintText='';if(id){s.used.push(first,i);n3Record(s,id);s.message='「'+pair+'」が できたね！';s.meaningId=null;const done=s.index===s.keys.length;playCue(done?['correct','clear']:'correct');if(done)n3Archive(s);save();draw();if(cfg().sound&&cfg().volume)notebookSpeak(n3Words.get(id).reading,status,true);if(cfg().animation){const w=completed.children[s.index-1];w?.classList.add('n3-just-matched')}}else{s.mistakes++;for(const k of s.keys)if(!s.results.some(r=>r.key===k)&&[...n3Words.get(k).word].some(c=>c===s.cards[first]||c===s.cards[i])&&!s.retries.includes(k))s.retries.push(k);if(!s.unmatched.includes(pair))s.unmatched.push(pair);s.message='ほかの 組み合わせを さがそう。';playCue('wrong');save();draw()}}
 draw();if(s.index<s.keys.length)runNotebookClock(s);else if(!s.archived)n3Archive(s);}
function n3History(){const d=notebookData(),records=Object.values(d.records[n3Id]||{}).filter(r=>n3Words.has(r.wordId)),t=d.note03Totals||{sessions:0,clears:0,elapsedMs:0,mistakes:0},sec=el('section',undefined,'mastery-summary');sec.append(el('h2','NOTE 03　じゅく語の記録'),el('p','学習した熟語：'+records.length+'語　クリア：'+t.clears+'回　学習回数：'+t.sessions+'回'),el('p','累計学習時間：'+notebookTime(t.elapsedMs)+'　組み合わせの再挑戦：'+t.mistakes+'回'));const detail=el('details');detail.append(el('summary','熟語別の 学習状況'));const wrap=el('div',undefined,'tablewrap'),table=el('table',undefined,'recordtable'),head=el('tr');for(const v of ['熟語・読み','一人でできた','再挑戦','ヒント'])head.append(el('th',v));table.append(head);for(const r of records){const w=n3Words.get(r.wordId),tr=el('tr');for(const v of [w.word+'（'+w.reading+'）',r.independent,r.retry,r.hint])tr.append(el('td',String(v)));table.append(tr)}wrap.append(table);detail.append(wrap);sec.append(detail);const pairs=[...new Set(d.sessions.filter(s=>s.note===n3Id).flatMap(s=>s.unmatched||[]))];if(pairs.length){const audit=el('details');audit.append(el('summary','先生用：選んだほかの組み合わせ'),el('p',pairs.join('・')));sec.append(audit)}return sec;}

// STEP 09: independent kanji component puzzle notebook.
const n4Id='note04',n4Data=window.NOTE04_DATA,n4Puzzles=new Map(n4Data.puzzles.map(q=>[q.id,q])),n4Extras={easy:0,normal:2,hard:4};
function n4Pool(p=notebookPref(n4Id)){const learned=n2Learned(),custom=cfg().custom;return [...n4Puzzles.values()].filter(q=>(p.scope==='all'||learned.has(q.kanji))&&(!custom||custom.includes(q.kanji)))}
function n4Choices(q,d){return shuffled([...q.parts,...q.distractors.slice(0,n4Extras[d])])}
function n4Active(){const s=notebookData().activeSessions[n4Id];if(!s||!Array.isArray(s.keys)||!s.keys.length||new Set(s.keys).size!==s.keys.length||!s.keys.every(k=>n4Puzzles.has(k))||!Array.isArray(s.results)||!Number.isInteger(s.index)||s.index<0||s.index>s.keys.length||!(s.preferences?.difficulty in n4Extras))return null;if(s.results.length!==s.index+(s.current?.outcome?1:0)||s.results.some((r,i)=>r.key!==s.keys[i]))return null;if(s.current){const q=n4Puzzles.get(s.keys[s.index]),c=s.current;if(!q||!Array.isArray(c.cards)||!Array.isArray(c.placed)||c.placed.length!==q.parts.length||c.cards.slice().sort().join('|')!==[...q.parts,...q.distractors.slice(0,n4Extras[s.preferences.difficulty])].sort().join('|'))return null;const used=c.placed.filter(i=>i!==null);if(new Set(used).size!==used.length||c.placed.some((i,j)=>i!==null&&(!Number.isInteger(i)||c.cards[i]!==q.parts[j])))return null;}return s}
function n4Open(opts={},animate=true){const p=notebookPref(n4Id),s=n4Active(),pool=n4Pool(p).filter(q=>!(opts.exclude||[]).includes(q.id));const {left,right,panel}=notebookPanel(3,review,()=>n4Open(opts,false),animate);panel.classList.add('n4-setup');notebookHeading(3,left);left.append(el('p','パーツを つなげて 漢字を 作ろう。','nb-desc'),el('strong',pool.length+'問','nb-amount'));const mini=el('div',undefined,'n4-mini');for(const c of ['日','＋','月','→','明'])mini.append(el('span',c));left.append(mini);if(s)left.append(btn('つづきから（'+s.index+' / '+s.keys.length+'問）',n4Resume,'primary'));const change=(k,v,expanded=false)=>{p[k]=v;save();n4Open({...opts,expanded},false)};nbOptions(right,'どのくらい 勉強する？',[[3,'3問'],[5,'5問'],[0,'全問']],p.mode==='count'?p.count:-1,v=>{p.mode='count';change('count',v)});const detail=el('details',undefined,'nb-details');detail.open=!!opts.expanded;detail.append(el('summary','くわしいせってい'));nbOptions(detail,'勉強する漢字',[['learned','学んだ漢字'],['all','すべての漢字']],p.scope,v=>change('scope',v,true));nbOptions(detail,'時間を目安にする',[[3,'短い 3分'],[5,'ふつう 5分'],[10,'長い 10分']],p.mode==='time'?p.minutes:-1,v=>{p.mode='time';change('minutes',v,true)});detail.append(el('p','時間は 目安です。','nb-desc'));right.append(detail);right.append(el('p',pool.length?(p.mode==='time'?p.minutes+'分を目安に':Math.min(pool.length,p.count||pool.length)+'問に チャレンジ'):'問題が まだないよ。勉強する漢字を 変えてね。','nb-desc'));const start=btn(s?'はじめから':'はじめる ▶',()=>{if(s&&!confirm('前回の学習を おわりにして、新しく はじめますか？'))return;if(s)n4Finish(true,false);n4Start(shuffled(pool).slice(0,p.mode==='time'||!p.count?pool.length:p.count).map(q=>q.id),p)},'primary');start.disabled=!pool.length;right.append(start);if(!pool.length&&opts.exclude?.length)right.append(btn('出題範囲を もどす',()=>n4Open({},false)));}
function n4Start(keys,p){if(!keys.length||new Set(keys).size!==keys.length||!keys.every(k=>n4Puzzles.has(k)))return;const s={id:Date.now()+'-n4-'+Math.random().toString(36).slice(2),note:n4Id,keys:[...keys],preferences:{...p,difficulty:'normal'},index:0,current:null,results:[],elapsedMs:0,started:new Date().toISOString(),timeAcknowledged:false};notebookData().activeSessions[n4Id]=s;save();n4Question()}
function n4Resume(){const s=n4Active();if(!s)return n4Open();if(s.index>=s.keys.length)return n4Finish();if(s.preferences.mode==='time'&&!s.timeAcknowledged&&s.elapsedMs>=s.preferences.minutes*60000&&!s.current)return n4TimePrompt();n4Question()}
function n4Resolve(s,outcome){const c=s.current;if(c.outcome)return;tickNotebookClock();c.outcome=outcome;const id=s.keys[s.index],r=(notebookData().records[n4Id]||={})[id]||={puzzleId:id,independent:0,retry:0,hint:0,answer:0,skip:0};r[outcome]++;r.last=new Date().toISOString();s.results.push({key:id,outcome,wrong:c.wrong,hint:!!c.hintUsed});if(['independent','retry','hint'].includes(outcome))awardDailyStars('review','parts:'+id);pauseNotebookClock(false);save()}
function n4Next(){const s=n4Active();if(!s?.current?.outcome)return;s.index++;s.current=null;s.preferences.difficulty='normal';save();n4Resume()}
function n4TimePrompt(){const s=n4Active();if(!s)return n4Open();const {left,right}=notebookPanel(3,review,n4TimePrompt);notebookHeading(3,left);left.append(el('h3',s.preferences.minutes+'分 勉強できたね！'));right.append(el('p','もう少し つづける？'),btn('つづける',()=>{s.timeAcknowledged=true;save();n4Question()},'primary'),btn('おわる',()=>n4Finish()))}
function n4Finish(interrupted=false,render=true){const s=n4Active();if(!s)return;if(interrupted&&s.current&&!s.current.outcome&&(s.current.wrong||s.current.hintUsed||s.current.placed.some(i=>i!==null)))n4Resolve(s,'skip');pauseNotebookClock(false);const d=notebookData(),r={id:s.id,note:n4Id,preferences:{...s.preferences},started:s.started,ended:new Date().toISOString(),elapsedMs:s.elapsedMs,keys:[...s.keys],results:s.results.map(x=>({...x})),interrupted};if(!d.sessions.some(x=>x.id===r.id)){d.sessions.push(r);const t=d.note04Totals||={sessions:0,elapsedMs:0};t.sessions++;t.elapsedMs+=r.elapsedMs||0}if(d.sessions.length>300)d.sessions=d.sessions.slice(-300);delete d.activeSessions[n4Id];save();if(render)n4Result(r)}
function n4Result(r){const {left,right,panel}=notebookPanel(3,review,()=>n4Result(r));panel.classList.add('n4-result');app.querySelector('.nb-clock').textContent=nbClockText(r.elapsedMs);notebookHeading(3,left);left.append(el('h3','よく がんばったね！'),el('strong',r.results.filter(x=>['independent','retry','hint'].includes(x.outcome)).length+'字','nb-amount'),el('p',notebookTime(r.elapsedMs)));const list=el('div',undefined,'n4-result-list');for(const x of r.results){const q=n4Puzzles.get(x.key);if(q&&['independent','retry','hint'].includes(x.outcome))list.append(el('span',q.kanji))}left.append(list);for(const [k,v] of Object.entries({independent:'一人で できた',retry:'もう一度で できた',hint:'ヒントで できた',answer:'答えを 見た',skip:'これから チャレンジ'}))right.append(el('p',v+'：'+r.results.filter(x=>x.outcome===k).length+'問','nb-result-line'));const ids=r.results.map(x=>x.key),again=btn('もう一度',()=>n4Start(shuffled(ids),r.preferences),'primary');again.disabled=!ids.length;right.append(again,btn('つぎの問題へ',()=>n4Open({exclude:ids},false)),btn('もどる',review))}
function n4PartLabel(c){return c==='辶'?'しんにょう':n4Data.rules.componentLabels[c]||''}
function n4Glyph(c,slot=false){const t=el('span',c==='辶'?undefined:c,'n4-glyph');if(c==='辶'){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('aria-label','一点しんにょう');svg.setAttribute('class','n4-shinnyou');for(const d of ['M21 12 L35 24','M13 41 L33 41 L24 59 Q37 65 24 76','M12 88 Q25 75 37 80 Q63 91 91 88']){const path=document.createElementNS(ns,'path');path.setAttribute('d',d);path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','7');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path)}t.append(svg)}if(c==='囗')t.classList.add('n4-outer-square');if(c==='口')t.classList.add('n4-inner-square');if(slot)t.setAttribute('aria-hidden','true');return t}
function n4Question(){const s=n4Active();if(!s)return n4Open();if(s.index>=s.keys.length)return n4Finish();const q=n4Puzzles.get(s.keys[s.index]),c=s.current||=( {cards:n4Choices(q,s.preferences.difficulty),placed:q.parts.map(()=>null),active:0,wrong:0,hintUsed:false,hintStage:0,message:'',outcome:null});const {left,right,panel}=notebookPanel(3,review,n4Question);panel.classList.add('n4-question','nb-question');panel.dataset.note=n4Id;panel.dataset.layout=q.layout;notebookHeading(3,left);left.append(el('strong',(s.index+1)+' / '+s.keys.length+'問','nb-progress'));const progress=el('progress');progress.max=s.keys.length;progress.value=s.index+(c.outcome?1:0);left.append(progress,el('p',notebookTime(s.elapsedMs),'nb-elapsed'),el('p','漢字を 作ろう。','nb-desc'));const read=el('div',undefined,'n4-reading'),readText=el('strong',q.reading);const status=el('p',undefined,'n4-status');status.setAttribute('aria-live','polite');read.append(readText,nbSpeaker('ことばの読みを聞く',()=>notebookSpeak(q.reading,status)));left.append(read);const word=el('p',q.maskedExample,'n4-example');word.hidden=q.maskedExample==='□';left.append(word,el('p',nbMeaning(q.meaning,q.kanji),'n4-meaning'));const hintText=el('p',undefined,'n4-hint-text');
 const board=el('div',undefined,'n4-board');board.dataset.layout=q.layout;board.setAttribute('aria-label','漢字の完成わく');const grid=el('div',undefined,'n4-choices');grid.dataset.count=String(c.cards.length);const controls=el('div',undefined,'n4-controls');const next=el('div',undefined,'n4-next');const task=el('div',undefined,'n4-flat-task');task.append(board,grid);right.append(task,status,controls,next,hintText);let moving=null;
 const slots=q.slots.map((sl,i)=>{const b=btn('',()=>{if(c.outcome||c.placed[i]!==null)return;c.active=i;c.hintStage=0;c.message='';save();draw()},'n4-slot');b.dataset.slot=String(i);b.dataset.silent='1';b.style.left=sl.rect[0]*100+'%';b.style.top=sl.rect[1]*100+'%';b.style.width=sl.rect[2]*100+'%';b.style.height=sl.rect[3]*100+'%';b.style.zIndex=String(sl.layer+1);b.setAttribute('aria-label',sl.position+'の わく');board.append(b);return b});const final=el('div',undefined,'n4-final');final.hidden=true;board.append(final);
 function active(){if(c.placed[c.active]!==null)c.active=c.placed.indexOf(null);return c.active}
 function draw(){const done=!!c.outcome,idx=active();progress.value=s.index+(done?1:0);word.textContent=done&&c.outcome!=='skip'?q.exampleWord:q.maskedExample;slots.forEach((b,i)=>{const placed=c.placed[i]!==null;b.hidden=done;b.classList.toggle('n4-filled',placed);b.classList.toggle('n4-active',i===idx&&!done);b.setAttribute('aria-pressed',String(i===idx&&!done));b.disabled=placed||done;b.replaceChildren();if(placed)b.append(n4Glyph(c.cards[c.placed[i]],true));else{b.append(el('span',q.slots[i].position,'n4-position'));if(i===idx&&c.hintStage===1)b.append(n4Glyph(q.parts[i],true));else b.append(el('span','？','n4-questionmark'))}});final.hidden=!done||c.outcome==='skip';if(done&&c.outcome!=='skip')final.textContent=q.kanji;board.classList.toggle('n4-skipped',c.outcome==='skip');if(c.outcome==='skip')final.hidden=false,final.textContent='—';cards.forEach((b,i)=>{const used=c.placed.includes(i);b.disabled=used||done;b.classList.toggle('n4-used',used);b.classList.toggle('n4-highlight',!done&&c.hintStage>=2&&!used&&c.cards[i]===q.parts[idx])});hintText.textContent=!done&&c.hintStage?'ヒント：'+(q.parts[idx]==='辶'?'しんにょう':q.parts[idx]+(n4PartLabel(q.parts[idx])?'（'+n4PartLabel(q.parts[idx])+'）':'')):'';status.textContent=done?({answer:'漢字を おぼえよう。',skip:'あとで チャレンジしよう。'}[c.outcome]||'漢字が できたね！'):c.message||q.slots[idx].position+'の パーツを えらぼう。';controls.replaceChildren();next.replaceChildren();if(done){const b=btn(s.index+1===s.keys.length?'結果を見る':'つぎの問題へ',n4Next,'primary');next.append(b)}else{controls.append(btn('ヒント',()=>{const i=active();c.hintUsed=true;playCue('hint');if(c.hintStage<2){c.hintStage++;c.message='';save();draw()}else{const j=c.cards.findIndex((x,k)=>x===q.parts[i]&&!c.placed.includes(k));place(j,i,true)}}),btn('答えを見る',()=>{n4Resolve(s,'answer');draw()}));next.append(btn('あとで ふく習する',()=>{n4Resolve(s,'skip');draw()}))} }
 function place(i,j,auto=false){if(c.outcome||i<0||j<0||j>=q.parts.length||c.placed.includes(i)||c.placed[j]!==null)return;if(c.cards[i]!==q.parts[j]){c.wrong++;c.message='ほかの パーツを さがそう。';playCue('wrong');save();draw();return}c.placed[j]=i;c.active=c.placed.indexOf(null);c.hintStage=0;c.message='';if(auto)c.hintUsed=true;playCue('correct');if(c.active<0){n4Resolve(s,c.hintUsed?'hint':c.wrong?'retry':'independent');if(s.index+1===s.keys.length)playCue('clear');draw();if(cfg().animation)final.classList.add('n4-glow')}else{save();draw()}}
 function cleanup(){if(moving?.ghost)moving.ghost.remove();moving=null}
 function dropSlot(x,y){const found=q.slots.map((sl,i)=>({sl,i,r:slots[i].getBoundingClientRect()})).filter(a=>a.r.width&&x>=a.r.left&&x<=a.r.right&&y>=a.r.top&&y<=a.r.bottom).sort((a,b)=>b.sl.hitPriority-a.sl.hitPriority);return found[0]?.i??-1}
 const cards=c.cards.map((k,i)=>{const b=btn('',()=>{},'nb-card n4-card');b.dataset.silent='1';b.dataset.card=String(i);b.setAttribute('aria-label',k+(n4PartLabel(k)?' '+n4PartLabel(k):''));b.append(n4Glyph(k));if(n4PartLabel(k)&&(k==='囗'||k==='口'||k==='⺮'||k==='阝'))b.append(el('small',n4PartLabel(k)));b.addEventListener('pointerdown',e=>{if(b.disabled||e.button!==0||moving)return;moving={id:e.pointerId,i,x:e.clientX,y:e.clientY,ghost:null};b.setPointerCapture(e.pointerId)});b.addEventListener('pointermove',e=>{if(!moving||moving.id!==e.pointerId||moving.i!==i)return;if(!moving.ghost&&Math.hypot(e.clientX-moving.x,e.clientY-moving.y)>8){moving.ghost=el('div',undefined,'ghost n4-ghost');moving.ghost.append(n4Glyph(k));document.body.append(moving.ghost)}if(moving.ghost){moving.ghost.style.left=e.clientX+'px';moving.ghost.style.top=e.clientY+'px'}});b.addEventListener('pointerup',e=>{if(!moving||moving.id!==e.pointerId||moving.i!==i)return;const isDrag=!!moving.ghost,j=isDrag?dropSlot(e.clientX,e.clientY):active();cleanup();if(j>=0)place(i,j)});b.addEventListener('pointercancel',cleanup);b.addEventListener('lostpointercapture',cleanup);b.onclick=e=>{if(e.detail===0)place(i,active())};grid.append(b);return b});
 draw();save();if(!c.outcome)runNotebookClock(s);}
function n4History(){const d=notebookData(),records=Object.values(d.records[n4Id]||{}).filter(r=>n4Puzzles.has(r.puzzleId)),t=d.note04Totals||{sessions:0,elapsedMs:0},sec=el('section',undefined,'mastery-summary');sec.append(el('h2','NOTE 04　漢字パズルの記録'),el('p','学習した漢字：'+records.length+'字　学習回数：'+t.sessions+'回'),el('p','累計学習時間：'+notebookTime(t.elapsedMs)));const detail=el('details');detail.append(el('summary','漢字別の 学習状況'));const wrap=el('div',undefined,'tablewrap'),table=el('table',undefined,'recordtable'),head=el('tr');for(const v of ['漢字','一人でできた','再挑戦','ヒント','答え','あとで'])head.append(el('th',v));table.append(head);for(const r of records){const tr=el('tr');for(const v of [n4Puzzles.get(r.puzzleId).kanji,r.independent,r.retry,r.hint,r.answer,r.skip])tr.append(el('td',String(v)));table.append(tr)}wrap.append(table);detail.append(wrap);sec.append(detail);return sec}

// World Stories is separate from areaStageIds and the existing certificate plan.
const worldStoryPhases = [
 {map:'assets/maps/world-stories-phase1.webp',globes:'assets/globes/world-stories-phase1.webp',
  books:[['ws01','３びきの子ぶた',17,45],['ws02','赤ずきん',49,45],['ws03','大きなかぶ',82,45],['ws04','シンデレラ',17,93],['ws05','ジャックと豆の木',49,93],['ws06','ブレーメンのおんがくたい',83,93]]},
 {map:'assets/maps/world-stories-phase2.webp',globes:'assets/globes/world-stories-phase2.webp',
  books:[['ws07','みにくいアヒルの子',17,45],['ws08','かめとうさぎ',49,45],['ws09','フランダースの犬',83,45],['ws10','金の斧、銀の斧',27,93],['ws11','白雪姫',71,93]]}
];
const worldStoryUnlockVideo='assets/video/world-stories-unlock.mp4';
const worldStoryBookById=new Map(worldStoryPhases.flatMap((phase,index)=>phase.books.map(([id,name])=>[id,{id,name,phase:index}])));
const worldStoryPageLookup=new Map(stages.map(s=>[s.id,s]));
const worldStoryManifest=window.WORLD_STORY_BOOKS||{};
const worldStoryBookOf=stageId=>worldStoryBookById.get(stageId?.split('-')[0]);
function worldStoryPages(id){
 // A book publishes only when its complete ordered page manifest and data are present.
 const ids=worldStoryManifest[id];
 if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)return [];
 const pages=ids.map(sid=>worldStoryPageLookup.get(sid));
 return ids.every(sid=>sid.startsWith(id+'-'))&&pages.every(s=>s&&s.image&&s.storyRuby&&s.targets?.length)?pages:[];
}
let worldStoryTurnTimer=null, worldStoryOpening=false;
function worldStoryCancelTurn(){if(worldStoryTurnTimer!==null){clearTimeout(worldStoryTurnTimer);worldStoryTurnTimer=null}}
function worldStoryState(){
 const r=ensureGlobeState();
 if(!r.worldStories||typeof r.worldStories!=='object'||Array.isArray(r.worldStories))r.worldStories={};
 const w=r.worldStories;
 for(const key of ['pins','globes','pendingGlobes']){
  if(!Array.isArray(w[key]))w[key]=[];
 }
 return w;
}
function worldStoryJapaneseComplete(){
 const required=new Set(areaStageIds.story);
 const answers=new Set(state.earned), clears=new Set(state.cleared);
 return required.size===52&&[...required].every(id=>{
  const page=worldStoryPageLookup.get(id);
  return clears.has(id)&&page?.targets?.length&&page.targets.every(t=>answers.has(id+':'+t.wordId));
 });
}
function worldStoryStats(id,answers=new Set(state.earned),clears=new Set(state.cleared)){
 const rows=worldStoryPages(id).map((page,i)=>{
  const missing=page.targets.filter(t=>!answers.has(page.id+':'+t.wordId)).length;
  return {page,index:i+1,missing,cleared:clears.has(page.id)};
 });
 const total=rows.reduce((n,r)=>n+r.page.targets.length,0);
 const missing=rows.reduce((n,r)=>n+r.missing,0);
 return {rows,total,missing,complete:rows.length>0&&rows.every(r=>r.cleared&&!r.missing)};
}
function syncWorldStories(){
 const progress=worldStoryState();
 if((!progress.unlocked||progress.replayAfterJapaneseClear)&&worldStoryJapaneseComplete()){
  progress.unlocked=true;
  if(progress.replayAfterJapaneseClear){delete progress.replayAfterJapaneseClear;progress.introSeen=false;}
 }
 if(!progress.unlocked)return;
 const answers=new Set(state.earned),clears=new Set(state.cleared);
 for(const [id] of worldStoryBookById){
  if(!worldStoryStats(id,answers,clears).complete)continue;
  if(!progress.pins.includes(id))progress.pins.push(id);
  awardStoryStars(id);
 }
 for(const [index,phase] of worldStoryPhases.entries()){
  const key='phase'+(index+1);
  if(!progress.globes.includes(key)&&phase.books.every(([id])=>worldStoryStats(id,answers,clears).complete)){
   progress.globes.push(key);progress.pendingGlobes.push(key);
  }
 }
}
function worldStoryIntroPending(){
 const progress=worldStoryState();
 return !!progress.unlocked&&!progress.introSeen;
}
function worldStoryAttachEntrance(map){
 const progress=worldStoryState();
 if(!progress.unlocked)return;
 const enter=iconButton('世界の物語','adventure',()=>worldStoryMap(0),'world-story-entrance mapsettings');
 map.append(enter);
 if(progress.introSeen)return;
 if(pendingAreaGlobe('story'))return areaGlobeAward('story');
 progress.introSeen=true;save();
 if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){worldStoryMap(0);return}
 stopAudio();
 const overlay=el('section',undefined,'world-story-intro'), video=el('video');
 const skip=el('button','演出を とばす','world-story-skip');
 const finish=()=>{if(overlay.isConnected){video.pause();worldStoryMap(0)}};
 video.muted=true;video.defaultMuted=true;video.playsInline=true;video.preload='auto';video.src=worldStoryUnlockVideo;
 video.addEventListener('ended',finish,{once:true});video.addEventListener('error',finish,{once:true});
 skip.type='button';skip.onclick=finish;
 overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','世界の物語の解放演出');
 overlay.append(video,skip);
 if(!map.isConnected)return;
 app.replaceChildren(overlay);skip.focus();
 const playback=video.play();playback?.catch(()=>{skip.textContent='世界の物語へ すすむ'});
}
function worldStoryMap(phase=0){
 if(!worldStoryState().unlocked)return areaEntry('story');
 clear();document.body.classList.add('worldmap');
 const area=worldStoryPhases[phase],map=el('section',undefined,'worldcanvas world-story-map');
 const image=el('img',undefined,'worldbackground');image.src=area.map;image.alt='世界の物語 第'+(phase+1)+'期の地図';
 map.append(image);
 const top=el('div',undefined,'maphud world-story-hud');
 top.append(btn('← 日本の物語',()=>areaEntry('story'),'mapsettings'),el('h1','世界の物語 第'+(phase+1)+'期','areatitle'),
  btn(phase===0?'第2期 →':'← 第1期',()=>worldStoryMap(1-phase),'mapsettings'));
 map.append(top);
 for(const [id,name,x,y] of area.books){
  const ready=worldStoryPages(id).length>0,b=btn(name,()=>worldStoryCover(id),'world-story-title');
  b.style.left=x+'%';b.style.top=y+'%';b.append(el('small',ready?(worldStoryState().pins.includes(id)?'ピンズ かくとく':'本をひらく'):'じゅんび中'));
  map.append(b);
 }
 map.append(areaResetButton('world-stories',()=>worldStoryMap(phase)));
 app.append(map);
}
function worldStoryCover(id){
 if(!worldStoryState().unlocked)return areaEntry('story');
 const book=worldStoryBookById.get(id),pages=worldStoryPages(id);
 clear();
 const h=el('section',undefined,'hero world-story-cover');
 h.append(el('h1',book.name));
 if(!pages.length)h.append(el('p','じゅんび中です。'));
 else{
  const valid=pages.filter(s=>eligible(s).length);
  if(valid.length)h.append(btn('本を ひらく',()=>{worldStoryOpening=true;start(valid[0])},'primary'));
  else h.append(el('p','今の設定で出題できる問題がありません。'),btn('設定をひらく',()=>settings(()=>worldStoryCover(id))));
 }
 h.append(btn('世界の物語へ',()=>worldStoryMap(book.phase)));app.append(h);
}
function worldStoryOpenLearning(stageData,board){
 const book=worldStoryBookOf(stageData.id);
 if(!book)return;
 board.classList.add('world-story-book');
 if(worldStoryOpening){board.classList.add('world-story-opening');worldStoryOpening=false;}
}
function worldStoryPageCleared(page,board){
 const book=worldStoryBookOf(page.id);
 if(!book||worldStoryTurnTimer!==null||!worldStoryState().unlocked)return;
 studyRhythm.confirmStageClear();
 earnClear(page.id);save();resumeLearning=null;
 const pages=worldStoryPages(book.id),next=pages.slice(pages.indexOf(page)+1).find(s=>eligible(s).length);
 const fx=el('div',undefined,'world-story-turn');fx.setAttribute('aria-hidden','true');
 for(let i=0;i<5;i++){
  const arc=el('span',undefined,'world-story-trail');
  arc.style.setProperty('--arc',i);
  fx.append(arc);
 }
 for(let i=0;i<60;i++){
  const star=el('i',i%3===0?'✦':'·');
  star.style.setProperty('--x',(6+(i%30)*2.92)+'%');
  star.style.setProperty('--y',(38+11*Math.sin(i*.47)+(i<30?-9:12)+(i*7%9))+'%');
  star.style.setProperty('--d',((i%30)*9+(i<30?0:70))+'ms');
  star.style.setProperty('--s',(i%7===0?28:i%3===0?20:13)+'px');
  fx.append(star);
 }
 if(next)fx.append(el('span',undefined,'world-story-leaf'));
 board.append(fx);
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 worldStoryTurnTimer=setTimeout(()=>{
  worldStoryTurnTimer=null;if(!board.isConnected)return;
  if(next)start(next);else worldStoryBookEnd(book);
 },reduced?80:1360);
}
function worldStoryBookEnd(book){
 clear();const p=worldStoryStats(book.id),progress=worldStoryState();
 const h=el('section',undefined,'hero world-story-cover');
 h.append(el('h1','ワールドクリア！'),el('p',book.name));
 if(p.complete){
  h.append(el('p','すべてのページと問題を クリアしたよ！'));
  h.append(btn('ピンズを みる',()=>{medalPage=5+book.phase;medals()},'primary'));
 }else{
  h.append(el('p','ピンズを うけとるには、すべての問題に せいかいしよう。'),
   el('p','設定で学年と問題の数を「全部」にして、つぎのページに もういちど チャレンジしよう。'),
   btn('設定をひらく',()=>settings(()=>worldStoryBookEnd(book))));
  for(const row of p.rows.filter(r=>r.missing||!r.cleared))h.append(btn(row.index+'ページ　'+row.page.title+'（残り '+row.missing+'問）',()=>{
   const targets=eligible(row.page);
   if(!targets.length||(row.missing&&!targets.some(t=>!state.earned.includes(row.page.id+':'+t.wordId))))settings(()=>worldStoryBookEnd(book));
   else start(row.page);
  }));
 }
 const key='phase'+(book.phase+1);
 if(progress.pendingGlobes.includes(key))h.append(btn('スノードームを うけとる',()=>worldStoryGlobeAward(book.phase),'primary'));
 h.append(btn('世界の物語へ',()=>worldStoryMap(book.phase)));app.append(h);
}
function worldStoryGlobeAward(phase){
 const p=worldStoryState(),key='phase'+(phase+1);
 if(!p.globes.includes(key))return worldStoryMap(phase);
 clear();
 const h=el('section',undefined,'hero world-story-cover'), im=el('img',undefined,'world-story-reward-image');
 im.src=worldStoryPhases[phase].globes;im.alt='第'+(phase+1)+'期のスノードーム';
 h.append(el('h1','スノードーム ゲット！'),im,btn('展示を みる',()=>{
  p.pendingGlobes=p.pendingGlobes.filter(id=>id!==key);save();medalPage=worldStoryMedalPages().length+4;medals();
 },'primary'));app.append(h);
}
function worldStoryMedalPages(){
 if(!worldStoryState().unlocked)return [];
 const pages=['phase1'];
 if(worldStoryPhases[1].books.some(([id])=>worldStoryPages(id).length))pages.push('phase2');
 pages.push('globes');return pages;
}
function worldStoryMedalTitle(page){return page==='globes'?'世界の物語 スノードーム':'世界の物語 第'+page.slice(-1)+'期のピンズ'}
function worldStoryShelves(map,page){
 map.classList.add('world-story-medal-room');
 const grid=el('section',undefined,'world-story-shelf '+(page==='globes'?'globe-shelf':'')),progress=worldStoryState();
 if(page==='globes'){
  const phases=worldStoryMedalPages().includes('phase2')?[0,1]:[0];
  for(const phase of phases){
   const earned=progress.globes.includes('phase'+(phase+1));
   worldStoryShelfSlot(grid,'第'+(phase+1)+'期',earned,worldStoryPhases[phase].globes,()=>worldStoryRewardDetail(null,phase));
  }
 }else{
  const phase=Number(page.slice(-1))-1;
  for(const [id,name] of worldStoryPhases[phase].books){
   const earned=progress.pins.includes(id);
   worldStoryShelfSlot(grid,name,earned,'assets/badges/'+id+'.png',()=>worldStoryRewardDetail(id,phase));
  }
 }
 map.append(grid);
}
function worldStoryShelfSlot(grid,name,earned,src,open){
 const b=btn('',open,'world-story-slot'),art=el('span',undefined,'world-story-slot-art');
 if(earned){
  const im=el('img');im.src=src;im.alt='';im.addEventListener('error',()=>im.remove(),{once:true});art.append(im);
 }
 b.append(art,el('strong',name));
 b.setAttribute('aria-label',name+(earned?' 獲得ずみ':' 未獲得'));grid.append(b);
}
function worldStoryRewardDetail(id,phase){
 const p=worldStoryState(),key='phase'+(phase+1);
 const earned=id?p.pins.includes(id):p.globes.includes(key);
 clear();
 const h=el('section',undefined,'hero world-story-cover');
 h.append(el('h1',id?worldStoryBookById.get(id).name:'第'+(phase+1)+'期のスノードーム'));
 if(earned){
  const im=el('img',undefined,'world-story-reward-image');im.alt='獲得ずみ';im.src=id?'assets/badges/'+id+'.png':worldStoryPhases[phase].globes;h.append(im);
 }else if(id){
  const stats=worldStoryStats(id);
  h.append(el('p',stats.total?'正解した問題　'+(stats.total-stats.missing)+' / '+stats.total+'問':'じゅんび中です。'),
   el('p','この物語の全ページと すべての問題を クリアしよう。'));
 }else h.append(el('p','この期のすべての物語を クリアし、すべての問題に せいかいしよう。'));
 h.append(btn('展示へ もどる',medals));app.append(h);
}

operationLabel(document.getElementById('home'),'home','ホーム');operationLabel(document.getElementById('settings'),'settings','せってい');document.getElementById('home').onclick=()=>{playCue('click');backHome()};document.getElementById('settings').onclick=()=>{playCue('click');if(resumeLearning)return resumeLearning();if(app.classList.contains('settingsview'))return;const title=app.querySelector('h1')?.textContent;settings(title==='学習の記録'?records:title==='これまでの ふく習'?legacyReview:title==='復習できたね！'?review:backHome,false,['これまでの ふく習','復習できたね！'].includes(title))};removeRetiredTreasures();worldMedalState();masterySync();save();home();