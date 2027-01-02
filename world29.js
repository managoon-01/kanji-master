'use strict';

const candyWorld = (() => {
 const root='assets/world29/';
 const recipeById=new Map(candyRecipes.map(recipe=>[recipe.id,recipe]));
 const isCake=parts=>Array.isArray(parts)&&parts.length===candyCakeParts.length&&
  parts.every((part,group)=>Number.isInteger(part)&&part>=0&&part<candyCakeParts[group][1].length);
 const cakeKey=parts=>'cake-'+parts.join('-');
 const amount=value=>Number.isSafeInteger(value)&&value>0?value:0;
 const recipeSaleStars=new Map([['cream-cake',2],['star-cake',3]]);
 const saleInterval=8*60*60*1000;
 const ordersPerDay=5;
 const complete=index=>state.cleared.includes(secretStageIds.w29[index]);
 const accessible=index=>index===0||complete(index-1);
 const finished=()=>secretStageIds.w29.every((_,i)=>complete(i));
 const shopUnlocked=()=>bag().unlockedShop||finished();
 const validRun=run=>{
  const stage=candyWorldStages[run?.level];
  if(!Number.isInteger(run?.level)||!stage||!accessible(run.level))return false;
  return Number.isInteger(run.step)&&run.step>=0&&run.step<stage.questions.length&&
   Array.isArray(run.order)&&run.order.length===stage.questions.length&&
   new Set(run.order).size===run.order.length&&run.order.every(n=>Number.isInteger(n)&&Boolean(stage.questions[n]));
 };
 let recipeId=null, ingredients=new Map(), bookOpen=false, recipePage=0, pickedMaterial=null, design=[0,0,0], designHistory=[];
 let selected=null, feedback='', hint=false;
 let collectionPage=0, orderRefresh;
 const bowlColors={
  sugar:[245,238,221],syrup:[177,39,55],flour:[238,225,201],eggs:[246,183,69],
  cream:[255,244,213],'egg-white':[245,233,176],almond:[221,183,133],
 };
 const bowlPieces={
  'colored-sugar':['#f0a2b3','#91c6e0','#eed978'],
  butter:['#fada7c'], cacao:['#6b3628','#462c22'],strawberry:['#d33143','#b52b34'],
  'star-sugar':['#f7cd64','#ffed9f'],'moon-chocolate':['#624034','#392320'],
 };
 const quizMotifs=['fruit-candy','butter-cookie','chocolate-bites','macarons','strawberry-tart','star-cake'];

 function normalize(){
  const previous=state.world29||{};
  const materials=Object.fromEntries(Object.keys(candyIngredients).map(id=>[id,amount(previous.materials?.[id])]));
  const goods=Object.fromEntries(candyRecipes.map(({id})=>[id,amount(previous.goods?.[id])]));
  const found=candyRecipes.filter(({id})=>goods[id]>0||(Array.isArray(previous.found)&&previous.found.includes(id))).map(({id})=>id);
  const cakes=[];
  for(const parts of Array.isArray(previous.cakes)?previous.cakes:[]){
   if(cakes.length<20&&isCake(parts)&&!cakes.some(entry=>cakeKey(entry)===cakeKey(parts)))cakes.push(parts.slice());
  }
  const soldCakes=Array.isArray(previous.soldCakes)?
   cakes.map(cakeKey).filter(id=>previous.soldCakes.includes(id)):[];
  const saleStars=candyShopSlots.map((_,i)=>{
   const stars=previous.saleStars?.[i];
   return Number.isInteger(stars)&&stars>=1&&stars<=3?stars:0;
  });
  const limits=new Map([...Object.entries(goods),...cakes.map(parts=>[cakeKey(parts),1])]);
  const displays=candyShopSlots.map((_,i)=>{
   const id=previous.displays?.[i], remaining=limits.get(id);
   if(!remaining||saleStars[i]||soldCakes.includes(id))return null;
   limits.set(id,remaining-1);
   return id;
  });
  const run=validRun(previous.run)?{...previous.run,answered:previous.run.answered===true}:null;
  const savedOrders=previous.dailyOrders;
  const dailyOrders=typeof savedOrders?.day==='string'?{
   day:savedOrders.day,
   delivered:Array.isArray(savedOrders.delivered)?
    [...new Set(savedOrders.delivered.filter(id=>recipeById.has(id)))].slice(0,ordersPerDay):[],
  }:null;
  state.world29={version:1,materials,goods,found,cakes,displays,run,soldCakes,saleStars,
   nextSaleAt:amount(previous.nextSaleAt),dailyOrders,unlockedShop:previous.unlockedShop===true||finished()};
  return state.world29;
 }

 const bag=()=>state.world29;
 const config=()=>cfg();
 let music=null, effect=null, currentTrack='', resting=false;
 function soundVolume(){return config().sound?config().volume/100:0;}
 function updateMusic(track=currentTrack){
  if(!track)return;
  if(track!==currentTrack){
   music?.pause();
   music=new Audio(root+'audio/'+(track==='workshop'?'workshop-bright':track)+'.mp3');
   music.loop=true;
   currentTrack=track;
  }
  music.volume=.23*soundVolume();
  if(music.volume&&!resting&&music.paused)music.play().catch(()=>{});
  if(!music.volume||resting){music.pause();effect?.pause();}
 }
 function cookingSound(name){
  if(!soundVolume()||resting)return;
  effect?.pause();
  effect=new Audio(root+'audio/'+name+'.mp3');
  effect.volume=.55*soundVolume();
  effect.play().catch(()=>{});
 }
 function stopMusic(){
  clearTimeout(orderRefresh);
  music?.pause();effect?.pause();
  music=effect=null;currentTrack='';
 }
 window.addEventListener('pagehide',stopMusic);

 function image(group,id,alt=''){
  const im=el('img');
  im.src=root+group+'/'+id+'.webp';im.alt=alt;im.decoding='async';im.draggable=false;
  return im;
 }
 const plain=(text,fn,kind='')=>btn(text,fn,kind?'cw-'+kind:undefined);
 function back(){areaEntry('secret');}
 function status(panel,text=feedback){
  if(text){
   const line=el('p',text,'cw-status');line.setAttribute('role','status');panel.append(line);
  }
 }
 function shell(title,background,{map=false,previous=mapView}={}){
  clearTimeout(orderRefresh);
  clear(true);
  updateMusic(map||background.startsWith('stage-')?'trail':'workshop');
  document.body.classList.add('world29-view');
  const screen=el('section',undefined,'cw-screen'+(map?' cw-map':''));
  if(!map&&!background.startsWith('stage-'))screen.dataset.studyOption='true';
  screen.style.setProperty('--cw-scene','url("'+root+background+'.webp")');
  const top=el('div',undefined,'cw-top');
  const heading=el('div',undefined,'cw-heading');
  heading.append(el('h1',title));
  const right=el('div',undefined,'secret-nav-right');
  right.append(secretWallet(),secretControl('設定','settings',()=>secretSettings(updateMusic,undefined,undefined,background.startsWith('stage-'))));
  top.append(secretControl('もどる','back',previous),heading,right);
  screen.append(top);
  app.append(screen);
  return screen;
 }
 function panel(screen,classes=''){
  const box=el('section',undefined,'cw-panel '+classes);
  screen.append(box);
  return box;
 }
 function row(...children){
  const box=el('div',undefined,'cw-row');
  box.append(...children);
  return box;
 }
 function position(button,[x,y]){
  button.style.left=x+'%';button.style.top=y+'%';
 }
 function screenChange(fn){
  feedback='';selected=null;fn();
 }
 function mapView(){
  if(pendingGlobe('w29'))return globeAward('w29',pendingAreaGlobe('secret')?'secret':null,mapView);
  const screen=shell('WORLD 29　お菓子', 'map',{map:true,previous:back});
  const tracker=el('p',candyWorldStages.filter((_,i)=>complete(i)).length+' / 6 ステージ','cw-map-progress');
  screen.append(tracker);
  for(const [i,stage] of candyWorldStages.entries()){
   const b=plain('',()=>begin(i),'pin');
   b.append(el('strong',String(i+1)),el('span',stage.title));
   b.disabled=!accessible(i);
   if(complete(i))b.classList.add('cw-complete');
   b.setAttribute('aria-label',`ステージ ${i+1} ${stage.title}${complete(i)?' クリア':b.disabled?' ロック中':''}`);
   position(b,stage.position);screen.append(b);
  }
  const entries=[['工房',workshop,[45,84]],['図鑑',collection,[66,84]],['お菓子屋さん',shop,[83,84]]];
  for(const [name,fn,point] of entries){
   const b=plain(name,()=>screenChange(fn),'entrance');
   position(b,point);screen.append(b);
  }
 }
 function begin(level){
  if(!accessible(level))return;
  if(bag().run?.level!==level){
   const order=candyWorldStages[level].questions.map((_,i)=>i);
   bag().run={level,step:0,order,answered:false};
   save();
  }
  hint=false;feedback='';quiz();
 }
 function burst(choice,motif){
  for(let i=0;i<10;i++){
   const angle=i*Math.PI/5;
   const piece=image('recipe',motif);
   piece.className='cw-burst';
   piece.style.setProperty('--dx',(Math.cos(angle)*(58+i*3)).toFixed(1)+'px');
   piece.style.setProperty('--dy',(Math.sin(angle)*(50+i*2)).toFixed(1)+'px');
   piece.style.setProperty('--spin',(i*35-135)+'deg');
   piece.addEventListener('animationend',()=>piece.remove(),{once:true});
   choice.append(piece);
  }
 }
 function quiz(showBurst=false){
  const run=bag().run;
  if(!validRun(run))return mapView();
  const stage=candyWorldStages[run.level];
  const questionIndex=run.order[run.step];
  const [prompt,correct,...wrong]=stage.questions[questionIndex];
  const screen=shell(stage.title,'stage-'+(run.level+1));
  const box=panel(screen,'cw-quiz');
  const progress=el('progress');
  progress.max=stage.questions.length;progress.value=run.step+Number(run.answered);
  progress.setAttribute('aria-label','正解した問題');
  const meter=row(el('strong',`${run.step+1} / ${stage.questions.length} 問`),progress);
  meter.classList.add('cw-quiz-progress');
  screen.querySelector('.cw-heading').append(meter);
  const question=el('h2');
  // A reading question itself never reveals the reading of the character being tested.
  const readings={雪:'ゆき',生地:'きじ',点:'てん',夜空:'よぞら',赤:'あか',光:'ひか',字:'じ',前:'まえ',丸:'まる',入:'い'};
  if(!prompt.includes('よみ')&&(config().rubyMode==='always'||hint)){
   let cursor=0;
   for(const match of prompt.matchAll(/生地|夜空|雪|点|赤|光|字|前|丸|入/g)){
    question.append(document.createTextNode(prompt.slice(cursor,match.index)));
    const ruby=el('ruby',match[0]);ruby.append(el('rt',readings[match[0]]));question.append(ruby);
    cursor=match.index+match[0].length;
   }
   question.append(document.createTextNode(prompt.slice(cursor)));
  }else question.textContent=prompt;
  box.append(question);
  const choices=[...wrong];choices.splice((questionIndex+run.level+1)%3,0,correct);
  const buttons=el('div',undefined,'cw-answers');
  const motif=quizMotifs[run.level];
  let correctChoice;
  for(const answer of choices){
   const choice=plain(answer,()=>{
    if(bag().run!==run||run.answered)return;
    const ok=answer===correct;
    logAnswer(run.level,questionIndex,ok);
    if(ok)run.answered=true;
    feedback=ok?'せいかい！':'もう一度 えらんでみよう。';
    save();playCue(ok?'correct':'wrong');quiz(ok);
   },'answer');
   choice.disabled=run.answered;
   if(run.answered&&answer===correct){
    correctChoice=choice;
    choice.classList.add('cw-answer-correct');
   }
   buttons.append(choice);
  }
  box.append(buttons);
  const actions=el('div',undefined,'cw-quiz-actions');
  const message=el('p',feedback,'cw-status');
  message.setAttribute('role','status');
  actions.append(message);
  box.append(actions);
  if(run.answered){
   const next=plain(run.step+1===stage.questions.length?'材料を 手に入れる':'つぎの問題',()=>advance(run),'primary');
   actions.append(next);
   if(showBurst){
    next.focus({preventScroll:true});
    if(config().animation!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches)burst(correctChoice,motif);
   }
  }else if(config().rubyMode==='hint'&&!prompt.includes('よみ')){
   actions.append(plain(hint?'ふりがなを けす':'ふりがなの ヒント',()=>{hint=!hint;quiz();}));
  }
 }
 function logAnswer(level,index,ok){
  const id=secretStageIds.w29[level]+':q'+(index+1);
  const rec=state.records[id]||(state.records[id]={attempts:0,correct:0,wrong:0,needsReview:false});
  rec.attempts++;rec[ok?'correct':'wrong']++;
  rec.needsReview=!ok;
  rec.last=new Date().toISOString();
 }
 function advance(run){
  if(bag().run!==run||!run.answered)return;
  const stage=candyWorldStages[run.level];
  hint=false;feedback='';
  if(run.step+1<stage.questions.length){
   run.step++;run.answered=false;save();quiz();return;
  }
  const before=total();
  for(const id of stage.materials)bag().materials[id]+=2;
  earnClear(secretStageIds.w29[run.level]);
  studyRhythm.confirmStageClear();
  bag().run=null;
  save();playCue(['clear',...rewardCues(before,total())]);
  earnedMaterials(run.level,true);
 }
 function earnedMaterials(level,reveal=false){
  const stage=candyWorldStages[level];
  const screen=shell(stage.title,'stage-'+(level+1));
  const box=panel(screen,'cw-result cw-award');
  const rewards=el('div',undefined,'cw-materials cw-award-row'+(reveal?' cw-award-reveal':''));
  for(const id of stage.materials){
   const item=el('div',undefined,'cw-award-item');
   item.append(image('ingredient',id),el('strong',candyIngredients[id]),el('span','＋２'));
   rewards.append(item);
  }
  box.append(el('h2','材料ゲット！'),rewards);
  if(pendingGlobe('w29')){
   box.append(plain('スノードームを 受け取る',mapView,'primary'));
  }else box.append(row(plain('工房へ',()=>screenChange(workshop),'primary'),plain('マップへ',mapView)));
 }
 function open(){
  const entry=areas.secret[1].find(([id])=>id==='w29');
  if(!conditionMet(entry[4]))return areaNotice('secret',entry[1],entry[4]);
  activeArea='secret';reviewing=false;
  normalize();
  recipeId=null;ingredients=new Map();bookOpen=false;recipePage=0;pickedMaterial=null;design=[0,0,0];designHistory=[];
  feedback='';selected=null;hint=false;collectionPage=0;
  mapView();
 }
 function recipeScreen(id){
  recipeId=id;
  ingredients.clear();
  pickedMaterial=null;
  bookOpen=false;
  workshop();
 }
 function recipeIngredients(recipe){
  const list=el('ul',undefined,'cw-recipe-ingredients');
  for(const [id,count] of Object.entries(recipe.materials)){
   const item=el('li');
   item.dataset.ingredient=id;
   item.append(image('ingredient',id),el('span',candyIngredients[id]),el('strong','×'+count));
   list.append(item);
  }
  return list;
 }
 function recipeBook(screen){
  const book=el('section',undefined,'cw-open-book');
  book.setAttribute('aria-label','お菓子のレシピ本');
  for(const recipe of candyRecipes.slice(recipePage*2,recipePage*2+2)){
   const page=el('article',undefined,'cw-book-page');
   const pick=plain('',()=>recipeScreen(recipe.id),'recipe-pick');
   pick.append(image('recipe',recipe.id),el('strong',recipe.name));
   pick.disabled=!complete(recipe.stage);
   if(pick.disabled)pick.append(el('small',`ステージ ${recipe.stage+1} で ひらく`));
   page.append(pick,recipeIngredients(recipe));
   book.append(page);
  }
  const turn=offset=>{recipePage+=offset;book.remove();recipeBook(screen);};
  const prev=plain('‹',()=>turn(-1),'book-edge cw-book-prev'),next=plain('›',()=>turn(1),'book-edge cw-book-next');
  prev.setAttribute('aria-label','前のレシピ');next.setAttribute('aria-label','次のレシピ');
  prev.disabled=recipePage===0;next.disabled=(recipePage+1)*2>=candyRecipes.length;
  const close=plain('本を とじる',()=>{bookOpen=false;book.remove();screen.querySelector('.cw-closed-book').focus();});
  const controls=row(close);
  controls.classList.add('cw-book-controls');
  book.append(prev,next,controls);
  book.setAttribute('aria-label',`お菓子のレシピ本 ${recipePage+1} / ${Math.ceil(candyRecipes.length/2)}`);
  screen.append(book);
  (prev.disabled?next:prev).focus({preventScroll:true});
 }
 function workshop(){
  if(!studyRhythm.allowPlay())return;
  const recipe=recipeById.get(recipeId);
  const leave=()=>{recipeId=null;ingredients.clear();bookOpen=false;pickedMaterial=null;mapView();};
  const screen=shell('お菓子工房','workshop-shelf',{previous:leave});
  screen.classList.add('cw-workshop');
  const book=plain('',()=>{
   recipeId=null;
   ingredients.clear();
   pickedMaterial=null;
   bookOpen=true;
   workshop();
  },'closed-book');
  book.append(el('span','レシピ本'));
  const decoration=plain('マイデコレーション',()=>{
   recipeId=null;
   ingredients.clear();
   bookOpen=false;
   screenChange(decorate);
  },'decoration-link');
  screen.append(book,decoration);
  const shelf=el('section',undefined,'cw-pantry-shelf');
  shelf.setAttribute('aria-label','窓の下の 材料だな');
  const note=el('p','ステージで 材料を 集めよう。','cw-pantry-note');
  const rack=el('div',undefined,'cw-pantry-rack');
  shelf.append(note,rack);
  screen.append(shelf);
  let bowl, fill, make, progress, ingredientList;
  const required=Object.entries(recipe?.materials||{});
  const needTotal=required.reduce((sum,[,count])=>sum+count,0);
  const added=id=>ingredients.get(id)||0;
  const usable=id=>added(id)<(recipe?.materials[id]||0)&&added(id)<bag().materials[id];
  const ready=()=>required.every(([id,count])=>added(id)===count&&bag().materials[id]>=count);
  function updateBowl(){
   if(!recipe)return;
   fill.replaceChildren();
   const contents=[...ingredients].flatMap(([id,count])=>Array(count).fill(id));
   if(contents.length){
    const colors=contents.filter(id=>bowlColors[id]).map(id=>bowlColors[id]);
    if(colors.length){
     const blend=colors[0].map((_,i)=>Math.round(colors.reduce((sum,color)=>sum+color[i],0)/colors.length));
     const liquid=el('i',undefined,'cw-bowl-mixture');
     liquid.style.setProperty('--mixture',`rgb(${blend.join(',')})`);
     liquid.style.setProperty('--fill-level',String(Math.min(colors.length,5)));
     fill.append(liquid);
    }
    for(const [group,id] of contents.entries()){
     const colors=bowlPieces[id];
     if(!colors)continue;
     const count=id==='colored-sugar'||id==='star-sugar'?12:5;
     for(let j=0;j<count;j++){
      const piece=el('i',undefined,'cw-bowl-piece cw-shape-'+id);
      piece.style.setProperty('--piece-color',colors[j%colors.length]);
      piece.style.left=(20+((j*23+group*13)%59))+'%';
      piece.style.top=(40+((j*17+group*12)%43))+'%';
      piece.style.rotate=((j*47)%122-61)+'deg';
      fill.append(piece);
     }
    }
   }
   progress.textContent=`ボウルに 入れた 材料 ${contents.length} / ${needTotal} 個`;
   make.disabled=!ready();
   for(const row of ingredientList.children){
    const id=row.dataset.ingredient;
    row.querySelector('strong').textContent=`${added(id)} / ${recipe.materials[id]}`;
    row.classList.toggle('cw-ingredient-ready',added(id)===recipe.materials[id]);
   }
   for(const item of rack.children){
    const id=item.dataset.material;
    item.setAttribute('aria-pressed',String(recipe.materials[id]>0&&added(id)===recipe.materials[id]));
    item.querySelector('.cw-ingredient-count').textContent=`${candyIngredients[id]}　${bag().materials[id]-added(id)} 個`;
   }
  }
  function showQuantity(id){
   for(const item of rack.children)item.querySelector('.cw-ingredient-count').hidden=item.dataset.material!==id;
  }
  function add(id){
   if(!usable(id))return;
   ingredients.set(id,added(id)+1);
   pickedMaterial=null;
   showQuantity(null);
   updateBowl();
   cookingSound('add');
  }
  for(const [slot,id] of Object.keys(candyIngredients).entries()){
   if(!bag().materials[id])continue;
   const item=plain('',()=>{
    if(item.dataset.justDropped){delete item.dataset.justDropped;return;}
    pickedMaterial=pickedMaterial===id?null:id;
    showQuantity(pickedMaterial);
   },'shelf-ingredient');
   item.dataset.material=id;
   item.style.gridColumn=String(slot%5+1);
   item.style.gridRow=String(Math.floor(slot/5)+1);
   item.setAttribute('aria-label',candyIngredients[id]);
   const quantity=el('span',`${candyIngredients[id]}　${bag().materials[id]} 個`,'cw-ingredient-count');
   quantity.setAttribute('aria-live','polite');quantity.hidden=true;
   item.append(image('ingredient',id),quantity);
   if(recipe)item.addEventListener('pointerdown',event=>{
    if(!usable(id)||event.button!==0||!event.isPrimary)return;
    const sprite=image('ingredient',id);
    sprite.className='cw-drag-ingredient';
    const startX=event.clientX,startY=event.clientY;
    const pointer=event.pointerId;
    item.setPointerCapture(pointer);
    const move=e=>{
     if(!sprite.isConnected&&Math.hypot(e.clientX-startX,e.clientY-startY)>8)screen.append(sprite);
     sprite.style.left=e.clientX+'px';sprite.style.top=e.clientY+'px';
     const rect=bowl.getBoundingClientRect();
     bowl.classList.toggle('cw-bowl-over',sprite.isConnected&&e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom);
    };
    const end=e=>{
     const dropped=e.type==='pointerup'&&bowl.classList.contains('cw-bowl-over');
     sprite.remove();
     bowl.classList.remove('cw-bowl-over');
     item.removeEventListener('pointermove',move);
     item.removeEventListener('pointerup',end);
     item.removeEventListener('pointercancel',end);
     item.removeEventListener('lostpointercapture',end);
     if(dropped){
      item.dataset.justDropped='true';
      setTimeout(()=>{delete item.dataset.justDropped;},0);
      add(id);
     }
    };
    item.addEventListener('pointermove',move);
    item.addEventListener('pointerup',end);
    item.addEventListener('pointercancel',end);
    item.addEventListener('lostpointercapture',end);
   });
   rack.append(item);
  }
  note.hidden=rack.children.length>0;
  showQuantity(pickedMaterial);
  if(bookOpen){recipeBook(screen);return;}
  if(!recipe)return;
  const card=el('aside',undefined,'cw-stove-recipe');
  ingredientList=recipeIngredients(recipe);
  card.append(el('h2',recipe.name),ingredientList);
  const missing=required.filter(([id,count])=>bag().materials[id]<count);
  if(missing.length){
   const source=candyWorldStages.findLastIndex((stage,index)=>index<=recipe.stage&&
    missing.some(([id])=>stage.materials.includes(id)));
   if(source>=0)card.append(plain('材料を 集めにいく',()=>begin(source)));
  }
  const table=el('section',undefined,'cw-cooking-table');
  bowl=plain('',()=>{if(pickedMaterial)add(pickedMaterial);},'bowl');
  bowl.setAttribute('aria-label','えらんだ 材料を ボウルに 入れる');
  fill=el('span',undefined,'cw-bowl-fill');bowl.append(fill);
  progress=el('p',undefined,'cw-cooking-progress');
  progress.setAttribute('role','status');
  make=plain('お菓子を 作る',()=>{
   if(!complete(recipe.stage)||!ready())return;
   for(const [id,count] of required)bag().materials[id]-=count;
   bag().goods[recipe.id]++;
   if(!bag().found.includes(recipe.id))bag().found.push(recipe.id);
   ingredients.clear();
   pickedMaterial=null;
   save();
   showCooking(table,recipe);
  },'primary');
  table.append(bowl,progress,el('p','材料を ボウルへ はこぼう。タップでも 入れられるよ。','cw-bowl-tip'),make);
  screen.append(card,table);
  updateBowl();
 }
 function showCooking(table,recipe){
  const screen=table.closest('.cw-workshop');
  for(const button of screen.querySelectorAll('.cw-pantry-shelf button,.cw-closed-book,.cw-decoration-link,.cw-stove-recipe button'))button.disabled=true;
  const cloud=el('div',undefined,'cw-steam');
  cloud.setAttribute('aria-hidden','true');
  for(let i=0;i<3;i++)cloud.append(el('i'));
  const sweet=image('recipe',recipe.id,recipe.name);
  sweet.className='cw-steam-product';
  const progress=el('p','お菓子を 作っているよ…','cw-cooking-progress');
  progress.setAttribute('role','status');
  table.replaceChildren(cloud,sweet,progress);
  table.classList.add('cw-cooking');
  cookingSound('steam');
  const reveal=()=>{
   if(!table.isConnected)return;
   cookingSound('ready');
   made(recipe);
  };
  setTimeout(()=>{
   if(!table.isConnected)return;
   const options=app.querySelector('.secret-settings-dialog[open]');
   if(options)options.addEventListener('close',reveal,{once:true});
   else reveal();
  },5000);
 }
 function made(recipe){
  const screen=shell('お菓子が できたよ！','workshop',{previous:()=>recipeScreen(null)});
  const box=panel(screen,'cw-result');
  const product=image('recipe',recipe.id,recipe.name);product.className='cw-product';
  box.append(product,el('h2',recipe.name),el('p','図鑑に登録されました。'),
   row(plain('お店に 飾る',()=>screenChange(shop),'primary'),plain('図鑑を見る',()=>screenChange(collection)),plain('もう一度 作る',workshop)));
 }
 function cakePart(group,value){
  if(group===2&&value===8)return image('party','2-8');
  const matcha=group===0&&value===3;
  const layer=image('party',group+'-'+(matcha?0:value));
  if(matcha)layer.classList.add('cw-matcha-sponge');
  return layer;
 }
 function cakeArt(parts){
  const cake=el('div',undefined,'cw-cake');
  cake.setAttribute('role','img');
  cake.setAttribute('aria-label',parts.map((value,group)=>candyCakeParts[group][1][value]).join('・'));
  const stack=el('div',undefined,'cw-cake-stack');
  for(const [group,value] of parts.entries()){
   const layer=cakePart(group,value);
   layer.classList.add('cw-layer','cw-layer-'+group);
   if(group===2&&[3,4].includes(value))layer.classList.add('cw-layer-sprinkles');
   stack.append(layer);
  }
  cake.append(stack);
  return cake;
 }
 function decorate(){
  const screen=shell('自由デコレーション','workshop',{previous:workshop});
  const box=panel(screen,'cw-decorate');
  const showing=el('div',undefined,'cw-cake-view');showing.append(cakeArt(design));
  const options=el('div',undefined,'cw-cake-options');
  for(const [group,[name,labels]] of candyCakeParts.entries()){
   const list=el('div',undefined,'cw-tray');
   list.setAttribute('aria-label',name);
   options.append(el('h3',name),list);
   for(const [i,label] of labels.entries()){
    const card=plain('',()=>{
     if(design[group]!==i){
      designHistory.push(design.slice());
      design[group]=i;
     }
     feedback='';decorate();
    },'item');
    card.setAttribute('aria-pressed',String(design[group]===i));
    card.append(cakePart(group,i),el('span',label));
    list.append(card);
   }
  }
  const undo=plain('ひとつ もどす',()=>{
   if(designHistory.length)design=designHistory.pop();
   feedback='';decorate();
  });
  undo.disabled=!designHistory.length;
  const reset=plain('はじめから',()=>{
   designHistory.push(design.slice());
   design=[0,0,0];feedback='';decorate();
  });
  const keep=plain('作品を 保存',()=>{
   const id=cakeKey(design);
   if(bag().soldCakes.includes(id)){
    bag().soldCakes=bag().soldCakes.filter(piece=>piece!==id);
    save();playCue('item');feedback='もう一度 作ったよ。お店に飾れるよ！';
   }else if(bag().cakes.some(parts=>cakeKey(parts)===id))feedback='この組み合わせは 保存ずみだよ。';
   else if(bag().cakes.length>=20)feedback='作品が20個になりました。図鑑の作品一覧から 片付けられます。';
   else{
    bag().cakes.push(design.slice());
    save();playCue('item');feedback='保存しました。お店に飾れるよ！';
   }
   decorate();
  },'primary');
  options.append(row(undo,reset,keep),el('small',`作品 ${bag().cakes.length} / 20`));
  status(options);
  box.append(showing,options);
 }
 function collection(){
  if(!studyRhythm.allowPlay())return;
  const screen=shell('お菓子図鑑','workshop');
  screen.classList.add('cw-collection');
  const recipes=candyRecipes.filter(({id})=>bag().found.includes(id));
  const entries=[
   ...recipes.map(recipe=>({name:recipe.name,art:()=>image('recipe',recipe.id),open:()=>recipeScreen(recipe.id)})),
   ...bag().cakes.map((parts,i)=>({name:'自由ケーキ '+(i+1),art:()=>cakeArt(parts),open:()=>removeCake(parts,i)})),
  ];
  const perPage=4;
  const pages=Math.max(1,Math.ceil(entries.length/perPage));
  collectionPage=Math.min(collectionPage,pages-1);
  const table=el('section',undefined,'cw-collection-table');
  table.setAttribute('aria-label','テーブルに並んだお菓子');
  const items=el('div',undefined,'cw-collection-items');
  for(const entry of entries.slice(collectionPage*perPage,(collectionPage+1)*perPage)){
   const item=plain('',entry.open,'collection-item');
   item.append(entry.art(),el('span',entry.name));
   items.append(item);
  }
  if(!entries.length)items.append(el('p','お菓子を 作ると、ここに 並ぶよ。','cw-collection-empty'));
  table.append(items);
  if(pages>1){
   for(const [delta,mark,label] of [[-1,'‹','前のお菓子'],[1,'›','次のお菓子']]){
    const turn=plain(mark,()=>{
     collectionPage+=delta;collection();
     const arrows=app.querySelectorAll('.cw-collection-arrow:not(:disabled)');
     arrows[delta===1?arrows.length-1:0]?.focus({preventScroll:true});
    },'collection-arrow');
    turn.setAttribute('aria-label',label);
    turn.disabled=delta<0?collectionPage===0:collectionPage===pages-1;
    table.append(turn);
   }
  }
  const count=el('p',`レシピ ${recipes.length} / ${candyRecipes.length}　作品 ${bag().cakes.length}`+
   (pages>1?`　${collectionPage+1} / ${pages} ページ`:''),'cw-collection-count');
  count.setAttribute('role','status');
  table.append(count);
  status(table);
  screen.append(table);
 }
 function removeCake(parts,index){
  const screen=shell('作品を 片付ける','workshop',{previous:collection});
  const box=panel(screen,'cw-result');
  box.append(cakeArt(parts),el('p',`自由ケーキ ${index+1} を、作品一覧とお店から 片付けますか？`),
   row(plain('もどる',collection),plain('片付ける',()=>{
    const id=cakeKey(parts);
    bag().cakes=bag().cakes.filter(work=>cakeKey(work)!==id);
    bag().soldCakes=bag().soldCakes.filter(piece=>piece!==id);
    bag().displays=bag().displays.map(piece=>piece===id?null:piece);
    if(selected===id)selected=null;
    save();feedback='作品を 片付けました。';collection();
   },'primary')));
 }
 function product(id){
  const recipe=recipeById.get(id);
  if(recipe)return {name:recipe.name,art:image('recipe',id),count:bag().goods[id]};
  const index=bag().cakes.findIndex(parts=>cakeKey(parts)===id);
  if(index>=0&&!bag().soldCakes.includes(id)){
   return {name:'自由ケーキ '+(index+1),art:cakeArt(bag().cakes[index]),count:1};
  }
  return null;
 }
 function checkCustomerSale(slotCount){
  const store=bag();
  const candidates=[];
  for(let index=0;index<slotCount;index++){
   const id=store.displays[index];
   if(!id)continue;
   const recipeStars=recipeSaleStars.get(id);
   if(recipeStars&&store.goods[id]>0)candidates.push({index,id,stars:recipeStars,custom:false});
   const parts=store.cakes.find(design=>cakeKey(design)===id);
   if(parts&&!store.soldCakes.includes(id)){
    const [sponge,cream,topping]=parts;
    const premiumParts=Number(sponge===3)+Number(cream===3)+Number(topping>=5);
    candidates.push({index,id,stars:Math.min(3,1+premiumParts),custom:true});
   }
  }
  if(!candidates.length){
   if(store.nextSaleAt){store.nextSaleAt=0;save();}
   return;
  }
  const now=Date.now();
  if(now<store.nextSaleAt)return;
  // Check one visit after the waiting period, even if several intervals elapsed.
  if(store.nextSaleAt&&Math.random()<1/3){
   const {index,id,stars,custom}=candidates[Math.floor(Math.random()*candidates.length)];
   if(custom)store.soldCakes.push(id);
   else store.goods[id]--;
   store.displays[index]=null;
   store.saleStars[index]=stars;
   if(selected===id&&(custom||!store.goods[id]))selected=null;
  }
  store.nextSaleAt=now+saleInterval;
  save();
 }
 function shop(scrollLeft=0){
  if(!studyRhythm.allowPlay())return;
  const slots=shopUnlocked()?candyShopSlots:candyShopSlots.slice(0,6);
  checkCustomerSale(slots.length);
  const screen=shell('自分のお菓子屋さん','shop');
  screen.classList.add('cw-shop');
  let dragged=null;
  for(const [i,spot] of slots.entries()){
   const id=bag().displays[i], item=product(id);
   const stars=bag().saleStars[i];
   const slot=plain('',()=>{if(screen.isConnected)setDisplay(i);},'slot');
   if(i>=6)slot.classList.add('cw-slot-side');
   slot.setAttribute('aria-label',stars?`お菓子が 売れたよ。星 ${stars} 個を 受け取る`:item?`${item.name}を 棚から 片付ける`:`展示 ${i+1} 空き`);
   const stand=el('span',undefined,[1,4,7,9,13].includes(i)?'cw-cake-stand':'cw-display-napkin');
   stand.setAttribute('aria-hidden','true');
   slot.append(stand);
   if(stars){
    const reward=el('span',undefined,'cw-sale-stars');
    reward.setAttribute('aria-hidden','true');
    reward.append(operationImage('star'),el('strong',String(stars)));
    slot.append(reward);
   }
   if(item)slot.append(item.art);
   if(!item&&!stars&&!selected)slot.tabIndex=-1;
   slot.addEventListener('dragover',event=>{
    if(!dragged||stars)return;
    event.preventDefault();
    event.dataTransfer.dropEffect='move';
    slot.classList.add('cw-display-over');
   });
   slot.addEventListener('dragleave',()=>slot.classList.remove('cw-display-over'));
   slot.addEventListener('drop',event=>{
    if(!dragged)return;
    event.preventDefault();
    placeDisplay(i,dragged);
   });
   position(slot,spot);screen.append(slot);
  }
  const box=el('section',undefined,'cw-shop-panel');
  screen.append(box);
  const actions=row();
  if(shopUnlocked())actions.append(plain('注文を 見る',()=>screenChange(orders)));
  const ids=[...candyRecipes.filter(({id})=>bag().goods[id]>0).map(({id})=>id),...bag().cakes.map(cakeKey).filter(id=>!bag().soldCakes.includes(id))];
  const hint=bag().saleStars.slice(0,slots.length).some(Boolean)?'お菓子が 売れたよ！ 台の上の 星を 押して 受け取ろう。':selected?'空いている場所を タップ。':ids.length?'お菓子を 棚まで ドラッグしよう。棚のお菓子を 押すと 片付けられるよ。':'工房で お菓子を 作ると 飾れるよ。';
  const message=el('p',feedback||hint);
  message.setAttribute('role','status');
  actions.prepend(message);
  box.append(actions);
  const list=el('div',undefined,'cw-tray');
  list.setAttribute('aria-label','飾れるお菓子');
  for(const id of ids){
   const item=product(id);
   const choice=plain('',()=>{
    selected=selected===id?null:id;
    feedback='';shop(list.scrollLeft);
   },'item');
   choice.setAttribute('aria-pressed',String(selected===id));
   choice.draggable=true;
   choice.addEventListener('dragstart',event=>{
    dragged=id;
    event.dataTransfer.effectAllowed='move';
    event.dataTransfer.setData('text/plain',item.name);
    const art=choice.firstElementChild;
    const bounds=art.getBoundingClientRect();
    event.dataTransfer.setDragImage(art,bounds.width/2,bounds.height/2);
   });
   choice.addEventListener('dragend',()=>{
    dragged=null;
    for(const slot of screen.querySelectorAll('.cw-display-over'))slot.classList.remove('cw-display-over');
   });
   choice.append(item.art,el('span',item.name));
   list.append(choice);
  }
  if(ids.length){box.append(list);list.scrollLeft=scrollLeft;}
  else actions.append(plain('工房へ',workshop,'primary'));
 }
 function finishDisplayChange(message){
  feedback=message;
  const scrollLeft=app.querySelector('.cw-shop-panel .cw-tray')?.scrollLeft||0;
  save();playCue('item');shop(scrollLeft);
 }
 function setDisplay(index){
  const stars=bag().saleStars[index];
  if(stars){
   bag().saleStars[index]=0;
   bonusWallet().total+=stars;
   finishDisplayChange(`星を ${stars} 個 受け取ったよ！`);
   return;
  }
  if(bag().displays[index]){
   bag().displays[index]=null;
   finishDisplayChange('片付けました。');
  }else if(selected)placeDisplay(index,selected);
 }
 function placeDisplay(index,id){
  if(bag().saleStars[index])return;
  const piece=product(id);
  if(!piece?.count)return;
  const displays=bag().displays;
  const copies=displays.filter(value=>value===id).length;
  if(displays[index]!==id&&copies>=piece.count)displays[displays.indexOf(id)]=null;
  displays[index]=id;
  selected=null;
  finishDisplayChange('お店に 飾ったよ！');
 }
 function orders(){
  if(!studyRhythm.allowPlay())return;
  if(!shopUnlocked())return shop();
  const screen=shell('お菓子の 注文','shop',{previous:shop});
  screen.classList.add('cw-orders');
  const heading=el('section',undefined,'cw-order-heading');
  const message=el('p');
  const progress=el('p',undefined,'cw-order-progress');
  progress.setAttribute('role','status');
  heading.append(el('h2','今日の 注文'),message,progress);
  const cards=el('div',undefined,'cw-order-cards');
  screen.append(heading,cards);

  function showOrders(focusId){
   clearTimeout(orderRefresh);
   if(!screen.isConnected)return;
   const now=new Date(), day=masteryDay(now);
   if(bag().dailyOrders?.day!==day){
    bag().dailyOrders={day,delivered:[]};
    save();
   }
   const daily=bag().dailyOrders;
   const dayNumber=Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000);
   const recipeCount=candyRecipes.length;
   const first=((dayNumber*ordersPerDay)%recipeCount+recipeCount)%recipeCount;
   const recipes=Array.from({length:ordersPerDay},(_,i)=>candyRecipes[(first+i)%recipeCount]);
   const delivered=recipes.filter(recipe=>daily.delivered.includes(recipe.id)).length;
   message.textContent=delivered===ordersPerDay?'今日の 注文は おしまい。また 明日ね！':
    '見本と 同じ お菓子を 作って、お客さんに とどけよう。';
   progress.textContent=`${delivered} / ${ordersPerDay} 件 お届け`;
   cards.replaceChildren();
   let stampToFocus=null;
   for(const recipe of recipes){
    const card=el('article',undefined,'cw-order-card');
    card.append(image('recipe',recipe.id),el('h3',recipe.name));
    if(daily.delivered.includes(recipe.id)){
     const stamp=el('p','✓ お届けしたよ','cw-order-stamp');
     card.classList.add('cw-order-delivered');
     card.append(stamp);
     if(focusId===recipe.id){
      stamp.tabIndex=-1;
      stampToFocus=stamp;
     }
    }else{
     const hasSpare=()=>bag().goods[recipe.id]>bag().displays.filter(piece=>piece===recipe.id).length;
     const ready=hasSpare();
     const action=ready?plain('とどける',()=>{
      if(!screen.isConnected)return;
      if(masteryDay()!==day||bag().dailyOrders!==daily||daily.delivered.includes(recipe.id)||!hasSpare()){
       showOrders();return;
      }
      bag().goods[recipe.id]--;
      daily.delivered.push(recipe.id);
      save();playCue('item');showOrders(recipe.id);
     },'primary'):plain('工房で 作る',()=>{
      if(masteryDay()!==day){showOrders();return;}
      recipeScreen(recipe.id);
     });
     action.setAttribute('aria-label',`${recipe.name}を ${ready?'とどける':'工房で 作る'}`);
     card.append(action);
    }
    cards.append(card);
   }
   stampToFocus?.focus({preventScroll:true});
   const tomorrow=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
   orderRefresh=setTimeout(showOrders,tomorrow-now+50);
  }
  showOrders();
 }
 return {open,stopMusic,setResting(value){resting=value;updateMusic();}};
})();

function world29(){
 candyWorld.open();
}
