
"use strict";
const $=s=>document.querySelector(s);
const app=$("#app"), dialog=$("#dialog"), dialogInner=$("#dialogInner");
/* A single sound switch controls music and the lightweight six-cue sound engine. */
const musicPlayer=$("#gameBgm"),musicButton=$("#musicBtn");
const fxMap={"tap":[0.0,0.275],"pickup":[0.285,0.355],"land":[0.65,0.365],"return":[1.025,0.415],"reward":[1.45,0.515],"reveal":[1.975,1.315]},fxSource="designer-fx-df79a66f.wav";
let musicWanted=true,musicTouched=false,musicLoading=false;
let fxCtx=null,fxBuffer=null,fxDecode=null,fxMaster=null,fxQueue=[],fxBytesPromise=null;
function loadFxBytes(){
 if(!fxBytesPromise)fxBytesPromise=fetch(fxSource,{cache:"force-cache",priority:"low"})
  .then(r=>{if(!r.ok)throw Error("FX");return r.arrayBuffer()})
  .catch(e=>{fxBytesPromise=null;throw e});
 return fxBytesPromise;
}
const fxVoices=new Set(),fxLast=Object.create(null);
try{musicWanted=localStorage.getItem("designer-music-on")!=="0"}catch(e){}
function saveMusicPreference(){try{localStorage.setItem("designer-music-on",musicWanted?"1":"0")}catch(e){}}
function soundActive(){return musicWanted&&(musicTouched||musicLoading||Boolean(fxCtx&&fxCtx.state==="running"));}
function syncMusicButton(){
 const active=soundActive();
 musicButton.dataset.state=active?"playing":musicWanted?"ready":"muted";
 musicButton.setAttribute("aria-pressed",active?"true":"false");
 const label=active?"关闭声音":"开启声音";
 musicButton.setAttribute("aria-label",label);musicButton.title=label;
}
function flushFx(){
 if(!fxBuffer||!fxCtx||fxCtx.state!=="running")return;
 const now=performance.now(),queued=fxQueue.splice(0);
 if(musicWanted&&!document.hidden)queued.filter(q=>now-q.when<420).forEach(q=>emitFx(q.key,q.volume));
}
function primeFx(){
 if(!musicWanted||document.hidden)return;
 try{
  if(!fxCtx){
   const Context=window.AudioContext||window.webkitAudioContext;
   if(!Context)return;
   fxCtx=new Context();fxMaster=fxCtx.createGain();
   fxMaster.gain.value=.82;fxMaster.connect(fxCtx.destination);
   fxCtx.onstatechange=()=>{syncMusicButton();flushFx()};
  }
  // Create/resume the context synchronously on gesture. Download asynchronously.
  if(!fxDecode&&!fxBuffer){
   fxDecode=loadFxBytes().then(raw=>new Promise((resolve,reject)=>{
    const p=fxCtx.decodeAudioData(raw.slice(0),resolve,reject);if(p&&typeof p.then==="function")p.then(resolve,reject);
   })).then(b=>{fxBuffer=b;flushFx()}).catch(()=>{fxDecode=null;fxQueue.length=0});
  }
  if(fxCtx.state!=="running"){const p=fxCtx.resume();if(p&&typeof p.then==="function")p.then(flushFx).catch(()=>{});}
 }catch(e){fxQueue.length=0;}
}
function emitFx(key,volume=1){
 if(!musicWanted||document.hidden||!fxBuffer||!fxCtx||fxCtx.state!=="running"||!fxMap[key])return;
 const now=performance.now(),cooldown=key==="land"?90:key==="tap"?75:100;
 if(fxLast[key]!==undefined&&now-fxLast[key]<cooldown)return;
 fxLast[key]=now;
 if(fxVoices.size>=4){const first=fxVoices.values().next().value;try{first.stop()}catch(e){}fxVoices.delete(first);}
 try{
  const node=fxCtx.createBufferSource(),gain=fxCtx.createGain();
  node.buffer=fxBuffer;gain.gain.value=volume;node.connect(gain);gain.connect(fxMaster);
  fxVoices.add(node);node.onended=()=>{fxVoices.delete(node);try{node.disconnect();gain.disconnect()}catch(e){}};
  node.start(0,fxMap[key][0],fxMap[key][1]);
 }catch(e){}
}
function playFx(key,volume=1){
 if(!musicWanted||document.hidden||!fxMap[key])return;
 if(fxCtx&&fxBuffer&&fxCtx.state==="running"){emitFx(key,volume);return;}
 if(!fxCtx)return;
 fxQueue.push({key,volume,when:performance.now()});if(fxQueue.length>3)fxQueue.shift();
}
function stopFx(){fxQueue.length=0;for(const s of fxVoices){try{s.stop()}catch(e){}}fxVoices.clear();}
function beginMusic(){
 if(!musicWanted||document.hidden)return;
 musicTouched=true;primeFx();
 if(musicLoading||!musicPlayer.paused){syncMusicButton();return;}
 musicLoading=true;syncMusicButton();
 try{
  if(!musicPlayer.getAttribute("src"))musicPlayer.src=musicPlayer.dataset.src;
  const attempt=musicPlayer.play();
  Promise.resolve(attempt).then(()=>{musicLoading=false;if(!musicWanted||document.hidden)musicPlayer.pause();syncMusicButton()}).catch(()=>{musicLoading=false;syncMusicButton()});
 }catch(e){musicLoading=false;syncMusicButton()}
}
musicButton.addEventListener("click",()=>{
 if(soundActive()){
  musicWanted=false;musicTouched=false;musicLoading=false;musicPlayer.pause();stopFx();saveMusicPreference();syncMusicButton();
 }else{
  musicWanted=true;saveMusicPreference();beginMusic();playFx("tap");
 }
});
["playing","pause","ended"].forEach(name=>musicPlayer.addEventListener(name,syncMusicButton));
musicPlayer.addEventListener("error",()=>{musicLoading=false;syncMusicButton()});
document.addEventListener("visibilitychange",()=>{
 if(document.hidden){musicPlayer.pause();musicLoading=false;stopFx();if(fxCtx?.state==="running")fxCtx.suspend().catch(()=>{});syncMusicButton();}
 else if(musicWanted&&musicTouched)beginMusic();
});
function soundGesture(e,click){
 const b=e.target?.closest?.("button,a[href],[role='button']");
 if(!b||b===musicButton||b.disabled||b.getAttribute("aria-disabled")==="true"||b.closest("[inert]"))return;
 primeFx();
 if(click&&!b.matches("[data-coin],[data-add],[data-all],[data-mobile-add],[data-mobile-remove],#resetAlloc"))playFx("tap");
}
document.addEventListener("pointerdown",e=>soundGesture(e,false),true);
document.addEventListener("click",e=>soundGesture(e,true),true);
syncMusicButton();

const ASSETS=[
 {id:"U",name:"用户洞察",short:"洞察",color:"#5579D6",glyph:"◉"},
 {id:"B",name:"商业价值",short:"商业",color:"#409982",glyph:"◇"},
 {id:"S",name:"结构逻辑",short:"逻辑",color:"#7974B9",glyph:"▦"},
 {id:"E",name:"探索创新",short:"创新",color:"#BB6BA1",glyph:"✳"},
 {id:"Q",name:"品质打磨",short:"品质",color:"#DB8B53",glyph:"✦"},
 {id:"D",name:"高效交付",short:"交付",color:"#4898AE",glyph:"↗"}
];
const byId=Object.fromEntries(ASSETS.map(a=>[a.id,a]));
const PAIRS=[["U","B"],["S","E"],["Q","D"]];
const AXIS_NAMES=["问题定义","解法构建","价值验证"];
// Different project capacities; all paths share the same budget schedule.
// 420 is divisible by every possible actual investment (2 through 7).
const ROUND_BUDGETS=[3,5,4,5,3,4];
const TOTAL_BUDGET=ROUND_BUDGETS.reduce((a,b)=>a+b,0);
const STAGE_WEIGHT=420, TOTAL_WEIGHT=STAGE_WEIGHT*ROUND_BUDGETS.length;
const budgetFor=(i)=>ROUND_BUDGETS[i];
const investedFor=h=>Object.values(h.counts).reduce((a,b)=>a+b,0);
const MAX_CARRY=2,MIN_SPEND=2;
// Every chapter provides both poles of two axes. Each choice is explicitly
// coded to a Norman-informed design activity, independent of event success.
const NORMAN_RUBRIC=[
 {U:"U",B:"B",S:"S",E:"E"},{U:"U",B:"B",Q:"Q",D:"D"},
 {S:"S",E:"E",Q:"Q",D:"D"},{U:"U",B:"B",S:"S",E:"E"},
 {U:"U",B:"B",Q:"Q",D:"D"},{S:"S",E:"E",Q:"Q",D:"D"}
];
const prefScores=history=>{
 const scores=assetVector();
 for(const h of history){const spent=investedFor(h);if(!spent)continue;
  for(const [action,pole] of Object.entries(NORMAN_RUBRIC[h.round]))scores[pole]+=(h.counts[action]||0)*(STAGE_WEIGHT/spent);
 }return scores;
};
function allocationState(){const n=state.alloc.length,remain=state.alloc.filter(x=>x===null).length,spent=n-remain,final=state.round===rounds.length-1,min=final?n:Math.max(MIN_SPEND,n-MAX_CARRY);return {n,remain,spent,min,final,valid:spent>=min};}
function synergyFor(c,i){const n=budgetFor(i),min=Math.floor(n/2);return SYNERGIES.find(x=>x.assets.every(k=>(c[k]||0)>=min)&&x.assets.reduce((v,k)=>v+(c[k]||0),0)>=Math.ceil(n*.8))||null;}

const rounds=[
{phase:"需求对齐",title:"合作伙伴发来了一份模糊需求",label:"项目启动",text:"你是设计服务伙伴。客户希望年轻用户更好地管理资产，但业务、技术与设计团队对目标的理解还不一致。",prompt:"第一笔设计资源，你准备投入哪里？",gate:0,
cards:[["U","观察目标用户","观察真实使用情境与痛点。","你补充了用户使用情境的证据。"],["B","对齐客户目标","平衡业务目标、用户需求与约束。","双方对业务预期有了更加清晰的认识。"],["S","建立需求结构","梳理功能关系与共同概念。","团队有了共同的任务边界。"],["E","探索概念方向","用多种构想探索问题与解法。","客户看到了多种可行方向。"]]},
{phase:"方案探索",title:"",label:"需求澄清",variants:[
{route:"用户探索路线",title:"用户想知道，钱在哪里",text:"访谈发现，用户常常无法判断自己究竟有多少可用资源。你需要将研究发现转成合作伙伴看得懂、能够决策的方案。"},
{route:"商业目标路线",title:"客户希望建立持续价值",text:"合作团队希望提升核心体验的使用率。客户需要你提供可以讨论、可以验证的设计方案，而非停留在目标描述。"}],
prompt:"面对同一份委托，你优先推进哪项工作？",artifact:0,
cards:[["U","补充用户验证","验证问题范围与典型情境。","你的设计判断有了更充分的用户依据。"],["B","确认业务优先级","明确可衡量的项目目标。","双方明确了价值重点。"],["Q","完善关键体验","完善关键任务、反馈与理解。","客户能够更清楚地感知关键体验差异。"],["D","制作快速原型","以低成本原型尽早获得反馈。","关键方向获得了更早的反馈。"]]},
{phase:"共同评审",title:"合作伙伴提出了两种相反的意见",label:"评审与反馈",text:"价值伙伴想保留成熟页面，另一位伙伴希望做出差异化创新。两种意见都合理，距离下一次评审只有一天。",prompt:"你会如何处理分歧、推动客户形成共识？",gate:1,
cards:[["S","建立共同结构","将分歧整理成清晰的流程与规则。","反馈被转化成可讨论、可追踪的决策问题。"],["E","补充差异化方案","让不同解法在同一情境下可比较。","客户看到可以选择的多种路径。"],["Q","打磨关键体验","比较关键操作、反馈和易用性。","方案的专业度和关键差异更容易被感知。"],["D","推进小步验证","用可评审原型推动快速反馈。","双方明确下一次评审需要解决的问题。"]]},
{phase:"服务增值",label:"设计加速",variants:[
{route:"体系深化路线",title:"AI 帮你释放了设计资源",text:"借助AI，你快速整理了历史规范、组件与反馈记录。客户对已有成果认可，你还有机会主动补充一项超出基础交付的设计价值。"},
{route:"创新实验路线",title:"AI 帮你验证了新概念",text:"借助AI，你快速构建了多个体验概念。客户对创新方向感兴趣，你还有机会主动补充一项能够帮助客户决策的设计价值。"}],
prompt:"有限的增值服务资源，你会投入哪里？",artifact:1,
cards:[["U","补充用户研究","将关键发现转化为决策依据。","客户获得了更充分的用户视角。"],["B","分析业务价值","判断场景价值与优先级。","设计提案和业务目标建立了更明确的关联。"],["S","沉淀交互规范","形成一致、易理解、可复用的结构。","团队积累了一项可延续的服务资产。"],["E","提出创新方案","探索可验证的新体验。","客户获得了具有探索价值的概念方案。"]]},
{phase:"变更协商",title:"客户临时增加了交付范围",label:"需求变更",text:"临近交付，合作伙伴提出一项新需求，希望本周一并完成。但团队剩余设计资源有限，既需要保障服务质量，也需要管理范围和履约风险。",prompt:"面对临时变更，你优先投入什么？",gate:2,
cards:[["U","评估用户影响","判断变更是否影响核心体验。","你找到了新需求影响的关键使用场景。"],["B","明确变更范围","对齐目标、优先级与调整边界。","双方形成了更明确的变更共识。"],["Q","保障关键体验","保障关键任务的反馈与易用性。","核心场景的交付质量得到保障。"],["D","协商分阶段验证","按阶段确认成果并收集反馈。","客户与团队建立了清晰的推进计划。"]]},
{phase:"交付复盘",label:"项目收尾",variants:[
{route:"品质打磨路线",title:"高质量交付即将完成",text:"你与合作伙伴对齐了核心范围，并集中精力完善重点体验。设计方案即将交付，客户还希望后续能够持续获得设计支持。"},
{route:"敏捷交付路线",title:"分阶段上线计划已确定",text:"你与合作伙伴明确了分阶段交付范围和后续安排。设计方案即将交付，客户还希望后续能够持续获得设计支持。"}],
prompt:"最后一轮筹码，你想投入哪项服务成果？",artifact:2,
cards:[["S","整理交付规范","沉淀清晰的规则、模型与复用资产。","合作团队拥有了清晰、可追溯的交付依据。"],["E","提出后续创新","将潜在方向转为可实验的构想。","客户获得了后续合作可探索的方向。"],["Q","校验交付体验","检查反馈、异常与关键任务可用性。","交付成果的完整性与体验品质进一步提升。"],["D","安排交付后验证","约定上线测试和反馈迭代安排。","双方明确了交付后的协作节奏。"]]}
];
const ROUTES=[
 [{name:"用户探索路线",detail:"将用户证据转化为客户可决策的方案",artifact:"用户洞察档案",glyph:"◉"},{name:"商业目标路线",detail:"与合作伙伴对齐业务目标和验证方向",artifact:"业务目标地图",glyph:"◇"}],
 [{name:"体系深化路线",detail:"以结构与共识推进共同评审",artifact:"可复用设计系统",glyph:"▦"},{name:"创新实验路线",detail:"通过差异化方案推动客户决策",artifact:"概念原型集合",glyph:"✳"}],
 [{name:"品质打磨路线",detail:"与协作共识核心范围，保障关键品质",artifact:"精细体验交付包",glyph:"✦"},{name:"敏捷交付路线",detail:"协商需求范围，明确交付节奏",artifact:"敏捷上线计划",glyph:"↗"}]
];
const ENDINGS={"000":"精致体验系统","001":"可持续体验平台","010":"创新体验作品","011":"敏捷体验实验","100":"高价值产品体系","101":"高效业务平台","110":"差异化体验作品","111":"商业创新试验场"};
const PROFILES={
 USQ:{name:"体验雕刻师",en:"THE EXPERIENCE SCULPTOR",quote:"差不多，是差得最多的地方。",desc:"你擅长从用户的真实处境出发，理清复杂信息，再将细节推敲到位。你重视设计被使用时的每一个瞬间。",strength:"对细节敏感，擅长将复杂需求转化为清晰的体验。",blind:"留意过度打磨是否占用了验证和交付的时间。",partner:"敏捷探索家",color:"#3349EE",light:"#D2D9FF",accent:"#C9E974"},
 USD:{name:"体验建筑师",en:"THE EXPERIENCE ARCHITECT",quote:"越复杂的问题，越值得理清楚。",desc:"你擅长理解用户的实际问题，并建立能长期运作的结构。你关心的是解决问题的过程是否清晰、可靠、可落地。",strength:"擅长流程梳理、系统构建和复杂场景落地。",blind:"在建立秩序的同时，给没有确定答案的实验留出空间。",partner:"创意体验家",color:"#3156D7",light:"#DCE5FF",accent:"#ACDFCD"},
 UEQ:{name:"创意体验家",en:"THE CREATIVE EXPERIENCE",quote:"好用只是起点，有趣才值得记住。",desc:"你敏锐地感知用户体验，同时喜欢通过新鲜的表达与交互创造惊喜。你追求有辨识度、有感受力的作品。",strength:"能连接情感体验、创意和设计表现。",blind:"适时确认创意的业务边界、验证成本与实现条件。",partner:"项目操盘手",color:"#A14491",light:"#F2D7EA",accent:"#D7B4FC"},
 UED:{name:"敏捷探索家",en:"THE AGILE EXPLORER",quote:"先做出来，让真实用户说话。",desc:"你喜欢探索未知，愿意在快速实践中理解用户。对你而言，小规模验证往往比漫长的假设论证更有效。",strength:"擅长原型验证、快速试错和跨团队迭代。",blind:"注意把有效经验及时沉淀成可复用的规则。",partner:"体验雕刻师",color:"#087D9A",light:"#C7F0F0",accent:"#C9EA7D"},
 BSQ:{name:"价值架构师",en:"THE VALUE ARCHITECT",quote:"好设计，应该经得起长期检验。",desc:"你重视设计与商业目标之间的关系，并倾向于建立兼顾品质与可持续性的体系。你擅长让设计价值长期生效。",strength:"善于把业务需求、架构和设计质量连接起来。",blind:"避免过早收敛方向，给用户研究和创新保留机会。",partner:"敏捷探索家",color:"#3B7E65",light:"#D5EADB",accent:"#E3EEA4"},
 BSD:{name:"项目操盘手",en:"THE PROJECT STRATEGIST",quote:"让事情真正发生，比什么都重要。",desc:"你能理解业务目标，梳理关键路径并推动不同角色共同交付。你关注有限资源下能够持续产生的真实结果。",strength:"擅长目标收敛、资源统筹和推动落地。",blind:"别让交付节奏掩盖了长期体验和探索机会。",partner:"创意体验家",color:"#5051B9",light:"#DDDDF8",accent:"#EDBE85"},
 BEQ:{name:"创意策略家",en:"THE CREATIVE STRATEGIST",quote:"创意，是商业价值的另一种表达。",desc:"你善于发现业务机会，用差异化创意让产品具有清晰的价值表达。你愿意为有潜力的想法投入深入思考和品质。",strength:"擅长创新提案、差异化策略和设计表达。",blind:"记得用真实用户反馈检验具有吸引力的想法。",partner:"体验建筑师",color:"#B45A37",light:"#F7DBCF",accent:"#E9BC5E"},
 BED:{name:"机会捕手",en:"THE OPPORTUNITY SCOUT",quote:"机会出现的时候，先验证再说。",desc:"你善于捕捉新机会，并用快速原型和实验验证价值。你关注如何将潜在的商业与技术机会变成实际进展。",strength:"擅长业务探索、快速决策和概念落地。",blind:"为成熟机会建立更稳固的体验与体系基础。",partner:"价值架构师",color:"#8552B2",light:"#EBDCF7",accent:"#D0ED8F"}
};

const PORTRAIT_URLS={"USQ":"persona-usq-cbd3ee5e.webp","USD":"persona-usd-263780c2.webp","UEQ":"persona-ueq-baf836bb.webp","UED":"persona-ued-0cb99184.webp","BSQ":"persona-bsq-f644237c.webp","BSD":"persona-bsd-7106f577.webp","BEQ":"persona-beq-a0895cdb.webp","BED":"persona-bed-514c4fea.webp"};
const portraitCache={};
const portraitPromises={};
function loadPortrait(code){
 if(portraitCache[code])return Promise.resolve(portraitCache[code]);
 if(portraitPromises[code])return portraitPromises[code];
 portraitPromises[code]=new Promise(resolve=>{const im=new Image();im.onload=()=>{portraitCache[code]=im;resolve(im)};im.onerror=()=>{delete portraitPromises[code];resolve(null)};im.decoding="async";im.src=PORTRAIT_URLS[code];});return portraitPromises[code];
}
function renderCoverPortraits(){const wrap=$("#coverPersonas");if(!wrap)return;wrap.innerHTML=["USQ","UEQ","BED"].map(c=>'<img class="preview-character" alt="" src="'+PORTRAIT_URLS[c]+'">').join("");}

const TIE_QUESTIONS=[
 {q:"下一次验证优先看",a:["用户反馈","业务成效"]},
 {q:"下一阶段优先做",a:["沉淀设计规则","探索新体验"]},
 {q:"最后一次交付准备",a:["完善关键体验","安排及时上线"]}
];
const PCT=n=>Math.round(n/TOTAL_BUDGET*1000)/10;
const motionReduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
const mobileUI=()=>matchMedia("(max-width:700px), (max-height:500px) and (pointer:coarse)").matches;
let state, activeScene="cover", coverAnim=0, toastTimer=0, selectedChip=null, suppressClick=0, pending=null, drag=null, finalData=null;
const flights=new Map();let cinematic=false,settling=false;
function fresh(){return {round:0,carryIn:0,reserve:0,history:[],routes:[null,null,null],artifacts:[],alloc:Array(budgetFor(0)).fill(null),order:[],ties:{},tieOrder:Array.from({length:3},()=>Math.random()<.5?[0,1]:[1,0]),scores:Object.fromEntries(ASSETS.map(a=>[a.id,0])),project:newProject()};}
state=fresh();

const SCENE_ACCENTS=["#8fa9ff","#86dfdc","#99e5b5","#a8adff","#83b9f6","#c9a1ff","#f3a477","#a5e7d2","#b9e8aa"];
function sceneIndex(i,routeOverride=null){
 if(i===0)return 0;if(i===2)return 3;if(i===4)return 6;
 const gate=(i-1)/2,choice=routeOverride??state.routes[gate]??0;return 1+gate*3+choice;
}
function stageAccent(i,routeOverride=null){return SCENE_ACCENTS[sceneIndex(i,routeOverride)]||"#92a9ff";}
function sceneThumb(i,routeOverride=null,extra=""){return spriteThumb(i,routeOverride,("chapter-sprite-thumb "+extra).trim());}
const SPRITE_CASTS=[
 ["USQ","UEQ","BED"],["USD","USQ","UED"],["BSQ","BED","BSD"],
 ["UEQ","BSQ","USD"],["USQ","USD","BSQ"],["UED","UEQ","BEQ"],
 ["BSD","BED","UED"],["BEQ","USQ","UEQ"],["USD","BSD","UED"]
];
const PARTNER_SPRITES={business:"BED",product:"USD",tech:"BSD",experience:"UEQ"};
function spriteCast(i,routeOverride=null,hero=null){
 const cast=SPRITE_CASTS[sceneIndex(i,routeOverride)]||SPRITE_CASTS[0];
 if(!hero)return cast;
 const others=[...cast,...SPRITE_CASTS[0]].filter((c,j,a)=>c!==hero&&a.indexOf(c)===j);
 return [others[0],hero,others[1]];
}
function spriteEnsemble(i,routeOverride=null,mode="thumb",hero=null){
 const cast=spriteCast(i,routeOverride,hero);
 return '<div class="sprite-scene sprite-'+mode+'" style="--sprite-accent:'+stageAccent(i,routeOverride)+'" aria-hidden="true"><div class="sprite-halo"></div><div class="sprite-fan">'+cast.map((code,j)=>'<div class="sprite-card sprite-card-'+j+'"><img src="'+PORTRAIT_URLS[code]+'" alt="" decoding="async"></div>').join("")+'</div></div>';
}
function spriteThumb(i,routeOverride=null,extra=""){
 return '<img class="'+extra+'" src="'+PORTRAIT_URLS[spriteCast(i,routeOverride)[1]]+'" alt="" decoding="async">';
}
function spritePartner(f){
 return clientPortrait(f.clientId,f.mood,"reward-client-face",f.sparkPlayed?null:(f.previousMood||"attentive"));
}
const ACTION_GLYPHS=["◈","✳","◎","▦"],ACTION_ACCENTS=["#8398ff","#86e6ab","#cfa2ff","#ffb086"];
function chapterMemory(i){if(i===0)return "";const prev=state.history[i-1];if(!prev)return "";const chosen=prev.options.filter(a=>prev.counts[a[0]]>0).sort((a,b)=>prev.counts[b[0]]-prev.counts[a[0]]);if(!chosen.length)return "";
 const strongest=chosen[0],more=chosen[1]&&prev.counts[chosen[1][0]]===prev.counts[strongest[0]]?"、"+chosen[1][1]:"";
 const latest=state.artifacts.filter(Boolean).at(-1);
 return '<div class="scene-memory"><span>上一幕</span><div><strong>'+strongest[1]+more+'</strong><p>'+strongest[3]+(latest?' 已收集'+latest.artifact+'。':'')+'</p></div></div>';
}

/* Read-only feedback layer. Uses paid-in principal and actual feedback; never changes game state. */
const FX_ASSET_COLORS={U:"#91bdff",B:"#85e8b2",S:"#bcaaff",E:"#ef9ed7",Q:"#ffc596",D:"#83e4ec"};
const fxColor=id=>FX_ASSET_COLORS[id]||"#cfe9ef";
function maturityChapter(id,threshold,beforeRound){
 let total=0;
 for(const f of state.project.history){if(f.round>=beforeRound)break;total+=f.counts[id]||0;if(total>=threshold)return f.round;}
 return null;
}
function bonusFields(f){
 const fields={};
 function add(id,color,kind,glyph){if(!id)return;const old=fields[id];fields[id]={color:old?old.color:color,kind:old?old.kind+" "+kind:kind,glyph:kind==="reuse"?glyph:old?.glyph||glyph};}
 if(f.synergy)add(f.synergy.field,fxColor(SYNERGIES.find(x=>x.id===f.synergy.id)?.assets[0]),"synergy","✳");
 if(f.reuse)add(Object.keys(PROJECT_EFFECTS[f.reuse.id]||{})[0],fxColor(f.reuse.id),"reuse",byId[f.reuse.id]?.glyph||"◎");
 if(f.opportunity)add(f.opportunity.field,"#f5d08e","opportunity","✦");
 return fields;
}
function assetVisualPreview(c,e,prior){
 const pair=synergyFor(c,e.round);
 const reuse=ASSETS.filter(a=>(prior[a.id]||0)>=4&&(c[a.id]||0)>0).sort((a,b)=>Number(e.targets.includes(b.id))-Number(e.targets.includes(a.id))||c[b.id]-c[a.id]||prior[b.id]-prior[a.id])[0]||null;
 return {pair,reuse};
}
function syncAssetVisuals(landed){
 if(activeScene!=="game"||pending)return;
 const p=state.project,e=p.events.find(x=>x.round===state.round);if(!e)return;
 const c=countsFor(landed),{pair,reuse}=assetVisualPreview(c,e,p.principal);
 for(const opt of state.order){
  const id=opt[0],card=document.querySelector("[data-card='"+id+"']");if(!card)continue;
  const mature=p.principal[id]>=4,active=reuse?.id===id,linked=Boolean(pair?.assets.includes(id));
  card.style.setProperty("--asset-fx",fxColor(id));
  card.classList.toggle("asset-mature",mature);
  card.classList.toggle("asset-mature-deep",mature&&p.principal[id]>=8);
  card.classList.toggle("asset-echoing",active);
  card.classList.toggle("asset-linked",linked);
  if(linked){const mate=pair.assets.find(x=>x!==id);card.style.setProperty("--asset-mate",fxColor(mate));}
 }
 // Highlight the exact chapter that earned the mature asset (or unlocked this opportunity).
 const origins=new Map();
 if(e.opportunity)origins.set(e.opportunity.earnedAt,"#f5d08e");
 if(reuse){const origin=maturityChapter(reuse.id,p.principal[reuse.id]>=8?8:4,state.round);if(origin!==null)origins.set(origin,fxColor(reuse.id));}
 for(let j=0;j<rounds.length;j++){
  const stage=document.querySelector('[data-fx-chapter="'+j+'"]');if(!stage)continue;
  const color=origins.get(j);stage.classList.toggle("asset-origin",!!color);if(color)stage.style.setProperty("--origin-color",color);
 }
 const world=$("#sceneWorld");if(world&&world.dataset?.world==="true"){
  world.classList.toggle("asset-scene-active",Boolean(pair||reuse||e.opportunity));
  world.style.setProperty("--asset-scene-tone",pair?fxColor(pair.assets[0]):reuse?fxColor(reuse.id):"#f5d08e");
  const effects={};
  if(pair)effects[pair.field]=fxColor(pair.assets[0]);
  if(reuse)effects[Object.keys(PROJECT_EFFECTS[reuse.id])[0]]=fxColor(reuse.id);
  if(e.opportunity)effects[e.opportunity.field]="#f5d08e";
  PROJECT_FIELDS.forEach(x=>{
   const node=world.querySelector('[data-project-field="'+x.id+'"]');if(!node)return;
   node.classList.toggle("asset-potential",!!effects[x.id]);if(effects[x.id])node.style.setProperty("--return-color",effects[x.id]);
  });
 }
}
function returnSourceHTML(id,side,origin=null,strength=0,banked=false){
 const a=byId[id];if(!a)return "";
 const history=origin!==null&&origin>=0&&origin<state.round;
 return '<span class="flow-conduit '+side+'" style="--source-color:'+fxColor(id)+'"><i></i><i></i></span><span class="flow-source '+side+(history?' has-origin':'')+(strength>=2?' twice':'')+(banked?' banked':'')+'" style="--source-color:'+fxColor(id)+'">'+(history?spriteThumb(origin,null,"flow-origin-image"):"")+'<span class="flow-source-face"><b>'+a.glyph+'</b></span><i></i><i></i></span>';
}
function newlyMatured(f){
 return ASSETS.flatMap(a=>{
  const before=state.project.history.filter(h=>h.round<f.round).reduce((n,h)=>n+(h.counts[a.id]||0),0),after=before+(f.counts[a.id]||0);
  return before<8&&after>=8?[{id:a.id,strength:2}]:before<4&&after>=4?[{id:a.id,strength:1}]:[];
 });
}
function rewardFlowHTML(f){
 const banked=newlyMatured(f);
 const earned=f.synergy||f.opportunity?SYNERGIES.find(x=>x.id===(f.synergy?.id||f.opportunity?.id)):null;
 if(!earned&&!f.reuse&&!banked.length)return "";
 let left="",right="";
 if(earned){
  for(let j=0;j<earned.assets.length;j++){
   const id=earned.assets[j],from=f.reuse?.id===id?maturityChapter(id,f.reuse.strength===2?8:4,f.round):f.opportunity?.id===earned.id?f.opportunity.earnedAt:null;
   const node=returnSourceHTML(id,j?"flow-right":"flow-left",from,f.reuse?.id===id?f.reuse.strength:(banked.find(x=>x.id===id)?.strength||0),banked.some(x=>x.id===id));
   if(j)right=node;else left=node;
  }
 }else if(f.reuse){
  const origin=maturityChapter(f.reuse.id,f.reuse.strength===2?8:4,f.round);
  left=returnSourceHTML(f.reuse.id,"flow-left",origin,f.reuse.strength);
  right=returnSourceHTML(f.reuse.id,"flow-right",null,f.reuse.strength,banked.some(x=>x.id===f.reuse.id));
 }else {
  right=returnSourceHTML(banked[0].id,"flow-right",null,banked[0].strength,true);
  if(banked.length>1)left=returnSourceHTML(banked[1].id,"flow-left",null,banked[1].strength,true);
 }
 const kind=earned?"flow-fusion":f.reuse?"flow-echo":"flow-store";
 return '<div class="reward-asset-flow '+kind+(f.reuse?' has-reuse':'')+(f.opportunity?' has-opportunity':'')+'" aria-hidden="true">'+left+right+'<span class="flow-core-halo"></span><span class="flow-core-halo delay"></span></div>';
}

function sceneProgress(i){
 return rounds.map((r,j)=>{let known=j<=i,done=j<i,active=j===i;let route=known&&getView(j).route?getView(j).route:"";
 return '<div class="phase journey-phase '+(done?"done":active?"active":"locked")+'" data-fx-chapter="'+j+'" '+(active?'aria-current="step"':"")+'><div class="journey-thumb">'+(known?sceneThumb(j):'<span class="journey-lock">'+(j+1)+'</span>')+(done?'<span class="journey-check">✓</span>':"")+'</div><div class="journey-caption"><span class="phase-name">'+r.phase+'</span>'+(route?'<small>'+route+'</small>':'<small>第 '+(j+1)+' 章</small>')+'</div><span class="bar"></span></div>';
 }).join("");
}
function worldModules(){return state.order.map((a,j)=>'<div class="world-module" data-module="'+a[0]+'" style="--module-color:'+ACTION_ACCENTS[j]+';--amount:0" title="'+a[1]+'"><span class="world-module-symbol">'+ACTION_GLYPHS[j]+'</span><span class="world-module-label">'+a[1]+'</span><span class="world-pips"><i></i><i></i><i></i><i></i></span></div>').join("");}
function sceneWorld(r,i){
 const m=state.project.meters,mood=sceneMood(i),e=state.project.events.find(x=>x.round===i)||projectEvent(i);
 return '<figure class="scene-world" id="sceneWorld" data-world="true" data-mood="'+mood+'" style="--stage-accent:'+stageAccent(i)+';--world-power:0;'+sceneStateStyle(m)+'"><div class="world-picture world-sprite-picture" id="worldPicture" aria-hidden="true">'+spriteEnsemble(i,null,"world")+'</div><div class="world-vignette"></div><div class="world-lights"></div><div class="world-project-nodes" id="worldBuild" aria-label="已锁定的项目状态">'+worldProjectHTML(m)+'</div></figure>';
}
/* Project simulation: independent of the six personality asset totals. */
const PROJECT_FIELDS=[
 {id:"evidence",name:"用户证据",color:"#91d2ff",levels:["待积累","初步线索","形成依据","证据积累充分"]},
 {id:"agreement",name:"共识积累",color:"#86e6ab",levels:["待积累","初步对齐","形成共识基础","共识基础扎实"]},
 {id:"solution",name:"方案积累",color:"#c5a5ff",levels:["待起步","方向初现","方案成形","资产扎实"]},
 {id:"delivery",name:"交付进度",color:"#f2b58a",levels:["待准备","准备中","待验收","验收完成"]}
];
const PROJECT_EFFECTS={U:{evidence:2,agreement:1},B:{agreement:2,delivery:1},S:{solution:2,agreement:1},E:{solution:2,evidence:1},Q:{solution:2,delivery:1},D:{delivery:2,agreement:1}};

// Principal is tracked solely from paid-in T. Reuse and synergy never create personality points.
const SYNERGIES=[
 {id:"UE",assets:["U","E"],name:"洞察 × 创新",field:"evidence",opportunity:"试点开放"},
 {id:"BS",assets:["B","S"],name:"商业 × 逻辑",field:"agreement",opportunity:"资产复用"},
 {id:"QD",assets:["Q","D"],name:"品质 × 交付",field:"delivery",opportunity:"验收提速"}
];
const CORE_GOALS={
 brief:["B","S"],"business-growth":["B"],"business-clarify":["B"],
 "user-evidence":["U"],"user-placeholder":["U"],
 "review-unresolved":["S","D"],"review-user":["S","E"],"review-business":["S","D"],
 "experiment-remedy":["E","U"],"experiment-pilot":["E","B"],
 "system-remedy":["S","B"],"system-library":["S"],
 "change-pressure":["B","D"],"change-feasibility":["U","D"],"change-experiment":["U","B"],"change-system":["B","Q"],
 "handoff-staged":["D"],"handoff-quality-check":["Q"],"handoff-readiness":["D"],"handoff-agile":["D"],"handoff-quality":["Q"]
};
// A past issue may only be repaired by a semantically relevant action in a later stage.
const REPAIR_WINDOWS={
 brief:{1:["B"],2:["S"],3:["B","S"],4:["B"]},
 "business-growth":{3:["B"],4:["B"]},"business-clarify":{3:["B"],4:["B"]},
 "user-evidence":{3:["U"],4:["U"]},"user-placeholder":{3:["U"],4:["U"]},
 "review-unresolved":{3:["S"],5:["S","D"]},"review-user":{3:["S","E"],5:["S"]},"review-business":{3:["S","B"],4:["B","D"],5:["S","D"]},
 "experiment-remedy":{4:["U","B"],5:["E"]},"experiment-pilot":{4:["U","B"],5:["E"]},
 "system-remedy":{4:["B"],5:["S"]},"system-library":{4:["B"],5:["S"]},
 "change-pressure":{5:["D"]},"change-feasibility":{5:["D"]},"change-experiment":{5:["E","D"]},"change-system":{5:["S","Q"]}
};
const UNLOCK_EVENTS={
 UE:{"user-evidence":["试点开放","前期洞察与创新形成了新机会，客户开放小范围试验。"],"experiment-pilot":["试点加速","已有验证基础，创新实验可以更快推进。"],"change-experiment":["试点扩展","前期试验积累赢得了新的探索机会。"]},
 BS:{"business-growth":["试点开放","共识与规则形成了基础，客户开放试点资源。"],"system-library":["资产复用","前期共识与结构积累带来了共建机会。"],"change-system":["复用新场景","前期设计资产可以支持新场景的验证。"]},
 QD:{"handoff-quality":["验收提速","品质校验与交付准备已形成积累，客户愿意加快验收。"],"handoff-agile":["验收提速","已有体验与交付基础，客户愿意加快验收。"],"handoff-readiness":["提前交接","此前积累带来了提前核验的机会，仍需确认交接安排。"]}
};
function assetVector(){return Object.fromEntries(ASSETS.map(a=>[a.id,0]));}
function newProject(){return{meters:{evidence:0,agreement:0,solution:0,delivery:0},events:[],history:[],principal:assetVector(),synergyLedger:[],opportunities:[]};}
function projectLevel(n){return n===0?0:n<6?1:n<14?2:3;}
// Asset accumulation is not acceptance. Evaluate the same event ledger at the
// historical round shown by each scene, so later repairs never rewrite past feedback.
function projectClosure(p,through=p.history.length-1){
 const events=p.events.filter(e=>e.round<=through);
 const open=events.filter(e=>e.resolvedAt===null||e.resolvedAt>through);
 const final=events.find(e=>e.round===rounds.length-1);
 const finalConfirmed=Boolean(final&&final.resolvedAt!==null&&final.resolvedAt<=through);
 return {open,settled:events.length-open.length,finalConfirmed,accepted:finalConfirmed&&open.length===0,partial:finalConfirmed&&open.length>0};
}
function projectDisplayLevel(field,values,through=state.project.history.length-1,p=state.project){
 if(field!=="delivery")return projectLevel(values[field]);
 const c=projectClosure(p,through);
 if(c.accepted)return 3;
 if(c.partial||values.delivery>=6)return 2;
 return values.delivery>0?1:0;
}
function projectDisplayLabel(field,lv,through,p=state.project){
 if(field.id==="delivery"&&lv===2&&projectClosure(p,through).partial)return "阶段验收 · 待闭环";
 return field.levels[lv];
}
function activeIssues(){return state.project.events.filter(e=>e.resolvedAt===null);}
/* Fictional clients: identity, previous interactions and emotion are narrative-only. */
const CLIENTS={
 business:{name:"价值伙伴",role:"价值伙伴",color:"#9ce6b6",voice:{U:"你愿意先理解客户实际遇到的问题，这让业务判断有了更扎实的起点。",B:"你把业务目标和设计取舍放在一起考虑，沟通起来顺畅多了。",S:"你把复杂的问题拆开了，我们更容易一起做决定。",E:"你带来了新的思路，也让我们看见值得继续探索的方向。",Q:"你对体验细节的关注，让我感受到你对这个项目的用心。",D:"你主动把事情往前推，对我们控制项目节奏很有帮助。"}},
 product:{name:"协作伙伴",role:"协作伙伴",color:"#99c9ff",voice:{U:"谢谢你把用户的真实困难带进讨论，这正是我们需要的视角。",B:"你把业务诉求和产品选择联系起来了，接下来我们可以一起聚焦。",S:"你愿意把规则和范围梳理清楚，这给我们之后的协作减轻了不少负担。",E:"这些新的探索让我很期待，我们可以一起验证它们。",Q:"你考虑到了用户真正使用时的细节，真的很难得。",D:"你主动给了可讨论的版本和安排，项目推进起来更踏实了。"}},
 tech:{name:"实现伙伴",role:"实现伙伴",color:"#8bdfdf",voice:{U:"你先把真实使用场景讲明白了，这对我们理解需求很有帮助。",B:"谢谢你考虑了价值和实现边界，这能帮助我们更好地判断优先级。",S:"我很欣赏你主动梳理规则的做法，团队成员最需要这样的清晰度。",E:"你的新想法值得尝试，我们可以一起把它拆成可验证的部分。",Q:"你把体验质量放在心上了，关键状态的细节值得团队重视。",D:"你主动考虑了落地节奏和交接，跟这样的伙伴协作很安心。"}},
 experience:{name:"体验伙伴",role:"体验伙伴",color:"#c6a9ff",voice:{U:"你认真看见了用户的问题，这份洞察很有价值。",B:"你愿意同时考虑业务与体验，让设计方向更有说服力。",S:"你把复杂体验变得更有秩序，这种能力对长期设计很重要。",E:"我喜欢你敢于尝试新方向的思路，让项目有了更多可能性。",Q:"你没有忽略那些细小却重要的体验，这份专注值得认可。",D:"你让设计从想法变成了可以讨论的行动，团队会很感谢你。"}}
};
const CLIENT_EVENT_MAP={
 brief:"product", "business-growth":"business", "business-clarify":"business",
 "user-evidence":"experience","user-placeholder":"experience",
 "review-unresolved":"product","review-user":"experience","review-business":"business",
 "experiment-remedy":"experience","experiment-pilot":"experience","system-remedy":"tech","system-library":"tech",
 "change-pressure":"product","change-feasibility":"tech","change-experiment":"business","change-system":"tech",
 "handoff-staged":"product","handoff-quality-check":"experience","handoff-readiness":"tech","handoff-agile":"product","handoff-quality":"experience"
};
const CLIENT_EMOTIONS={attentive:{name:"期待",color:"#a8c7eb"},warm:{name:"认可",color:"#a4e8c1"},delighted:{name:"欣喜",color:"#f5d5a0"}};
function clientKey(e){return CLIENT_EVENT_MAP[e.id]||"product";}
function clientMood(e,i=e.round){
 const key=clientKey(e),past=state.project.events.filter(x=>x.round<i&&clientKey(x)===key);
 const pending=past.some(x=>x.resolvedAt===null);
 const closed=past.filter(x=>x.resolvedAt!==null).length;
 return pending?"attentive":closed>=2?"delighted":closed>0?"warm":"attentive";
}
const CLIENT_FACE_POS={
 BED:["53%","40%"], USD:["55%","40%"], BSD:["49%","37%"], UEQ:["56%","39%"]
};
function clientPortrait(key,mood,cls="",fromMood=null){
 const c=CLIENTS[key]||CLIENTS.product,kind=CLIENT_EMOTIONS[mood]?mood:"attentive",emotion=CLIENT_EMOTIONS[kind],code=PARTNER_SPRITES[key]||"USD";
 const face=CLIENT_FACE_POS[code],reaction=fromMood&&fromMood!==kind?" sprite-mood-change":"";
 return '<div class="client-portrait sprite-partner mood-avatar '+cls+reaction+'" data-emotion="'+kind+'" role="img" aria-label="'+c.name+'，'+emotion.name+'" style="--client-color:'+emotion.color+';--face-x:'+face[0]+';--face-y:'+face[1]+'"><div class="mood-portrait-crop" aria-hidden="true"><div class="mood-portrait-art"><img class="portrait-current" src="'+PORTRAIT_URLS[code]+'" alt="" decoding="async"><i class="mood-mouth"></i></div></div><i class="mood-spark mood-spark-a" aria-hidden="true"></i><i class="mood-spark mood-spark-b" aria-hidden="true"></i></div>';
}
function sceneClientHTML(key,mood,previous=null){
 return clientPortrait(key,mood,"scene-client-face",previous);
}
function leadingAssets(counts){return ASSETS.filter(a=>(counts[a.id]||0)>0).sort((a,b)=>(counts[b.id]||0)-(counts[a.id]||0));}
function reactionFor(e,f){
 const key=clientKey(e),c=CLIENTS[key],lead=leadingAssets(f.counts)[0],success=f.eventStatus==="resolved",old=f.repaired.length;
 const mood=success&&(old>0||f.opportunity||f.openIds.length===0)?"delighted":success||old>0||f.synergy?"warm":"attentive";
 let line=lead?c.voice[lead.id]:"谢谢你认真参与了这次讨论。";
 if(success&&old>0)line+=" 之前还留着的事项也得到了推进，辛苦了。";
 else if(success)line+=e.round===5?" 这一路的配合我们都看在眼里，谢谢你。":" 我们可以带着这份成果继续往下走。";
 else if(old>0)line+=" 之前的关注已经有了进展，这次的事项我们再一起跟进。";
 else line+=" 还有一件事需要继续确认，我们下一步一起处理。";
 return {clientId:key,mood,previousMood:e.initialMood||"attentive",appreciation:line};
}
function worldProjectHTML(values,before=null,benefits={},through=state.project.history.length-1){
 const icons={evidence:"◎",agreement:"◇",solution:"▦",delivery:"↗"};
 return PROJECT_FIELDS.map(f=>{const lv=projectDisplayLevel(f.id,values,through),old=before?projectDisplayLevel(f.id,before,through-1):lv,bonus=benefits[f.id];
  return '<div data-project-field="'+f.id+'" class="world-project-node '+(lv?'lit':'')+(lv>old?' just-lit':'')+(bonus?' asset-return':'')+'" style="'+(bonus?'--return-color:'+bonus.color+';':"")+'--node-color:'+f.color+';--node-level:'+lv+'" aria-label="'+f.name+'：'+projectDisplayLabel(f,lv,through)+'"><div class="node-orb" aria-hidden="true"><span>'+icons[f.id]+'</span></div><small>'+f.name+'</small><span class="node-pips" aria-hidden="true">'+[1,2,3].map(j=>'<i class="'+(j<=lv?'on':'')+'"></i>').join("")+'</span></div>';
 }).join("");
}
function sceneStateStyle(values){return PROJECT_FIELDS.map(f=>'--lit-'+f.id+':'+(projectDisplayLevel(f.id,values)/3).toFixed(2)).join(";");}
function sceneMood(i){const open=activeIssues().filter(e=>e.round<i).length;return open>=2?"pressure":i>0?"opportunity":"neutral";}
function repaintProjectScene(f){
 if(!f||activeScene!=="game")return;
 const world=$("#sceneWorld");if(!world||world.dataset?.world!=="true")return;
 PROJECT_FIELDS.forEach(x=>world.style.setProperty("--lit-"+x.id,projectDisplayLevel(x.id,f.after,f.round)/3));
 world.dataset.mood=f.openIds.length>=2?"pressure":"opportunity";
 const reward=achievementFor(f,f.round);world.style.setProperty("--reward-tone",reward.color);
 if(!f.visualised){f.visualised=true;world.classList.remove("scene-lumen");void world.offsetWidth;world.classList.add("scene-lumen");}
 const nodes=$("#worldBuild");if(nodes)nodes.innerHTML=worldProjectHTML(f.after,f.before,bonusFields(f),f.round);
}

const SCENE_COPY={
 brief:["未知的起点","客户委托你设计面向年轻人的资产管理体验，但目标、用户需求与范围尚未对齐。"],
 "business-growth":["机会窗口","前期共识换来了试点资源，客户希望先验证一个高频场景。"],
 "business-clarify":["寻找共同方向","客户同时关注使用增长和体验改善，但试点资源有限。"],
 "user-evidence":["真实的线索","前期调研发现用户难以判断可用资产，需要把发现变成设计方案。"],
 "user-placeholder":["雾中的线索","少量访谈发现用户难以判断可用资产，但这一假设尚未充分验证。"],
 "review-unresolved":["分歧浮现","上次未确认的目标和范围再次被提出，下一次评审即将开始。"],
 "review-user":["两种体验的交汇","客户希望保留成熟界面，体验团队则希望重构关键流程。"],
 "review-business":["有限资源，多种可能","客户希望优先支持业务目标，体验团队提出另一条创新方向。"],
 "experiment-remedy":["让灵感可验证","新的设计构想已形成，客户认可潜力，但还缺少验证依据。"],
 "experiment-pilot":["新可能已开启","前期投入赢得试点空间，你有机会将新概念推进一步。"],
 "system-remedy":["重建秩序","评审中的规则与方案仍有冲突，客户期待可持续使用的设计成果。"],
 "system-library":["连接更大的体系","前期成果获得认可，客户希望下一阶段也能复用这些设计。"],
 "change-pressure":["计划之外","临近交付，客户提出新增需求，但剩余设计资源有限。"],
 "change-feasibility":["探索新的边界","客户提出新场景，希望在原定交付时间内判断是否可行。"],
 "change-experiment":["探索版图扩大","前期概念获得认可，客户希望把试点扩展到另一个场景。"],
 "change-system":["积累带来新机会","前期积累已具备复用条件，客户提出了新的适用场景。"],
 "handoff-staged":["分阶段启程","前期协商形成了阶段成果，客户等待分批验收与后续安排。"],
 "handoff-quality-check":["最后一道校验","核心体验已经成形，客户期待可靠的交付成果与后续支持。"],
 "handoff-readiness":["从设想到现实","设计方案已经成形，但部分交接事项仍需明确。"],
 "handoff-agile":["准备启航","上线范围已明确，客户期待有序交接并持续获得支持。"],
 "handoff-quality":["作品即将落成","设计方案即将交付，客户期待高质量成果与后续服务。"]
};

const DECISION_PROMPTS=[
 "面对尚不明确的需求，你会优先投入哪些工作？",
 "如何将当前发现转化为可验证的设计方案？",
 "面对分歧，你会如何推进共同评审？",
 "你会怎样利用额外资源，为客户创造更多价值？",
 "面对临时变化，有限的资源应优先投入哪里？",
 "最后的资源，你希望用来完成哪些成果？"
];
const BRANCH_PROMPTS={
 "business-growth":"面对试点机会，你会如何投入资源验证方向？",
 "business-clarify":"面对不同目标，你会如何推进下一版方案？",
 "user-evidence":"如何把用户发现转化为可验证的设计方案？",
 "user-placeholder":"面对尚不确定的用户发现，你会如何推进方案？",
 "review-unresolved":"面对再次出现的分歧，你会如何推进评审？",
 "experiment-pilot":"你会如何投入额外资源，把新概念推进一步？",
 "system-library":"你会如何投入额外资源，扩大已有设计的价值？",
 "change-experiment":"面对试点扩展，你会优先投入哪些工作？",
 "change-system":"面对新的复用机会，你会优先投入哪些工作？",
 "handoff-staged":"面对分批验收，你会如何投入最后的资源？"
};
function baseProjectEvent(i,routeOverride=null){
 const old=state.project.events.find(e=>e.round===i);if(old)return old;
 const m=state.project.meters,open=activeIssues(),prev=state.project.history.at(-1),route=routeOverride??state.routes[Math.floor((i-1)/2)];
 const from=prev?prev.clientShort:"";
 const e=(id,title,text,quote,focus,targets,done,wait)=>({id,round:i,title:SCENE_COPY[id]?.[0]||title,text:SCENE_COPY[id]?.[1]||text,quote,focus,targets,need:2,done,wait,resolvedAt:null,from});
 if(i===0)return e("brief","合作伙伴发来一份模糊需求","合作伙伴希望年轻用户更好地管理资产，业务、科技和设计团队对目标还有分歧。你作为外部设计服务伙伴，接下了这个项目。","先别急着出稿。我们希望这次能找到一个大家都认可的方向。","确认项目目标与验收边界",["B","S"],"客户确认了目标与交付边界，后续可以围绕共同范围讨论。","客户保留了对需求范围的确认意见，后续评审可能追加澄清。");
 if(i===1){
  if(route===1){
   if(m.agreement>=5)return e("business-growth","价值伙伴开放了试点数据","启动会上建立的业务共识换来了试点机会。客户愿意先验证一个高频体验场景，但需要明确验证口径和体验指标。","我们可以给试点资源，先把哪个场景值得做讲清楚。","形成可验证的试点目标",["B","D"],"价值伙伴同意按试点指标推进，下一次评审将聚焦验证成果。","试点仍待确认，业务团队要求在评审时补充判断依据。");
   return e("business-clarify","业务目标尚未形成共识","你选择了商业目标路线，但首轮投入未形成充分的业务依据。不同协作团队提出了不同的目标，评审材料需要先明确取舍。","新增使用率还是客户留存？先给我们一个可以讨论的方案。","确认业务重点并提出验证方案",["B","D"],"双方确认试点优先级，目标分歧得到收敛。","目标分歧仍在，客户将把业务取舍带到正式评审。");
  }
  if(m.evidence>=4)return e("user-evidence","研究发现了一处真实痛点","启动阶段的用户投入让访谈得以开展。用户反复提到难以判断可用资源，客户开始关注这个具体场景。","这个发现有意思，能不能把问题变成看得见的体验？","验证发现与关键体验",["U","Q"],"用户洞察被转成可讨论的体验方案，客户接受以真实场景作为评审依据。","用户证据已收集，但与方案之间的关系仍待说明。");
  return e("user-placeholder","用户研究需要补一轮验证","你选择用户探索路线，但前期留给用户研究的资源有限。现有发现来自少量访谈，客户提醒不能过早将假设当结论。","我认可方向，最好再明确一下这到底是不是普遍问题。","补充用户依据与快速验证",["U","D"],"客户收到补充验证及原型，允许带着明确的假设进入评审。","研究假设尚未被充分验证，评审中将保留这一风险。");
 }
 if(i===2){
  if(open.length>=2)return e("review-unresolved","客户把未确认事项带回评审","前两章仍有"+open.length+"项客户关注待跟进。客户拉上业务和实现团队一起开会，希望本轮把悬而未决的内容转化成可决策事项。","方向我可以接受，但需要明确哪些已确认，哪些还要验证。","整理分歧与阶段评审范围",["S","D"],"共识及待确认清单获得认可，评审会议可以按范围推进。","评审决策仍有依赖事项，后续增值服务将先解决这些问题。");
  if(state.routes[0]===0)return e("review-user","体验方向进入共同评审","用户路线获得了阶段反馈。业务希望保留现有页面，体验团队希望重新设计关键流程，本次要决定如何兼顾两方诉求。","用户的困难我理解了，改动范围和收益能否摆到一起比较？","把体验分歧转成可比较方案",["S","E"],"两种方向及约束被明确呈现，客户可以决定深化或创新实验。","方案取舍仍待确认，下一章需拿出更具体的验证材料。");
  return e("review-business","两个协作方向争夺试点资源","商业路线使客户开始围绕业务价值讨论方案。两个团队希望优先实施各自的场景，实现团队提醒当前只有一个试点名额。","我们需要一个有依据的优先级，并能说服另一组同事。","收敛评审范围与实施条件",["S","D"],"客户确认试点重点，并将另外的方向列入后续计划。","试点优先级尚未达成一致，下一章要继续处理相关依赖。");
 }
 if(i===3){
  const blocked=(prev&&prev.eventStatus==="open")||open.length>=2;
  if(route===1){
   return blocked?e("experiment-remedy","客户要求一次补充验证","评审仍有分歧。客户愿意给创新方向一次小规模试验机会，但要求先把重点假设、用户及业务价值说明清楚。","可以探索，但我们需要知道新体验要验证什么。","明确创新体验及用户验证",["U","E"],"关键假设和验证范围已形成，客户允许创新方案继续深化。","创新方向暂列探索项，客户希望交付前补齐验证依据。"):e("experiment-pilot","客户为概念原型开放实验机会","评审意见已经收敛，AI帮助快速构建多个概念。客户提出可以安排一个小范围试点，期待你主动提供后续实验方案。","这次不妨多走一步，给我们一个可验证的创新提案。","形成试点创新体验与价值假设",["B","E"],"实验提案得到认可，客户将创新体验列入下一阶段合作议题。","客户保留概念成果，试点计划仍需补充价值判断。");
  }
  return blocked?e("system-remedy","实现团队要求先厘清设计规则","共同评审留下待确认事项。AI整理出历史规范和反馈，实现团队希望把冲突的规则先转成统一决策依据。","请先把不同版本的规则对齐，避免后面反复返工。","澄清业务约束与服务规范",["B","S"],"规则及业务约束得到明确，后续变更有共同依据。","部分规则仍待确认，后续需求变更需要补充边界判断。"):e("system-library","客户提出共建设计资产","前一轮评审形成了可以延续的方向。AI帮助梳理项目规范，客户主动提出共建可复用设计资产。","这套东西如果能留下来，其他产品也许可以用。","沉淀可复用规范与价值分析",["B","S"],"合作伙伴认可共建规范的价值，后续项目可以沿用本次服务资产。","合作伙伴认可现有方案，规范复用计划待下一轮补齐。");
 }
 if(i===4){
  if(open.length>=2||m.agreement<7)return e("change-pressure","临时变更叠加了未决事项","交付临近，客户新增新场景总览需求，同时还有"+open.length+"项客户关注待跟进。原计划承压，需要再次谈清范围、依赖和节奏。","这项也想本周一起上，之前待确认的内容麻烦一并给我们结论。","协商变更价值与阶段范围",["B","D"],"新增需求拆出可交付范围，客户接受分阶段安排。","范围仍有争议，交付复盘将以待确认清单进行验收。");
  if(m.solution<10)return e("change-feasibility","客户要求补做新增场景的可行性评估","业务希望增加体验场景，但当前方案储备还有限。实现团队提出先核实体验差异和实现边界，避免直接扩大建设范围。","我们希望增加功能，但这周能交到什么程度需要先确认。","核实新增体验与交付安排",["U","D"],"客户确认新增场景的可行性与交付节奏，新增需求进入明确的阶段计划。","新增事项先保留为候选，交付时需进一步确认实现条件。");
  if(state.routes[1]===1)return e("change-experiment","试点扩展带来新请求","创新概念获得关注，合作伙伴希望将个性化提醒一并纳入试点。原有共识提供了沟通基础，新增内容仍需验证价值与实现可行性。","我们想把创新场景扩一下，有哪些体验必须保住？","核实新增体验价值与交付边界",["U","B"],"客户确认新增场景的优先级，试点扩展被限定在明确范围。","扩展需求仍以候选项保留，交付时需说明未纳入原因。");
  return e("change-system","新业务希望复用现有体系","一位新价值伙伴看到了共建成果，想在同一周增加一项相似场景。客户同意先判断是否可以复用，避免打乱已有交付。","能否沿用现有规则快速覆盖？如果有差异，先告诉我们。","评估复用范围并保障核心体验",["B","Q"],"新增场景的复用边界得到确认，交付可继续按约定推进。","复用差异还没有确认，复盘时要保留待核验事项。");
 }
 if(i===5){
  if(open.length>=2||prev?.eventStatus==="open")return route===1?e("handoff-staged","客户要求分阶段验收清单","你选择敏捷交付路线，但仍有"+open.length+"项关注待闭环。客户同意优先确认可交付部分，剩余事项需明确归属与后续节奏。","可以先验收这一批，但请说清楚未完成事项由谁跟、什么时候确认。","完成交付说明与后续跟进",["S","D"],"客户确认阶段交付范围，按清单更新交接安排。","部分验收依赖仍未确认，需要在复盘中保留后续安排。"):e("handoff-quality-check","客户增加了交付前联合核验","你选择品质打磨路线，但仍有"+open.length+"项客户关注待闭环。客户邀请业务和实现团队一起核验规则、体验与未确认范围。","这次先确认关键体验和规则，剩余问题在验收单上留痕。","完善交付校验与规则说明",["S","Q"],"客户确认已核验的交付范围，按清单安排后续事项。","核验仍有待确认项，客户希望后续补充相关交付依据。");
  if(m.delivery<8)return e("handoff-readiness","客户要求补齐交接准备","本次项目已形成设计成果，但前期交付准备相对有限。客户邀请实现团队共同核对交接材料及责任安排。","成果我们认可，请再明确版本、规则和后续对接人。","补充交接规则与协作计划",["S","D"],"交接清单与责任安排已确认，客户可以接收本次阶段成果。","交接事项还需补齐，客户会将其列入后续跟进安排。");
  return route===1?e("handoff-agile","客户确认上线节奏","双方已建立清晰的范围共识。客户期待在本轮完成上线交接，同时将试点经验整理为下一阶段的协作安排。","这次可以继续按计划推进，后面我们怎么及时收到反馈？","明确交付跟进与可持续规则",["S","D"],"客户确认交付后的协作节奏，并接受本次阶段成果。","客户认可阶段成果，最终交接及跟进机制仍需确认。"):e("handoff-quality","客户邀请你做成果复盘","核心范围得到了确认，设计方案即将交付。客户希望看到可复用的设计资产，以及本次重点体验的校验结果。","前面的讨论很有价值，这次希望把质量和经验一并留下来。","完成关键体验校验与服务沉淀",["S","Q"],"客户确认关键体验及交付成果，邀请团队继续交流复用经验。","合作伙伴认可当前设计成果，部分校验或经验沉淀事项留待跟进。");
 }
 return e("unknown","继续推进","","","",["S","D"],"已回应。","待确认。");
}
function projectEvent(i,routeOverride=null){
 const old=state.project.events.find(e=>e.round===i);if(old)return old;
 const e=baseProjectEvent(i,routeOverride);e.core=CORE_GOALS[e.id]||e.targets;
 const unlocked=state.project.synergyLedger.find(x=>x.round<i&&x.usedAt===null&&UNLOCK_EVENTS[x.id]?.[e.id]);
 if(unlocked){const def=SYNERGIES.find(x=>x.id===unlocked.id),copy=UNLOCK_EVENTS[unlocked.id][e.id];e.opportunity={id:unlocked.id,name:copy[0],field:def.field,earnedAt:unlocked.round};e.title=copy[0];e.text=copy[1];}
 return e;
}
function ensureProjectEvent(i){
 let p=state.project,e=p.events.find(x=>x.round===i);if(!e){e=projectEvent(i);e.initialMood=clientMood(e,i);
 if(e.opportunity){const unlock=p.synergyLedger.find(x=>x.id===e.opportunity.id&&x.round===e.opportunity.earnedAt&&x.usedAt===null);if(unlock)unlock.usedAt=i;}
 p.events.push(e);}return e;
}
// Choose the least committed set of real T that addresses this event. One previously
// matured asset may add one unit of work, but the principal is never counted twice.
function selectEffort(available,targets,core,need,reuse=null,minRaw=2){
 const keys=[...new Set(targets)].filter(k=>available[k]>0);let best=null;
 function search(j,spent){
  if(j<keys.length){const k=keys[j];for(let n=0;n<=available[k];n++){spent[k]=n;search(j+1,spent);}delete spent[k];return;}
  const raw=Object.values(spent).reduce((sum,n)=>sum+n,0),direct=core.reduce((sum,k)=>sum+(spent[k]||0),0);
  const yieldUsed=Boolean(reuse&&spent[reuse.id]>0&&raw<need);
  if(raw<minRaw||!direct||raw+(yieldUsed?1:0)<need)return;
  const quality=direct*10+Object.values(spent).filter(n=>n>0).length;
  if(!best||raw<best.raw||(raw===best.raw&&quality>best.quality))best={spent:{...spent},raw,quality,yieldUsed};
 }
 search(0,{});return best;
}
function advanceProject(c,i){
 const p=state.project,e=ensureProjectEvent(i),before={...p.meters},resolved=[],available={...c};
 const prior={...p.principal},synergy=synergyFor(c,i);
 const focus=ASSETS.find(a=>c[a.id]===state.alloc.length)||null;
 const reuseAsset=ASSETS.filter(a=>prior[a.id]>=4&&c[a.id]>0).sort((a,b)=>Number(e.targets.includes(b.id))-Number(e.targets.includes(a.id))||c[b.id]-c[a.id]||prior[b.id]-prior[a.id])[0];
 const reuse=reuseAsset?{id:reuseAsset.id,name:reuseAsset.name,strength:prior[reuseAsset.id]>=8?2:1,used:false}:null;
 let yieldCredit=reuse;
 // Every T grows the project portfolio. Matured assets and synergies create capped project-only returns.
 Object.entries(c).forEach(([a,n])=>{for(const [k,v] of Object.entries(PROJECT_EFFECTS[a]||{}))p.meters[k]+=v*n;p.principal[a]+=n;});
 if(focus){const field=Object.keys(PROJECT_EFFECTS[focus.id])[0];p.meters[field]+=1;}
 if(synergy){
  p.meters[synergy.field]+=2;
  if(!p.synergyLedger.some(x=>x.id===synergy.id))p.synergyLedger.push({id:synergy.id,round:i,usedAt:null});
 }
 if(reuse){const field=Object.keys(PROJECT_EFFECTS[reuse.id])[0];p.meters[field]+=reuse.strength;}
 function spend(item,effort){
  for(const [k,n] of Object.entries(effort.spent))available[k]-=n;
  if(effort.yieldUsed){reuse.used=true;yieldCredit=null;}
  item.resolvedAt=i;item.resolution={spent:effort.spent,reused:effort.yieldUsed?reuse.id:null};resolved.push(item.id);
 }
 // Lower-pressure alignment can be achieved by two relevant T. Unresolved
 // reviews, high-stakes change requests and final handoff need three units.
 const lightGoals=new Set(["brief","business-growth","user-evidence","review-user","review-business","system-library","experiment-pilot","change-feasibility","change-experiment","change-system"]);
 const need=e.opportunity||lightGoals.has(e.id)?2:3;
 e.need=need;
 const effort=selectEffort(available,e.targets,e.core,need,yieldCredit);
 if(effort)spend(e,effort);
 // One explicit follow-up at most; T assigned to the current event cannot also close an old issue.
 for(const item of p.events){
  if(item.round>=i||item.resolvedAt!==null)continue;
  const legal=REPAIR_WINDOWS[item.id]?.[i];if(!legal)continue;
  const repair=selectEffort(available,legal,legal,2,yieldCredit,1);
  if(repair){spend(item,repair);break;}
 }
 if(e.opportunity&&e.resolvedAt===i){p.meters[e.opportunity.field]+=2;p.opportunities.push({...e.opportunity,redeemedAt:i});}
 const eventStatus=e.resolvedAt===null?"open":"resolved",open=p.events.filter(x=>x.resolvedAt===null);
 const repaired=p.events.filter(x=>x.round<i&&x.resolvedAt===i);
 const clientShort=eventStatus==="resolved"?"本章关注已回应":"本章关注待跟进";
 const f={round:i,eventId:e.id,eventTitle:e.title,eventStatus,before,after:{...p.meters},resolved,openIds:open.map(x=>x.id),clientShort,
 clientMsg:(eventStatus==="resolved"?e.done:e.wait),repaired:repaired.map(x=>({id:x.id,focus:x.focus})),counts:{...c},
 synergy:synergy?{id:synergy.id,name:synergy.name,field:synergy.field}:null,reuse,focus:focus?.id||null,
 opportunity:e.opportunity&&e.resolvedAt===i?e.opportunity:null,reserve:allocationState().remain};
 Object.assign(f,reactionFor(e,f));p.history.push(f);return f;
}
function projectOutcome(p=state.project){
 const c=projectClosure(p),{open,settled,accepted,partial,finalConfirmed}=c;
 const ready=p.meters.delivery>=6||finalConfirmed;
 let title,desc;
 if(accepted){title="验收完成";desc="各章关注事项均已回应，客户确认交付成果。";}
 else if(partial){title="阶段验收 · 待闭环";desc="客户确认本次可交付范围，仍有"+open.length+"项关注需要后续跟进。";}
 else if(!ready){title="交付准备中 · 待验收";desc="已有设计积累，交付准备与最终确认仍待完成。"+(open.length?"另有"+open.length+"项关注待跟进。":"");}
 else{title="阶段成果 · 待验收";desc="已有阶段成果，最终交付确认尚未完成。"+(open.length?"仍有"+open.length+"项关注待跟进。":"");}
 return{title,desc,settled,open,ready,accepted,partial,finalConfirmed};
}
function projectMeterHTML(values,before=null){
 const through=state.project.history.length-1;
 return PROJECT_FIELDS.map(f=>{const lv=projectDisplayLevel(f.id,values,through),old=before?projectDisplayLevel(f.id,before,through-1):lv;return '<div class="project-meter" style="--meter-color:'+f.color+'"><div class="meter-heading"><span>'+f.name+'</span><strong>'+projectDisplayLabel(f,lv,through)+'</strong></div><div class="meter-segments" aria-hidden="true">'+[1,2,3].map(n=>'<i class="'+(n<=lv?'filled':'')+(n<=lv&&n>old?' newly':'')+'"></i>').join("")+'</div></div>'}).join("");
}
function projectBoardHTML(i){return "";}
function eventPanelHTML(e,i){return "";}
/* Achievement visuals describe the run, without modifying any personality counters. */
const REWARD_KINDS={
 bloom:{name:"项目取得进展",glyph:"✦",color:"#93dcff",shape:"bloom"},
 focus:{name:"集中投入",glyph:"◇",color:"#b8c5ff",shape:"focus"},
 core:{name:"重点投入",glyph:"◇",color:"#a9c8ff",shape:"focus"},
 synergy:{name:"资产协同",glyph:"✳",color:"#a2efca",shape:"balance"},
 reuse:{name:"资产复利",glyph:"◎",color:"#84e4d7",shape:"link"},
 opportunity:{name:"机会解锁",glyph:"✦",color:"#f5d08e",shape:"mastery"},
 balance:{name:"均衡投入",glyph:"✳",color:"#a2efca",shape:"balance"},
 link:{name:"已解决历史事项",glyph:"◎",color:"#84e4d7",shape:"link"},
 harmony:{name:"多项状态提升",glyph:"✧",color:"#d2aaff",shape:"harmony"},
 mastery:{name:"项目状态达成",glyph:"✦",color:"#f5d08e",shape:"mastery"},
 finish:{name:"旅程完成",glyph:"✳",color:"#d6eaa8",shape:"finish"}
};
function achievementFor(f,i=f.round){
 const changed=PROJECT_FIELDS.filter(x=>projectDisplayLevel(x.id,f.after,f.round)>projectDisplayLevel(x.id,f.before,f.round-1));
 const mastered=changed.some(x=>projectDisplayLevel(x.id,f.after,f.round)===3);
 const share=Math.max(...Object.values(f.counts))/Math.max(1,investedFor(f)),allin=share===1&&!f.reserve,balanced=share<=.5;
 const type=i===5?"finish":f.opportunity?"opportunity":f.synergy?"synergy":f.reuse&&f.reuse.used?"reuse":f.repaired.length?"link":allin?"focus":mastered?"mastery":share>=2/3?"core":balanced?"balance":changed.length>=2?"harmony":"bloom";
 const full=changed.filter(x=>projectDisplayLevel(x.id,f.after,f.round)===3);
 const achieved={evidence:"用户证据充分",agreement:"共识基础扎实",solution:"设计成果扎实",delivery:"验收完成"};
 const name=type==="mastery"?(full.length===1?achieved[full[0].id]:"多项项目状态达成"):REWARD_KINDS[type].name;
 return {...REWARD_KINDS[type],name,type,changed:changed.map(x=>x.id)};
}
function achievementNodes(f){
 const benefits=bonusFields(f);
 return PROJECT_FIELDS.map(x=>{const n=projectDisplayLevel(x.id,f.after,f.round),old=projectDisplayLevel(x.id,f.before,f.round-1),bonus=benefits[x.id];return '<div class="reward-mini '+(n>old?'new':'')+(bonus?' asset-return':'')+'" style="'+(bonus?'--return-color:'+bonus.color+';':"")+'--mini-color:'+x.color+'" aria-label="'+x.name+'：'+projectDisplayLabel(x,n,f.round)+'"><span>'+x.name+'</span>'+(bonus?'<b class="return-mark" aria-hidden="true">'+bonus.glyph+'</b>':'')+'<div>'+[1,2,3].map(j=>'<i class="'+(j<=n?'on':'')+'"></i>').join("")+'</div></div>'}).join("");
}
function rewardSignals(f){
 const signals=[];
 if(f.synergy)signals.push('<span class="reward-signal synergy-signal"><b aria-hidden="true">✳</b>'+f.synergy.name+'</span>');
 if(f.reuse)signals.push('<span class="reward-signal reuse-signal"><b aria-hidden="true">↻</b>'+f.reuse.name+'复用</span>');
 if(f.opportunity)signals.push('<span class="reward-signal opportunity-signal"><b aria-hidden="true">✦</b>'+f.opportunity.name+'</span>');
 if(f.repaired.length)signals.push('<span class="reward-signal synergy-signal"><b aria-hidden="true">✓</b>历史事项闭环</span>');
 return signals.length?'<div class="reward-signals" aria-label="本章成果">'+signals.slice(0,2).join("")+'</div>':"";
}
function rewardVisualHTML(f,i){
 const a=achievementFor(f,i);
 const burst=Array.from({length:12},(_,j)=>'<i style="--ray-a:'+(j*30)+'deg;--ray-delay:'+(j%4*28)+'ms"></i>').join("");
 return '<section class="reward-panel'+(f.sparkPlayed?' is-repeated':'')+'" style="--reward-color:'+a.color+'" data-achievement="'+a.type+'" data-asset-flow="'+(f.synergy||f.opportunity?"fusion":f.reuse?"echo":"none")+'" aria-label="第 '+(i+1)+' 章完成：'+a.name+'"><div class="reward-stage">'+spriteEnsemble(i,null,"reward")+'<div class="reward-shade"></div><div class="reward-atmosphere"></div><div class="reward-rays" aria-hidden="true">'+burst+'</div>'+rewardSignals(f)+rewardFlowHTML(f)+'<div class="reward-constellation" aria-hidden="true"><div class="reward-orbit orbit-a"></div><div class="reward-orbit orbit-b"></div><div class="reward-orbit orbit-c"></div><div class="reward-gem"><i></i><b>'+a.glyph+'</b></div></div><canvas class="reward-sparks" id="rewardSparks" aria-hidden="true"></canvas><div class="reward-stage-copy"><small>'+String(i+1).padStart(2,"0")+' / 06 · '+rounds[i].phase+'</small><h2>'+a.name+'</h2></div></div><div class="reward-states">'+achievementNodes(f)+'</div></section>';
}
function playRewardSparks(f,i){
 const canvas=$("#rewardSparks");if(!canvas||typeof canvas.getContext!=="function"||motionReduce)return;
 const r=canvas.getBoundingClientRect();if(r.width<1||r.height<1)return;
 const scale=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(r.width*scale);canvas.height=Math.round(r.height*scale);
 const ctx=canvas.getContext("2d");if(!ctx)return;ctx.scale(scale,scale);
 const a=achievementFor(f,i),random=rng(31+i*211+Object.values(f.counts).reduce((n,v,j)=>n+v*(j+1)*53,0)),cx=r.width/2,cy=r.height*(mobileUI()?.65:.66);
 const points=Array.from({length:a.type==="mastery"||a.type==="finish"?65:38},()=>{let angle=random()*Math.PI*2;return {x:Math.cos(angle),y:Math.sin(angle),d:27+random()*Math.min(r.width*.45,210),s:.6+random()*2.1,delay:random()*.22,spin:(random()-.5)*.2}});
 const t0=performance.now(),duration=1400;
 const render=t=>{if(!canvas.isConnected)return;ctx.clearRect(0,0,r.width,r.height);const u=Math.min(1,(t-t0)/duration);
  for(const p of points){const q=clamp((u-p.delay)/(1-p.delay),0,1),ease=1-Math.pow(1-q,3),alpha=Math.sin(Math.PI*q)*.8;if(q<=0||q>=1)continue;
  const x=cx+p.x*p.d*ease,y=cy+p.y*p.d*ease*.6;ctx.globalAlpha=alpha;ctx.fillStyle=a.color;ctx.shadowColor=a.color;ctx.shadowBlur=7;
  ctx.save();ctx.translate(x,y);ctx.rotate(q*p.spin);if(p.s>1.7){ctx.fillRect(-p.s*.3,-p.s*1.2,p.s*.6,p.s*2.4);ctx.fillRect(-p.s*1.2,-p.s*.3,p.s*2.4,p.s*.6);}else{ctx.beginPath();ctx.arc(0,0,p.s,0,Math.PI*2);ctx.fill();}ctx.restore();
  }ctx.globalAlpha=1;ctx.shadowBlur=0;if(u<1)requestAnimationFrame(render);};
 requestAnimationFrame(render);
}

function projectFeedbackHTML(f,i){return f?rewardVisualHTML(f,i):"";}
function projectResultHTML(){
 const o=projectOutcome(),p=state.project;
 return '<section class="project-outcome"><div class="outcome-head"><div><small>客户验收反馈</small><h3>'+o.title+'</h3></div><span class="outcome-chip">'+o.settled+'/'+p.events.length+' 已回应</span></div><p>'+o.desc+'</p><div class="project-feedback-meters">'+projectMeterHTML(p.meters)+'</div>'+(o.open.length?'<div class="outcome-issues"><strong>后续跟进</strong>'+o.open.map(x=>'<div><span>第 '+(x.round+1)+' 章</span>'+x.focus+'</div>').join("")+'</div>':'')+'</section>';
}
function projectJourneyHTML(){
 return state.project.history.map((f,i)=>{const e=state.project.events.find(x=>x.id===f.eventId),closed=e?.resolvedAt!==null;return '<div class="journey-event"><div class="journey-event-image">'+sceneThumb(i)+'</div><div class="journey-event-content"><div class="journey-event-meta"><span>第 '+(i+1)+' 章 · '+rounds[i].phase+'</span><span class="'+(closed?'closed':'open')+'">'+(closed?(e.resolvedAt===i?'✓ 已回应':'✓ 第 '+(e.resolvedAt+1)+' 章闭环'):'○ 待跟进')+'</span></div><strong>'+f.eventTitle+'</strong><p>'+f.clientMsg+'</p></div></div>'}).join("");
}

function getView(round=state.round){ const r=rounds[round]; if(!r.variants) return r; return {...r,...r.variants[state.routes[r.artifact]??0]};}
function shuffle(arr){const a=[...arr];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a}
function countsFor(alloc){let c=Object.fromEntries(ASSETS.map(a=>[a.id,0]));alloc.forEach(k=>{if(k&&k in c)c[k]++});return c}
function stopCover(){cancelAnimationFrame(coverAnim);coverAnim=0}
function setScreen(name,html){stopCover();cancelAllFlights();if(activeScene==="result"&&name!=="result")releaseResultImage();activeScene=name;document.body.dataset.screen=name;app.innerHTML=html;$("#restartBtn").hidden=name==="cover";window.scrollTo({top:0,behavior:"instant"}); }
function openDialog(html,kind="normal"){dialogInner.innerHTML=html;dialog.dataset.kind=kind;if(!dialog.open)dialog.showModal();}
function closeDialog(){if(dialog.open)dialog.close();dialog.dataset.kind="";}
dialog.addEventListener("cancel",e=>{if(["feedback"].includes(dialog.dataset.kind)){e.preventDefault()}});
function toast(s){let t=$("#toast");t.textContent=s;t.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove("show"),2300)}
function showHow(){openDialog('<div class="modal-content"><h2>玩法说明</h2><div class="how-list"><div class="how-row"><span class="circle-icon">1</span><div><strong>每章 3～5 枚筹码</strong><p>点击行动卡、＋ 或拖动筹码投入，点 − 或已投入筹码撤回。「全投」投入全部剩余。</p></div></div><div class="how-row"><span class="circle-icon">2</span><div><strong>锁定行动</strong><p>投入完毕后锁定。组合投入触发协同，已积累的资产可在后续复用。</p></div></div><div class="how-row"><span class="circle-icon">3</span><div><strong>解锁人格</strong><p>6 章等权，按各章的投入比例解锁人格。协同与复用只影响项目。</p></div></div></div><div class="modal-actions"><button class="primary" id="closeHow">知道了</button></div></div>');$("#closeHow").onclick=closeDialog;}
function requestRestart(){if(cinematic||settling)return;if(activeScene==="cover"){renderCover();return;}openDialog('<div class="modal-content"><h2>重新开始？</h2><p class="intro">当前进度和筹码配置将清空。</p><div class="modal-actions"><button class="secondary" id="cancelRestart">取消</button><button class="primary" id="confirmRestart">返回首页</button></div></div>');$("#cancelRestart").onclick=closeDialog;$("#confirmRestart").onclick=()=>{closeDialog();state=fresh();renderCover()};}
$("#howBtn").onclick=showHow;$("#restartBtn").onclick=requestRestart;$("#logoBtn").onclick=requestRestart;
// Data-driven, generative portfolio artwork. The contour radii are calculated from all six allocations.
function rgb(hex){const h=hex.replace("#","");return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]}
function mix(a,b,t){const A=rgb(a),B=rgb(b);return "rgb("+A.map((v,i)=>Math.round(v+(B[i]-v)*t)).join(",")+")"}
function rng(seed){let n=seed>>>0;return ()=>{n=(1664525*n+1013904223)>>>0;return n/4294967296;}}
function art(ctx,x,y,w,h,values,palette,opts={}){
 const dark=opts.dark!==false, phase=opts.phase||0, seed=opts.seed||10; const rand=rng(seed), cx=x+w*.5,cy=y+h*.51,M=Math.min(w,h), R=M*.36;
 const ink=dark?"#eef1ff":"#243be2", color=palette.color||"#4e65ff",light=palette.light||"#c6ceff",accent=palette.accent||"#c9e974";
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
 if(opts.background!==false){ctx.fillStyle=dark?"#151929":"#eef0f6";ctx.fillRect(x,y,w,h);}
 // Quiet registration grid.
 ctx.strokeStyle=dark?"#ffffff0b":"#3449e912";ctx.lineWidth=1;
 let spacing=Math.max(22,M*.092);
 for(let i=x+(w%spacing)/2;i<=x+w;i+=spacing){ctx.beginPath();ctx.moveTo(i,y);ctx.lineTo(i,y+h);ctx.stroke()}
 for(let i=y+(h%spacing)/2;i<=y+h;i+=spacing){ctx.beginPath();ctx.moveTo(x,i);ctx.lineTo(x+w,i);ctx.stroke()}
 const sum=values.reduce((a,b)=>a+b,0)||1;
 const vs=values.map(v=>v/sum);
 const distortion=(ang)=>{let v=0;for(let i=0;i<6;i++){let t=ang-(i/6*Math.PI*2-Math.PI/2);v+=vs[i]*Math.exp(3.9*(Math.cos(t)-1))}return v};
 // Offset and rotation give every unique configuration an organic six-direction fingerprint.
 const angleOffset=seed*.031+phase*.1;
 function shape(k){ctx.beginPath();for(let n=0;n<=256;n++){const a=n/256*Math.PI*2;let aa=a+angleOffset+ k*.26;const wave=distortion(a), r=R*(.19+.66*k)*(1+.92*wave+.13*Math.sin(3*a+k*2.4+phase)+.055*Math.sin(7*a-k*3+seed));const xx=cx+Math.cos(aa)*r*(1+.05*Math.sin(k*5))+R*.105*Math.sin(k*3.3+seed)*k;const yy=cy+Math.sin(aa)*r*.92+R*.08*Math.cos(k*4.2+seed)*k;if(n===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy)}ctx.closePath();}
 ctx.save();let fill=ctx.createLinearGradient(cx-R,cy+R,cx+R,cy-R);fill.addColorStop(0,dark?"#2435a8":light);fill.addColorStop(.53,color);fill.addColorStop(1,accent);shape(1.02);ctx.globalAlpha=dark?.9:.77;ctx.fillStyle=fill;ctx.fill();ctx.restore();
 // Fine, slightly offset contour bands form a flowing sculptural volume.
 for(let i=0;i<39;i++){const k=.12+i/38*.9;shape(k);ctx.strokeStyle=mix(dark?light:color,dark?accent:"#172b81",i/38);ctx.globalAlpha=.3+(i/38)*.45;ctx.lineWidth=Math.max(.9,M*.0015);ctx.stroke();}
 ctx.globalAlpha=1;
 // Outer orbits, tiny nodes and fine arcs, arranged on the asset directions.
 ctx.save();ctx.translate(cx,cy);ctx.rotate(-.19);ctx.strokeStyle=dark?"#aab3fa54":"#3549d633";ctx.lineWidth=1.1;ctx.setLineDash([3,7]);for(let t of [1.07,1.22]){ctx.beginPath();ctx.ellipse(0,0,R*t,R*.78*t,.0,0,2*Math.PI);ctx.stroke()}ctx.setLineDash([]);ctx.restore();
 for(let i=0;i<6;i++){const a=i/6*2*Math.PI-Math.PI/2+angleOffset,Rr=R*(.97+vs[i]*.7),px=cx+Math.cos(a)*Rr,py=cy+Math.sin(a)*Rr*.92;ctx.beginPath();ctx.arc(px,py,Math.max(2.4,M*.006+vs[i]*M*.022),0,Math.PI*2);ctx.fillStyle=i%2?accent:light;ctx.fill();ctx.strokeStyle=dark?"#ffffff58":"#202b6a66";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(px-9,py);ctx.lineTo(px+9,py);ctx.moveTo(px,py-9);ctx.lineTo(px,py+9);ctx.stroke()}
 // sparse dust accent, deterministic
 for(let i=0;i<40;i++){const a=rand()*Math.PI*2,r=R*(.95+rand()*.48);const px=cx+Math.cos(a)*r,py=cy+Math.sin(a)*r*.85;ctx.globalAlpha=.1+rand()*.38;ctx.fillStyle=dark?light:color;ctx.beginPath();ctx.arc(px,py,.6+rand()*1.4,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
 ctx.fillStyle=dark?"#aeb7db":"#5261a9";ctx.font="10px "+getComputedStyle(document.documentElement).getPropertyValue("--mono");ctx.restore();
}
function makeResponsiveCanvas(el,draw,animate=false){let t0=performance.now();function frame(t){if(!el.isConnected)return;const rect=el.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1),w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));if(el.width!==w||el.height!==h){el.width=w;el.height=h}const c=el.getContext("2d");c.setTransform(dpr,0,0,dpr,0,0);draw(c,rect.width,rect.height,(t-t0)/2000);if(animate&&!motionReduce)coverAnim=requestAnimationFrame(frame)}frame(performance.now());}
function renderCover(){const first=app.dataset.bootstrap==="cover";if(first){delete app.dataset.bootstrap;}else{setScreen("cover",'<section class="screen"><div class="cover"><div class="cover-copy"><h1>你是哪一种<br>设计人格？</h1><p class="desc">24 枚筹码，6 轮设计决策，8 种人格。</p><button class="primary" id="startBtn">开始游戏 <span class="arrow">↗</span></button><div class="small-note">约 3～5 分钟</div></div><div class="cover-art"><canvas id="coverCanvas" aria-label="流动的设计资产生成艺术" role="img"></canvas><div class="cover-personas" id="coverPersonas" aria-hidden="true"></div></div></div></section>');}$("#startBtn").onclick=()=>{if(cinematic||activeScene!=="cover")return;beginMusic();state=fresh();transitionChapter(0);
 const warm=()=>{if(activeScene!=="cover"||cinematic)for(const id of Object.keys(PORTRAIT_URLS))if(!["USQ","UEQ","BED"].includes(id))loadPortrait(id);};
 if("requestIdleCallback" in window)window.requestIdleCallback(warm,{timeout:1600});else setTimeout(warm,900);
 };if(!first)renderCoverPortraits();const start=$("#startBtn");start.disabled=false;start.removeAttribute("aria-busy");makeResponsiveCanvas($("#coverCanvas"),(ctx,w,h,t)=>{art(ctx,0,0,w,h,[7,3,6,2,4,2],{color:"#4b58ef",light:"#b7c2ff",accent:"#dbfa84"},{seed:13,dark:true,phase:Math.sin(t*.7)*.65});},true);}
function beginRound(i){state.round=i;state.carryIn=state.reserve;state.reserve=0;state.alloc=Array(budgetFor(i)+state.carryIn).fill(null);state.order=shuffle(getView(i).cards);ensureProjectEvent(i);selectedChip=null;pending=null;renderRound();}
function artifactHTML(a,idx){return a?'<div class="artifact got"><div class="artifact-thumb">'+sceneThumb(idx*2+1,state.routes[idx])+'<span class="artifact-emblem">'+a.glyph+'</span></div><div class="artifact-copy"><strong>'+a.artifact+'</strong><small>已收藏</small></div></div>':'<div class="artifact"><div class="artifact-thumb empty-artifact"><span class="artifact-emblem">＋</span></div><div class="artifact-copy"><strong>阶段 '+(idx+1)+'</strong><small>尚未解锁</small></div></div>';}
function renderRound(){const r=getView(),i=state.round,n=state.alloc.length;const progress=sceneProgress(i);
 const routeTag=r.route?'<div class="scene-route">'+r.route+'</div>':"";
 const event=ensureProjectEvent(i);
 const cards=state.order.map((c,j)=>'<div class="action-card" data-card="'+c[0]+'" style="--level:0;--card-accent:'+["#8398ff","#86e6ab","#cfa2ff","#ffb086"][j]+'"><button class="card-click" data-add="'+c[0]+'" aria-label="投入筹码：'+c[1]+'"><div class="card-head"><span class="action-glyph">'+byId[c[0]].glyph+'</span><span class="action-count" id="count-'+c[0]+'">0 / '+n+'</span></div><h3>'+c[1]+'</h3><p>'+c[2]+'</p></button><div class="energy-meter"><span></span></div><div class="card-bottom"><div class="card-slotrow" id="slots-'+c[0]+'"></div><button class="allbtn" data-all="'+c[0]+'" aria-label="将剩余筹码投入'+c[1]+'">全投</button></div><div class="mobile-stepper" role="group" aria-label="配置'+c[1]+'"><button class="step-btn" data-mobile-remove="'+c[0]+'" aria-label="撤回一枚筹码：'+c[1]+'" disabled>−</button><span class="step-count" id="step-'+c[0]+'">0</span><button class="step-btn" data-mobile-add="'+c[0]+'" aria-label="投入一枚筹码：'+c[1]+'">+</button></div><div class="card-burst" aria-hidden="true"></div></div>').join("");
 setScreen("game",'<section class="screen"><div class="progress-area"><div class="progress-track" role="progressbar" aria-label="章节进度" aria-valuemin="1" aria-valuemax="6" aria-valuenow="'+(i+1)+'">'+progress+'</div><div class="progress-count num">0'+(i+1)+' <span>/ 06</span></div></div><div class="game-grid"><article class="scene scene-story"><div class="scene-head"><div class="scene-head-meta"><div class="eyebrow">第 '+(i+1)+' 章 · '+r.label+'</div>'+routeTag+'</div><h1>'+event.title+'</h1><p>'+event.text+'</p></div>'+sceneWorld(r,i)+'</article><section class="alloc-panel" data-budget="'+n+'" aria-label="资产配置"><div class="split alloc-title"><div><h2 class="decision-question">'+(BRANCH_PROMPTS[event.id]||DECISION_PROMPTS[i])+'</h2></div></div><div class="bank" id="bank" data-bank><div class="bank-label"><strong>剩余筹码</strong>'+(state.carryIn?'<small class="carry-note">上章带入 '+state.carryIn+'T</small>':'')+'</div><div class="bank-tokens" id="bankTokens"></div><div class="bank-counter num" id="bankCounter">'+n+'</div><button class="bank-reset" id="resetAlloc" aria-label="撤回全部筹码">重置</button></div><div class="actions" id="actionCards">'+cards+'</div><div class="foot-divider"></div><div class="alloc-footer"><div class="alloc-status" aria-live="polite"><div class="status-main" id="statusMain"></div><div class="status-sub" id="statusSub">点击或拖动投入</div><div class="mobile-budget" id="mobileBudget"></div><div class="mobile-budget-pips" id="mobileBudgetPips" style="--budget-n:'+n+'" aria-hidden="true">'+Array(n).fill('<i></i>').join("")+'</div><div class="mobile-alloc-hint" id="mobileHint"></div></div><button class="primary" id="commitBtn" disabled><span id="lockLabel">锁定行动</span> <span class="arrow">→</span></button></div></section></div></section>');
 $("#commitBtn").onclick=commit;$("#resetAlloc").onclick=resetAllocation;updateAlloc();bindWorldParallax();
}

function bindWorldParallax(){const world=$("#sceneWorld");if(!world||motionReduce)return;
 world.addEventListener("pointermove",e=>{if(e.pointerType==="touch")return;const r=world.getBoundingClientRect();world.style.setProperty("--px",((e.clientX-r.x)/r.width-.5).toFixed(3));world.style.setProperty("--py",((e.clientY-r.y)/r.height-.5).toFixed(3));});
 world.addEventListener("pointerleave",()=>{world.style.setProperty("--px","0");world.style.setProperty("--py","0")});
}
function updateWorld(impactId=null){
 if(activeScene!=="game")return;
 const world=$("#sceneWorld");if(!world||world.dataset?.world!=="true")return;
 const landed=state.alloc.filter((a,i)=>a!==null&&!flights.has(i));
 world.style.setProperty("--world-power",landed.length/state.alloc.length);
 syncAssetVisuals(landed);
}
function worldImpact(id,point){updateWorld(id);}

function chipHTML(id,placed){return '<button type="button" class="coin '+(!placed&&id>=budgetFor(state.round)?"carried-token ":"")+(placed?"placed ":"")+(selectedChip===id?"selected ":"")+(flights.has(id)?"inflight ":"")+'" data-coin="'+id+'" aria-label="'+(placed?"撤回或拖动":"选择或拖动")+'筹码 '+(id+1)+'" '+(flights.has(id)?"disabled":"")+'>T</button>'}
function syncAllocReadiness(){
 if(activeScene!=="game"||!$("#commitBtn"))return;
 const {remain,spent,n,min,valid,final}=allocationState();
 const locked=flights.size>0||settling||!!pending||cinematic;
 $("#commitBtn").disabled=!valid||locked;
 $("#statusMain").textContent=flights.size?"筹码就位中":"已投入 "+spent+" / "+n+"T";
 $("#statusMain").classList.toggle("complete",valid&&!locked);
 const hint=final?"本章需全部投入":valid?(remain?"剩余 "+remain+"T 自动带到下一章":"全部投入"):"至少投入 "+min+"T，最多 2T 带到下章";
 const sub=$("#statusSub");if(sub)sub.textContent=hint;const mh=$("#mobileHint");if(mh)mh.textContent=hint;
 const label=$("#lockLabel");if(label)label.textContent="锁定行动";
 const m=$("#mobileBudget");if(m){m.textContent=flights.size?"筹码就位中":"已投入 "+spent+" / "+n+"T";m.classList.toggle("complete",valid&&!locked);}
 const mp=$("#mobileBudgetPips");if(mp)mp.querySelectorAll("i").forEach((p,j)=>p.classList.toggle("on",j<spent));
}
function updateAlloc(pop=null){
 const remain=state.alloc.filter(x=>x===null).length;
 $("#bankTokens").innerHTML=state.alloc.map((a,i)=>a===null?chipHTML(i,false):'<span class="slot" aria-hidden="true"></span>').join("");
 const n=state.alloc.length;$("#bankCounter").textContent=remain;$("#resetAlloc").disabled=remain===n||!!pending;
 for(const c of state.order){const id=c[0],el=document.querySelector("[data-card='"+id+"']"),assigned=state.alloc.map((v,i)=>v===id?i:null).filter(v=>v!==null);
  el.classList.toggle("funded",assigned.length>0);el.classList.toggle("allin",assigned.length===n);el.style.setProperty("--level",assigned.length/n);
  el.querySelector("[data-all]").disabled=remain===0||!!pending;
  $("#count-"+id).textContent=assigned.length+" / "+n;
  const step=$("#step-"+id);if(step)step.textContent=assigned.length;
  const plus=el.querySelector("[data-mobile-add]"),minus=el.querySelector("[data-mobile-remove]");if(plus)plus.disabled=remain===0||!!pending;if(minus)minus.disabled=assigned.length===0||!!pending;
  $("#slots-"+id).innerHTML=assigned.map(i=>chipHTML(i,true)).join("")+Array(Math.max(0,Math.min(n,4)-assigned.length)).fill('<span class="slot" aria-hidden="true"></span>').join("");
 }
 syncAllocReadiness();updateWorld();
 if(pop!==null){const e=document.querySelector("[data-coin='"+pop+"']");if(e)e.classList.add("coin-pop");}
}
function centerOf(el){if(!el||!el.isConnected)return null;const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height};}
function clamp(v,a,b){return Math.min(b,Math.max(a,v));}
class SpringBody{
 constructor(x,y,vx=0,vy=0){this.x=x;this.y=y;this.vx=clamp(vx,-1600,1600);this.vy=clamp(vy,-1600,1600);}
 step(x,y,dt,k=270,c=24){
  let rest=Math.min(.05,Math.max(.001,dt));while(rest>0){const t=Math.min(rest,.008);this.vx+=((x-this.x)*k-this.vx*c)*t;this.vy+=((y-this.y)*k-this.vy*c)*t;this.x+=this.vx*t;this.y+=this.vy*t;rest-=t;}
  return this;
 }
 resting(x,y){return Math.hypot(x-this.x,y-this.y)<1.35&&Math.hypot(this.vx,this.vy)<19;}
}
function makeGhost(point,scale=1){
 const g=document.createElement("div");g.className="coin ghost-coin physics-token";g.textContent="T";g.setAttribute("aria-hidden","true");const size=Math.max(30,point.w||42);g.style.width=size+"px";g.style.height=size+"px";g.style.setProperty("--flight-scale",scale);document.body.appendChild(g);g.style.left=point.x+"px";g.style.top=point.y+"px";return g;
}
function placeGhost(g,b,scale=1,angle=0){
 g.style.left=b.x+"px";g.style.top=b.y+"px";
 g.style.transform="translate(-50%,-50%) rotate("+angle.toFixed(2)+"deg) scale("+scale.toFixed(3)+")";
 g.style.setProperty("--velocity",Math.min(1,Math.hypot(b.vx,b.vy)/1200).toFixed(2));
}
function cancelFlight(id,keepGhost=false){
 const f=flights.get(id);if(!f)return null;cancelAnimationFrame(f.raf);clearTimeout(f.wait);
 flights.delete(id);if(!keepGhost)f.ghost.remove();return {x:f.body.x,y:f.body.y,vx:f.body.vx,vy:f.body.vy,w:f.size,ghost:keepGhost?f.ghost:null};
}
function cancelAllFlights(){
 [...flights.keys()].forEach(id=>cancelFlight(id));
 if(drag){cancelAnimationFrame(drag.raf||0);drag.ghost?.remove();drag.target?.classList.remove("is-target");drag=null;}
}
function coinCenter(id){return centerOf(document.querySelector("[data-coin='"+id+"']"));}
function bankPulse(bank){if(!bank||motionReduce)return;bank.classList.remove("bank-impact");void bank.offsetWidth;bank.classList.add("bank-impact");setTimeout(()=>bank.classList.remove("bank-impact"),400);}
function burstCard(card,point=null){
 if(motionReduce||!card)return;
 card.classList.remove("charged");void card.offsetWidth;card.classList.add("charged");
 const b=card.querySelector(".card-burst"),rect=card.getBoundingClientRect();
 const px=point?point.x-rect.x:rect.width*.72,py=point?point.y-rect.y:rect.height-26;
 b.style.setProperty("--impact-x",px+"px");b.style.setProperty("--impact-y",py+"px");
 b.innerHTML='<span class="impact-ring"></span>'+Array.from({length:6},(_,i)=>'<i style="--a:'+(i*360/6)+'deg;--d:'+(10+(i*7)%15)+'px;--s:'+(2+i%3)+'px;--lag:'+(i%4*12)+'ms"></i>').join("");
 setTimeout(()=>{if(b.isConnected)b.innerHTML="";card.classList.remove("charged")},540);
}
function completeFlight(f){
 if(flights.get(f.id)!==f)return;
 flights.delete(f.id);f.ghost.remove();if(f.cue)playFx(f.cue);const el=document.querySelector("[data-coin='"+f.id+"']");
 if(el){el.classList.remove("inflight");el.disabled=false;el.classList.add("token-land");const p=centerOf(el);if(state.alloc[f.id]===null){bankPulse($("#bank"));updateWorld();}else{burstCard(el.closest("[data-card]"),p);worldImpact(f.id,p);}setTimeout(()=>{if(el.isConnected)el.classList.remove("token-land")},430);}
 syncAllocReadiness();
}
function startFlight(f){
 const begin=()=>{let last=performance.now(),start=last;const frame=now=>{if(flights.get(f.id)!==f||activeScene!=="game")return;const dest=coinCenter(f.id);if(!dest){completeFlight(f);return;}
 const dt=Math.min(.05,(now-last)/1000||.016);last=now;f.body.step(dest.x,dest.y,dt,265,22);
 const dist=Math.hypot(dest.x-f.body.x,dest.y-f.body.y);
 const nextAngle=clamp(f.body.vx*.028,-25,25),scl=1+Math.min(.13,dist/1200);
 placeGhost(f.ghost,f.body,scl,nextAngle);
 if((now-start>(mobileUI()?100:180)&&f.body.resting(dest.x,dest.y))||now-start>(mobileUI()?480:960)){placeGhost(f.ghost,{...f.body,x:dest.x,y:dest.y},1,0);completeFlight(f);return;}
 f.raf=requestAnimationFrame(frame);};f.raf=requestAnimationFrame(frame);};
 if(f.delay)f.wait=setTimeout(begin,f.delay);else begin();
}
const mobilePulses=new WeakMap();
function pulseMobile(el,keyframes,duration){
 if(!el||motionReduce||typeof el.animate!=="function")return false;
 try{
  mobilePulses.get(el)?.cancel();
  const a=el.animate(keyframes,{duration,easing:"cubic-bezier(.2,.75,.25,1)"});
  mobilePulses.set(el,a);a.onfinish=()=>{if(mobilePulses.get(el)===a)mobilePulses.delete(el);};return true;
 }catch{return false;}
}
function mobileAllocationFeedback(changes){
 if(!mobileUI()||motionReduce||!changes.length)return;
 const deltas=new Map();changes.forEach(({from,to})=>{if(from!==null)deltas.set(from,(deltas.get(from)||0)-1);if(to!==null)deltas.set(to,(deltas.get(to)||0)+1);});
 deltas.forEach((delta,id)=>{
  if(!delta)return;const card=document.querySelector("[data-card='"+id+"']");if(!card)return;
  const accent=card.style.getPropertyValue?.("--card-accent")||"#b6d5ff",color=delta>0?accent:"#9baec8";
  const animated=pulseMobile(card,[{boxShadow:"inset 0 0 0 2px "+color+",0 0 11px "+color+"55"},{boxShadow:"0 2px 0 #080e18,0 4px 9px #0004"}],220);
  if(!animated){const cls=delta>0?"mobile-tap-in":"mobile-tap-out";card.classList.remove("mobile-tap-in","mobile-tap-out");card.classList.add(cls);setTimeout(()=>card.classList.remove(cls),230);}
  pulseMobile($("#step-"+id),[{transform:delta>0?"scale(1.24)":"scale(.84)",filter:"brightness(1.4)"},{transform:"scale(1)",filter:"brightness(1)"}],180);
 });
 pulseMobile($("#bankCounter"),[{transform:"scale(1.15)",opacity:.78},{transform:"scale(1)",opacity:1}],160);
 pulseMobile($("#mobileBudget"),[{opacity:.7},{opacity:1}],160);
 if(state.alloc.every(x=>x!==null))pulseMobile($("#commitBtn"),[{filter:"brightness(1.21)"},{filter:"brightness(1)"}],230);
}
function moveChips(moves){
 if(activeScene!=="game"||pending||settling||cinematic||!moves.length)return;
 const prepared=[],quickIds=[],quickChanges=[],quickAudio=[];
 moves.forEach((m,index)=>{
  if(!Number.isInteger(m.id)||m.id<0||m.id>=state.alloc.length||(m.dest!==null&&!state.order.some(c=>c[0]===m.dest)))return;
  if(state.alloc[m.id]===m.dest&&!m.force)return;
  const previous=cancelFlight(m.id,true);const origin=m.from||previous||coinCenter(m.id);const g=m.ghost||previous?.ghost||(!m.quick&&!motionReduce&&origin?makeGhost(origin):null);
  const oldDest=state.alloc[m.id],cue=m.dest===null||oldDest===m.dest?"return":"land";state.alloc[m.id]=m.dest;if(m.quick&&oldDest!==m.dest)quickChanges.push({from:oldDest,to:m.dest});
  if(!m.quick&&!motionReduce&&origin&&g){
   const f={id:m.id,ghost:g,body:new SpringBody(origin.x,origin.y,origin.vx||0,origin.vy||0),size:origin.w||42,cue,delay:m.delay??index*45,raf:0,wait:0};flights.set(m.id,f);prepared.push(f);
  }else{g?.remove();quickAudio.push(cue);if(m.quick)quickIds.push(m.id);}
 });
 selectedChip=null;updateAlloc();
 if(!motionReduce)quickIds.forEach(id=>{const el=document.querySelector("[data-coin='"+id+"']");if(el){el.classList.add("token-land");setTimeout(()=>{if(el.isConnected)el.classList.remove("token-land")},240);}});
 mobileAllocationFeedback(quickChanges);
 if(quickAudio.length)playFx(quickAudio.includes("land")?"land":"return");
 prepared.forEach(startFlight);
}
function assignChip(id,dest,fromPoint=null,quick=false){moveChips([{id,dest,from:fromPoint,quick}]);}
function resetAllocation(){if(activeScene!=="game"||pending||settling||cinematic||drag)return;moveChips(state.alloc.map((v,i)=>v!==null?{id:i,dest:null,quick:mobileUI()}:null).filter(Boolean));}
function allocateAll(dest){if(activeScene!=="game"||pending||settling||cinematic||drag)return;const free=state.alloc.map((v,i)=>v===null?{id:i,dest,quick:mobileUI()}:null).filter(Boolean);moveChips(free);}
function addTo(dest,quick=false){if(activeScene!=="game"||pending||settling||cinematic)return;let id=selectedChip!==null&&state.alloc[selectedChip]===null?selectedChip:state.alloc.indexOf(null);if(id<0){const el=$("#bank");el.classList.remove("shake");void el.offsetWidth;el.classList.add("shake");toast("筹码已投完，可撤回调整。");return;}assignChip(id,dest,null,quick);}
function removeFrom(dest,quick=false){if(activeScene!=="game"||pending||settling||cinematic)return;const id=state.alloc.lastIndexOf(dest);if(id>=0)assignChip(id,null,null,quick);}
app.addEventListener("click",e=>{if(activeScene!=="game"||pending||settling||cinematic||drag||Date.now()<suppressClick)return;const step=e.target.closest("[data-mobile-add],[data-mobile-remove]");if(step){if(!step.disabled){if(step.hasAttribute("data-mobile-add"))addTo(step.dataset.mobileAdd,true);else removeFrom(step.dataset.mobileRemove,true);}return;}const all=e.target.closest("[data-all]");if(all){allocateAll(all.dataset.all);return;}const coin=e.target.closest("[data-coin]");if(coin){let i=Number(coin.dataset.coin);if(flights.has(i))return;if(state.alloc[i]!==null)assignChip(i,null,null,mobileUI());else{selectedChip=selectedChip===i?null:i;playFx(selectedChip===null?"return":"pickup");updateAlloc();}return;}const card=e.target.closest("[data-card]");if(card)addTo(card.dataset.card,mobileUI());});
function nearestDrop(x,y){
 let closest=null,min=Infinity;const hit=document.elementFromPoint(x,y);if(mobileUI()&&hit?.closest(".alloc-footer,.topbar"))return null;const direct=hit?.closest("[data-card],[data-bank]");if(direct)return direct;
 for(const el of document.querySelectorAll("[data-card],[data-bank]")){const r=el.getBoundingClientRect();const dx=Math.max(r.left-x,0,x-r.right),dy=Math.max(r.top-y,0,y-r.bottom),d=Math.hypot(dx,dy);if(d<min){min=d;closest=el;}}
 return min<(matchMedia("(pointer:coarse)").matches?35:25)?closest:null;
}
function snapDestination(el,id){
 if(!el)return null;
 const dest=el.hasAttribute("data-bank")?null:el.dataset.card;
 if(state.alloc[id]===dest)return coinCenter(id);
 const target=el.querySelector(".slot");return centerOf(target)||centerOf(el);
}
function setDragTarget(d,target){if(d.target===target)return;d.target?.classList.remove("is-target");d.target=target;target?.classList.add("is-target");}
function autoScrollDrag(d){
 if(!mobileUI()||d.pointerType==="mouse")return;
 const top=document.querySelector(".topbar")?.getBoundingClientRect().bottom||55,bottom=$("#commitBtn")?.closest(".alloc-footer")?.getBoundingClientRect().top||window.innerHeight;
 const dy=d.y<top+48?-Math.min(11,(top+48-d.y)*.19):d.y>bottom-55?Math.min(11,(d.y-bottom+55)*.19):0;
 if(dy)window.scrollBy(0,dy);
}
function animateDrag(d){
 let last=performance.now();const frame=now=>{if(drag!==d||!d.active)return;const dt=Math.min(.05,(now-last)/1000||.016);last=now;autoScrollDrag(d);const target=nearestDrop(d.x,d.y);setDragTarget(d,target);const snap=snapDestination(target,d.id);let tx=d.x,ty=d.y;
 if(snap){const dist=Math.hypot(snap.x-d.x,snap.y-d.y),pull=clamp(.46-dist*.0011,.13,.46);tx+=(snap.x-tx)*pull;ty+=(snap.y-ty)*pull;}
 d.body.step(tx,ty,dt,660,35);placeGhost(d.ghost,d.body,1.15,clamp(d.body.vx*.026,-20,20));d.raf=requestAnimationFrame(frame);};d.raf=requestAnimationFrame(frame);
}
app.addEventListener("pointerdown",e=>{const el=e.target.closest("[data-coin]");if(!el||activeScene!=="game"||pending||settling||cinematic||e.button!==0||drag||flights.has(Number(el.dataset.coin)))return;const p=centerOf(el);drag={id:Number(el.dataset.coin),startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,element:el,active:false,pointer:e.pointerId,pointerType:e.pointerType,target:null,origin:p,raf:0};try{el.setPointerCapture(e.pointerId)}catch{}});
document.addEventListener("pointermove",e=>{if(!drag||drag.pointer!==e.pointerId)return;const d=drag;d.x=e.clientX;d.y=e.clientY;let dx=d.x-d.startX,dy=d.y-d.startY;if(!d.active&&Math.hypot(dx,dy)<7)return;
 if(!d.active){d.active=true;playFx("pickup");d.element.classList.add("dragging-origin");d.body=new SpringBody(d.origin?.x??d.x,d.origin?.y??d.y);d.ghost=makeGhost(d.origin||{x:d.x,y:d.y,w:42},1.12);d.ghost.classList.add("grabbed-token");
  if(motionReduce){d.body.x=d.x;d.body.y=d.y;}else animateDrag(d);
 }
 if(e.cancelable)e.preventDefault();if(motionReduce){autoScrollDrag(d);d.body.x=d.x;d.body.y=d.y;placeGhost(d.ghost,d.body,1.08,0);setDragTarget(d,nearestDrop(d.x,d.y));}
},{passive:false});
function endDrag(e,cancel=false){if(!drag||e.pointerId!==drag.pointer)return;const d=drag;drag=null;cancelAnimationFrame(d.raf||0);try{d.element.releasePointerCapture(e.pointerId)}catch{}if(!d.active)return;
 const target=!cancel?nearestDrop(e.clientX,e.clientY):null;d.target?.classList.remove("is-target");d.element.classList.remove("dragging-origin");d.ghost.classList.remove("grabbed-token");suppressClick=Date.now()+120;
 const dest=target?(target.hasAttribute("data-bank")?null:target.dataset.card):state.alloc[d.id];
 moveChips([{id:d.id,dest,force:true,from:{x:d.body.x,y:d.body.y,vx:d.body.vx,vy:d.body.vy,w:d.origin?.w||42},ghost:d.ghost,delay:0}]);
}
document.addEventListener("pointerup",e=>endDrag(e,false));document.addEventListener("pointercancel",e=>endDrag(e,true));

function lockInteraction(on){app.inert=on;document.querySelector(".topbar").inert=on;}
function animateSettlement(){
 if(motionReduce){showFeedback();return;}
 settling=true;syncAllocReadiness();lockInteraction(true);
 const ids=state.alloc.map((v,i)=>v===null?null:i).filter(v=>v!==null),n=ids.length,starts=ids.map(coinCenter);const overlay=document.createElement("div");overlay.className="settlement-overlay";if(pending?.projectFeedback?.synergy)overlay.classList.add("asset-settle-fusion");if(pending?.projectFeedback?.reuse)overlay.classList.add("asset-settle-echo");overlay.setAttribute("role","status");overlay.setAttribute("aria-live","polite");
 overlay.innerHTML='<div class="settle-grid"></div><div class="settlement-center"><div class="settle-ring outer"></div><div class="settle-ring middle"></div><div class="settle-ring inner"></div><div class="settle-hub" id="settleHub"><span class="settle-count" id="settleCount">0/'+n+'</span><span>筹码结算</span></div></div>';
 document.body.appendChild(overlay);requestAnimationFrame(()=>overlay.classList.add("active"));
 let arrived=0,done=false;
 const close=()=>{if(done)return;done=true;overlay.classList.add("settlement-complete");setTimeout(()=>{overlay.classList.add("leaving");setTimeout(()=>{overlay.remove();settling=false;lockInteraction(false);document.querySelectorAll("[data-coin].inflight").forEach(el=>el.classList.remove("inflight"));showFeedback();},140);},230);};
 const arrival=()=>{arrived++;playFx("land",.60);$("#settleCount").textContent=arrived+"/"+n;const h=$("#settleHub");h.classList.remove("hub-bump");void h.offsetWidth;h.classList.add("hub-bump");if(arrived===n)close();};
 const center=()=>centerOf($("#settleHub"));
 starts.forEach((p,j)=>{const i=ids[j],target=document.querySelector("[data-coin='"+i+"']");if(target)target.classList.add("inflight");if(!p){arrival();return;}const g=makeGhost(p);g.classList.add("settle-token");
  const f=pending?.projectFeedback,id=state.alloc[i],pair=f?.synergy?SYNERGIES.find(x=>x.id===f.synergy.id):null;
  if(pair?.assets.includes(id)||f?.reuse?.id===id){g.classList.add("asset-return-token");g.style.setProperty("--asset-fx",fxColor(id));if(f?.reuse?.id===id)g.classList.add("asset-echo-token");}
  const body=new SpringBody(p.x,p.y,((i%2)*2-1)*100,-180-i*30);
  setTimeout(()=>{let last=performance.now(),t0=last;const f=now=>{if(!overlay.isConnected){g.remove();return;}let c=center();if(!c){g.remove();arrival();return;}body.step(c.x,c.y,Math.min(.045,(now-last)/1000||.016),210,21);last=now;const dist=Math.hypot(c.x-body.x,c.y-body.y);placeGhost(g,body,.62+Math.min(.43,dist/420),clamp(body.vx*.027,-30,30));if(now-t0>(mobileUI()?110:200)&&(body.resting(c.x,c.y)||dist<7)||now-t0>(mobileUI()?460:850)){g.remove();arrival();return;}requestAnimationFrame(f);};requestAnimationFrame(f);},j*(mobileUI()?35:76));
 });
}
/* Two short ceremonies at the edges of the journey; visual only. */
function arriveChapter(i){
 beginRound(i);
 if(!motionReduce){const screen=app.querySelector?.(".screen");if(screen?.classList)screen.classList.add("chapter-soft");}
}
function launchFirstChapter(){
 if(cinematic)return;
 if(motionReduce){arriveChapter(0);return;}
 const artEl=app.querySelector(".cover-art"),copy=app.querySelector(".cover-copy");
 if(!artEl){arriveChapter(0);return;}
 cinematic=true;lockInteraction(true);
 const rect=artEl.getBoundingClientRect(),layer=artEl.cloneNode(true),oldCanvas=artEl.querySelector("canvas"),newCanvas=layer.querySelector("canvas");
 if(oldCanvas&&newCanvas){newCanvas.width=oldCanvas.width;newCanvas.height=oldCanvas.height;newCanvas.getContext("2d").drawImage(oldCanvas,0,0);}
 layer.querySelectorAll("[id]").forEach(e=>e.removeAttribute("id"));
 layer.classList.add("cover-handoff");layer.setAttribute("aria-hidden","true");
 Object.assign(layer.style,{left:rect.left+"px",top:rect.top+"px",width:rect.width+"px",height:rect.height+"px",minHeight:"0"});
 document.body.appendChild(layer);artEl.style.visibility="hidden";copy?.classList.add("cover-copy-launch");
 stopCover();
 requestAnimationFrame(()=>layer.classList.add("lift"));
 setTimeout(()=>{
  try{arriveChapter(0);
   const target=$("#sceneWorld")||app.querySelector(".scene-story"),dest=target?.getBoundingClientRect();
   if(dest){const scale=Math.min(dest.width/rect.width,dest.height/rect.height,1.08);layer.style.transform="translate("+(dest.left+dest.width/2-rect.left-rect.width/2)+"px,"+(dest.top+dest.height/2-rect.top-rect.height/2)+"px) scale("+scale+")";}
   layer.classList.add("handoff-out");
  }finally{setTimeout(()=>{layer.remove();cinematic=false;lockInteraction(false);syncAllocReadiness();},420);}
 },250);
}
function revealMaturitySource(history,id,threshold,beforeRound){
 let total=0;
 for(const f of history){if(f.round>=beforeRound)break;total+=f.counts[id]||0;if(total>=threshold)return f.round;}
 return null;
}
function revealMemoryData(data){
 const history=data.project?.history||[];
 return history.filter(f=>f.round>=0&&f.round<6).slice(0,6).map(f=>{
  const base=achievementFor(f,f.round),pair=f.synergy?SYNERGIES.find(x=>x.id===f.synergy.id):null;
  const reuse=f.reuse&&byId[f.reuse.id]?f.reuse:null,opportunity=f.opportunity||null;
  const source=reuse?revealMaturitySource(history,reuse.id,reuse.strength>=2?8:4,f.round):opportunity?.earnedAt;
  const color=pair?fxColor(pair.assets[0]):reuse?fxColor(reuse.id):opportunity?"#f5d08e":base.color;
  const secondary=pair?fxColor(pair.assets[1]):reuse?fxColor(reuse.id):color;
  const glyphs=pair?pair.assets.map(id=>({glyph:byId[id].glyph,color:fxColor(id)})):reuse?[{glyph:byId[reuse.id].glyph,color:fxColor(reuse.id)}]:[{glyph:base.glyph,color}];
  return {round:f.round,source:source===null||source===undefined?f.round:source,color,secondary,glyphs,synergy:Boolean(pair),reuse:Boolean(reuse),reuseStrength:reuse?.strength||0,reuseGlyph:reuse?byId[reuse.id].glyph:"",reuseColor:reuse?fxColor(reuse.id):color,opportunity:Boolean(opportunity),bonus:Boolean(pair||reuse||opportunity)};
 });
}
function revealMemoryMarkup(data){
 const memories=revealMemoryData(data);if(!memories.length)return "";
 const positions=[[-.84,-.95],[-1,0],[-.84,.95],[.84,-.95],[1,0],[.84,.95]];
 const nodes=memories.map((m,j)=>{
  const [x,y]=positions[j],flags=(m.synergy?" is-fusion":"")+(m.reuse?" is-reuse":"")+(m.reuseStrength>=2?" is-double":"")+(m.opportunity?" is-opportunity":"")+(m.bonus?" is-bonus":"");
  return '<div class="reveal-memory'+flags+'" data-memory-round="'+m.round+'" data-memory-source="'+m.source+'" style="--mx:'+x+';--my:'+y+';--memory-a:'+m.color+';--memory-b:'+m.secondary+';--memory-reuse:'+m.reuseColor+';--memory-delay:'+(65+72*j)+'ms"><span class="memory-trail"></span><span class="memory-tile">'+spriteThumb(m.source)+'<span class="memory-runes">'+m.glyphs.map(g=>'<b style="--rune-color:'+g.color+'">'+g.glyph+'</b>').join("")+'</span></span>'+(m.reuse?'<i class="memory-echo"></i>'+(m.reuseStrength>=2?'<i class="memory-echo second"></i>':'')+(m.synergy?'<i class="memory-reuse-mark">'+m.reuseGlyph+'</i>':''):'')+(m.opportunity?'<i class="memory-opportunity-mark"></i>':'')+'</div>';
 }).join("");
 const bonusColors=[...new Set(memories.filter(m=>m.bonus).flatMap(m=>[m.color,m.secondary,...(m.reuse?[m.reuseColor]:[]),...(m.opportunity?["#f5d08e"]:[])]))];
 const palette=(bonusColors.length?[...bonusColors,bonusColors[0]]:[cardSkin(data.code).foil,cardSkin(data.code).foil]).join(",");
 return '<div class="reveal-memory-layer" aria-hidden="true">'+nodes+'<span class="memory-seal-wave"></span><span class="memory-seal-wave second"></span></div><div class="reveal-resonance" aria-hidden="true" style="--resonance-gradient:conic-gradient(from 35deg,'+palette+')"></div>';
}
function drawRevealFingerprint(cv,data){
 if(!cv.isConnected||typeof cv.getContext!=="function")return;
 const r=cv.getBoundingClientRect();if(r.width<1||r.height<1)return;
 const dpr=Math.min(mobileUI()?1.3:1.65,window.devicePixelRatio||1);
 cv.width=Math.max(1,Math.round(r.width*dpr));cv.height=Math.max(1,Math.round(r.height*dpr));
 const cx=cv.getContext("2d");if(!cx)return;cx.setTransform(dpr,0,0,dpr,0,0);
 art(cx,0,0,r.width,r.height,ASSETS.map(a=>data.scores[a.id]),data.profile,{dark:true,background:false,seed:data.code.split("").reduce((a,c)=>a+c.charCodeAt(0),13),phase:0});
}
function runCinematic({title,sub="",kind="chapter",accent="#a6e7c2",chapter="",direction=0,data=null,sceneImage=null},next){
 if(cinematic)return;if(motionReduce){next();return;}
 cinematic=true;lockInteraction(true);
 const ov=document.createElement("div");ov.className="chapter-curtain "+kind+(sceneImage?" with-scene":"")+(data?" reveal-ceremony":"");ov.style.setProperty("--curtain-accent",accent);ov.style.setProperty("--route-shift",(direction*40)+"px");ov.setAttribute("role","status");
 ov.innerHTML=(sceneImage?'<div class="curtain-scene"><img src="'+sceneImage+'" alt=""></div><div class="curtain-scene-shade"></div>':"")+'<div class="curtain-grid"></div><div class="curtain-tunnel" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b></div><div class="curtain-content">'+(chapter?'<span class="curtain-index">'+chapter+'</span>':'')+'<h2>'+title+'</h2>'+(sub?'<p>'+sub+'</p>':'')+'</div><div class="curtain-line"></div>';
 document.body.appendChild(ov);
 let revealFrame=0;
 if(data){
  const skin=cardSkin(data.code);ov.style.setProperty("--curtain-accent",skin.foil);
  const memories=document.createElement("div");memories.className="reveal-memory-wrap";memories.setAttribute("aria-hidden","true");memories.innerHTML=revealMemoryMarkup(data);ov.appendChild(memories);
  const stage=document.createElement("div");stage.className="reveal-card-stage";
  stage.innerHTML='<div class="reveal-foil-flash"></div><div class="reveal-card-object"><div class="reveal-card-face reveal-card-back"><div class="reveal-seal"><span>D</span></div></div><div class="reveal-card-face reveal-card-front"><canvas width="1080" height="1350" aria-hidden="true"></canvas></div></div><div class="reveal-stars" aria-hidden="true">'+Array.from({length:22},(_,j)=>'<i style="--a:'+(j*360/22)+'deg;--r:'+(155+(j*31)%135)+'"></i>').join("")+'</div>';
  ov.appendChild(stage);
  const card=stage.querySelector("canvas");if(card){drawShareCard(card,data);loadPortrait(data.code).then(()=>{if(card.isConnected)drawShareCard(card,data);});}
  const cv=document.createElement("canvas");cv.className="reveal-fingerprint";cv.setAttribute("aria-hidden","true");ov.appendChild(cv);
  revealFrame=requestAnimationFrame(()=>drawRevealFingerprint(cv,data));
 }
 requestAnimationFrame(()=>ov.classList.add("active"));
 const duration=data?2670:sceneImage?1000:790;
 setTimeout(()=>{try{next();}finally{ov.classList.add("exit");setTimeout(()=>{cancelAnimationFrame(revealFrame);ov.remove();cinematic=false;lockInteraction(false);syncAllocReadiness();},310);}},duration);
}
function transitionChapter(i){
 if(i===0&&activeScene==="cover"){launchFirstChapter();return;}
 arriveChapter(i);
}
function revealResult(){
 if(cinematic)return;
 const data=resultData();loadPortrait(data.code);
 if(motionReduce)playFx("reveal");else setTimeout(()=>playFx("reveal"),1150);
 runCinematic({title:"人格揭晓",sub:"",accent:cardSkin(data.code).foil,kind:"reveal",data},showResult);
}

function commit(){if(activeScene!=="game"||!allocationState().valid||pending||flights.size||settling||cinematic)return;const r=getView(),c=countsFor(state.alloc),i=state.round;const a=allocationState(),entry={round:i,counts:c,options:[...state.order],route:null,available:a.n,spent:a.spent,carryIn:state.carryIn,carryOut:a.remain};const projectFeedback=advanceProject(c,i);state.reserve=a.remain;state.history.push(entry);ASSETS.forEach(a=>state.scores[a.id]+=c[a.id]);
 pending={r,c,i,gate:r.gate,artifact:null,tie:false,projectFeedback,reserve:a.remain};if(r.gate!==undefined){const [a,b]=PAIRS[r.gate];if(c[a]===c[b])pending.tie=true;else state.routes[r.gate]=c[a]>c[b]?0:1;}
 if(r.artifact!==undefined){let a=ROUTES[r.artifact][state.routes[r.artifact]];state.artifacts[r.artifact]=a;pending.artifact=a;}
 animateSettlement();}
function unresolvedAxes(){const scores=prefScores(state.history);return PAIRS.map((p,i)=>scores[p[0]]===scores[p[1]]&&![0,1].includes(state.ties[i])?i:-1).filter(i=>i>=0);}
function finalChoiceHTML(){
 const scores=prefScores(state.history),ties=PAIRS.map((p,i)=>scores[p[0]]===scores[p[1]]?i:-1).filter(i=>i>=0);if(!ties.length)return "";
 return '<section class="final-choices" aria-label="同分维度的最后行动"><h3>最后的取舍</h3>'+ties.map(i=>{const t=TIE_QUESTIONS[i];return '<div class="final-choice-row" role="group" aria-label="'+t.q+'"><span>'+t.q+'</span><div>'+state.tieOrder[i].map(j=>'<button type="button" class="final-choice-btn'+(state.ties[i]===j?' chosen':'')+'" data-final-axis="'+i+'" data-final-value="'+j+'" aria-pressed="'+(state.ties[i]===j)+'">'+t.a[j]+'</button>').join("")+'</div></div>';}).join("")+'</section>';
}
function branchChoicesHTML(i,gate,selected){
 if(gate===undefined)return "";
 return '<div class="route-choice branch-switcher"><div class="branch-heading"><h3>选择下一幕</h3></div><div class="route-choice-grid" role="group" aria-label="选择下一幕">'+ROUTES[gate].map((x,j)=>{
  const chosen=selected===j;
  return '<button type="button" class="route-btn route-image-btn branch-card'+(chosen?' chosen':'')+'" data-route="'+j+'" aria-pressed="'+chosen+'"><div class="route-visual">'+spriteEnsemble(i+1,j,"thumb")+'</div><div class="route-label"><strong>'+x.name+'</strong></div><span class="branch-check" aria-hidden="true">'+(chosen?'✓':'')+'</span></button>';
 }).join("")+'</div></div>';
}
function selectBranch(gate,value){
 if(!pending||pending.gate!==gate||![0,1].includes(value))return false;
 state.routes[gate]=value;
 return true;
}
function showFeedback(){const {r,c,i,gate,artifact,tie,projectFeedback}=pending;repaintProjectScene(projectFeedback);const actualGate=gate!==undefined?state.routes[gate]:null;
 const routeHTML=branchChoicesHTML(i,gate,actualGate);
 openDialog('<div class="modal-content reward-dialog">'+projectFeedbackHTML(projectFeedback,i)+routeHTML+(i===5?finalChoiceHTML():"")+'<div class="modal-actions"><button class="primary" id="nextBtn" '+((gate!==undefined&&actualGate===null)||(i===5&&unresolvedAxes().length)?"disabled":"")+'>'+(i===5?"揭晓人格":"继续旅程")+' <span class="arrow">→</span></button></div></div>',"feedback");
 if(!projectFeedback.sparkPlayed){projectFeedback.sparkPlayed=true;playFx("reward");requestAnimationFrame(()=>playRewardSparks(projectFeedback,i));}

 // A route is provisional until Continue. Update only the choice buttons;
 // this never replays achievements, re-renders the dialog, or settles assets again.
 dialogInner.querySelectorAll("[data-route]").forEach(btn=>btn.onclick=()=>{
  const v=Number(btn.dataset.route);
  if(!selectBranch(gate,v))return;
  dialogInner.querySelectorAll("[data-route]").forEach(b=>{
   const selected=Number(b.dataset.route)===state.routes[gate];
   b.classList.toggle("chosen",selected);b.setAttribute("aria-pressed",String(selected));
   const mark=b.querySelector(".branch-check");if(mark)mark.textContent=selected?"✓":"";
  });
  $("#nextBtn").disabled=false;
 });
 dialogInner.querySelectorAll("[data-final-axis]").forEach(btn=>btn.onclick=()=>{
  const axis=Number(btn.dataset.finalAxis);state.ties[axis]=Number(btn.dataset.finalValue);
  dialogInner.querySelectorAll('[data-final-axis="'+axis+'"]').forEach(b=>{const selected=Number(b.dataset.finalValue)===state.ties[axis];b.classList.toggle("chosen",selected);b.setAttribute("aria-pressed",String(selected));});
  $("#nextBtn").disabled=unresolvedAxes().length>0;
 });
 $("#nextBtn").onclick=()=>{
  if((gate!==undefined&&state.routes[gate]===null)||(i===5&&unresolvedAxes().length))return;
  if(gate!==undefined){const entry=state.history.find(h=>h.round===i);if(entry)entry.route=state.routes[gate];}
  closeDialog();pending=null;if(i<5)transitionChapter(i+1);else finishGame();
 };
}
function finishGame(){if(unresolvedAxes().length)return;revealResult();}
function styleResult(history){
 const max=history.map(h=>Math.max(...Object.values(h.counts))/Math.max(investedFor(h),1));
 const all=max.filter(n=>n===1).length,core=max.filter(n=>n>=2/3).length,balance=max.filter(n=>n<=.5).length;
 if(all>=4)return {name:"集中配置型",desc:"至少四章将当章投入的筹码集中于一项行动。",code:"FOCUS"};
 if(core>=4)return {name:"核心配置型",desc:"至少四章将当章投入筹码的三分之二以上配置于一项行动。",code:"CORE"};
 if(balance>=4)return {name:"均衡配置型",desc:"至少四章的单项行动投入均不超过当章实际投入的一半。",code:"BALANCED"};
 return {name:"灵活配置型",desc:"各章的投入集中程度随情境变化。",code:"FLEXIBLE"};
}
function axisEvidence(p,i,s=prefScores(state.history)){
 const a=s[p[0]],b=s[p[1]],t=a+b,delta=Math.abs(a-b),tie=a===b,observations=state.history.filter(h=>p.some(k=>h.counts[k]>0)).length,weak=observations<2||t<=STAGE_WEIGHT/2;
 const winner=tie?p[state.ties[i]]:a>b?p[0]:p[1];
 const strength=!t?"none":tie?"balanced":weak?"weak":delta/t<=.2?"slight":delta/t>=.5?"strong":"moderate";
 return {a:p[0],b:p[1],v1:a,v2:b,total:t,winner,tie,weak,observations,slight:strength==="slight",strength};
}
function resultData(){const s=state.scores,prefs=prefScores(state.history),axes=PAIRS.map((p,i)=>axisEvidence(p,i,prefs));const code=axes.map(a=>a.winner).join("");return{code,profile:PROFILES[code],scores:{...s},preferences:prefs,axes,style:styleResult(state.history),ending:ENDINGS[state.routes.join("")],routes:state.routes.map((v,i)=>ROUTES[i][v]),history:state.history,project:state.project,outcome:projectOutcome(state.project)};}
function storyInvestmentTitle(scores){
 const ranked=leadingAssets(scores),first=ranked[0];
 if(!first)return "完成设计旅程";
 const leaders=ranked.filter(a=>(scores[a.id]||0)===(scores[first.id]||0));
 if(leaders.length===1)return "累计投入："+first.name;
 if(leaders.length===2)return "累计投入双主线："+leaders.map(a=>a.short).join("与");
 if(leaders.length===ASSETS.length)return "六类资产累计等量投入";
 return "累计投入："+leaders.length+"项资产并列首位";
}
function mainAction(h){
 if(!h)return "";
 const sorted=leadingAssets(h.counts),top=sorted[0];
 if(!top)return "";
 const tied=sorted.filter(x=>h.counts[x.id]===h.counts[top.id]);
 const opts=h.options||[];const name=a=>opts.find(x=>x[0]===a.id)?.[1]||a.name;
 if(sorted.length===1)return (h.carryOut?"将本章已投入资源集中于「":"把全部资源投入「")+name(top)+"」";
 if(tied.length>1)return "在"+tied.map(a=>"「"+name(a)+"」").join("、")+"之间平衡投入"+(sorted.length>tied.length?"，同时关注"+sorted.slice(tied.length).map(a=>"「"+name(a)+"」").join("、"):"");
 return "重点投入「"+name(top)+"」，同时关注"+sorted.slice(1).map(a=>"「"+name(a)+"」").join("、");
}
function storyData(d){
 const ph=d.project?.history||[],h=d.history||[];
 const title=storyInvestmentTitle(d.scores);
 const parts=[
 {chapter:1,label:"相遇与理解",title:d.routes?.[0]?.name||"需求探索",text:"项目启动时，你"+mainAction(h[0])+"，随后选择"+(d.routes?.[0]?.name||"需求探索")+"。面对"+(ph[1]?.eventTitle||"下一步探索")+"，你"+mainAction(h[1])+"。"+(ph[1]?.clientMsg||"")},
 {chapter:3,label:"取舍与突破",title:d.routes?.[1]?.name||"方案深化",text:"评审进入「"+(ph[2]?.eventTitle||"共同评审")+"」。你"+mainAction(h[2])+"，随后沿着"+(d.routes?.[1]?.name||"深化方向")+"继续推进。面对增值机会，你"+mainAction(h[3])+"。"+(ph[3]?.clientMsg||"")},
 {chapter:5,label:"交付与信任",title:d.routes?.[2]?.name||"交付复盘",text:"临近交付，"+(ph[4]?.eventTitle||"项目出现变更")+"。你"+mainAction(h[4])+"，最终走进"+(d.routes?.[2]?.name||"交付路线")+"，最后一轮，你"+mainAction(h[5])+"。"+(ph[5]?.clientMsg||"")}
 ];
 const highlight=ph.slice().reverse().find(f=>f.eventStatus==="resolved"&&f.appreciation)||ph.at(-1);
 const outcome=projectOutcome(d.project||state.project);
 const closedLater=ph.reduce((n,f)=>n+f.repaired.length,0);
 const reused=ph.filter(f=>f.reuse).length,combos=ph.filter(f=>f.synergy).length;
 const milestone=combos||reused?"旅程中触发"+(combos?" "+combos+" 次资产协同":"")+(combos&&reused?"、":"")+(reused?" "+reused+" 次资产复用":"")+"。":"";
 const tail=milestone+(closedLater>0?"后续章节还解决了 "+closedLater+" 项待确认事项。":"")+outcome.desc;
 return {title,parts,highlight,tail,outcome};
}
function storyHTML(d){
 const s=storyData(d);
 const summary=s.outcome.title+(s.outcome.open.length?" · "+s.outcome.open.length+" 项待跟进":"");
 return '<div class="story-cover mini-story" style="--story-color:'+d.profile.accent+'">'+spriteEnsemble(5,null,"story",d.code)+'<div class="story-cover-shade"></div><div class="story-cover-copy"><small>我的项目故事</small><h2>'+s.title+'</h2><p>'+d.ending+'</p></div></div><div class="story-route-grid">'+s.parts.map((x,j)=>{const f=d.project.history[x.chapter],a=f?achievementFor(f,x.chapter):null;return '<div class="story-route-item"><div class="story-route-picture">'+spriteEnsemble(x.chapter,null,"thumb")+(a?'<span class="story-route-mark" style="--route-reward:'+a.color+'" title="'+a.name+'" aria-label="'+a.name+'">'+a.glyph+'</span>':'')+'</div><strong>'+x.title.replace("路线","")+'</strong></div>'}).join("")+'</div><p class="story-summary">'+summary+'</p>';
}

const NORMAN_LENS={
 U:{concept:"以人为中心的设计 · 观察",meaning:"先理解真实使用情境，再定义需要解决的问题。",next:"安排一次真实场景观察，验证关键假设。",source:"Rethinking Design Thinking (2013)",url:"https://jnd.org/rethinking-design-thinking/"},
 B:{concept:"真实世界的设计约束",meaning:"将使用者需求放在真实的组织、目标和资源约束中理解。",next:"把业务目标和用户需求写成可共同检验的目标。",source:"Design as Practiced (2008)",url:"https://jnd.org/design-as-practiced/"},
 S:{concept:"概念模型与可理解性",meaning:"清晰一致的结构帮助使用者理解系统，并预期行动的结果。",next:"让用户用自己的方式解释流程，检查概念模型是否清晰。",source:"Affordance, Conventions and Design (2008)",url:"https://jnd.org/affordance-conventions-and-design-part-2/"},
 E:{concept:"以人为中心的设计 · 创意迭代",meaning:"用多种构想和小规模实验不断检验、重构问题与解法。",next:"为一个新构想建立低成本原型，并观察真实使用反馈。",source:"Rethinking Design Thinking (2013)",url:"https://jnd.org/rethinking-design-thinking/"},
 Q:{concept:"情感化设计 · 行为层",meaning:"实际使用时的理解、控制、反馈和感受，共同影响体验质量。",next:"观察关键任务中的可理解性、反馈和使用感受。",source:"Emotional Design: People and Things (2008)",url:"https://jnd.org/emotional-design-people-and-things/"},
 D:{concept:"以人为中心的设计 · 原型与测试",meaning:"缩短从想法到实际反馈的距离，给下一轮迭代留下依据。",next:"在交付前约定一次小规模使用测试，并记录迭代项。",source:"Rethinking Design Thinking (2013)",url:"https://jnd.org/rethinking-design-thinking/"}
};
function normanData(d){
 const lens=d.axes.map((axis,i)=>{
  const id=axis.winner,l=NORMAN_LENS[id];
  const h=d.history.filter(x=>x.counts[id]>0).sort((x,y)=>y.counts[id]/investedFor(y)-x.counts[id]/investedFor(x)||x.round-y.round)[0];
  return {...l,axis:AXIS_NAMES[i],asset:byId[id].name,id,axisEvidence:axis,action:h?.options.find(x=>x[0]===id)?.[1]||"",chapter:h?h.round+1:null,spent:h?.counts[id]||0,budget:h?investedFor(h):0};
 });
 const ordered=lens.filter(x=>x.chapter&&x.axisEvidence.strength!=="none").sort((a,b)=>Number(b.axisEvidence.weak===false)-Number(a.axisEvidence.weak===false)||(Math.abs(b.axisEvidence.v1-b.axisEvidence.v2)-Math.abs(a.axisEvidence.v1-a.axisEvidence.v2)));
 const best=ordered[0]||lens[0];
 return {lens,best,next:NORMAN_LENS[PAIRS[d.axes.indexOf(best.axisEvidence)].find(x=>x!==best.id)].next};
}
function normanHTML(d,detail=false){
 const n=normanData(d),b=n.best;
 if(!detail)return '<div class="norman-insight"><small>诺曼设计视角</small><strong>'+b.concept+'</strong><p>'+(b.chapter?("第 "+b.chapter+" 章，你选择「"+b.action+"」。"+b.meaning):"投入证据有限，结果反映最后的取舍。")+'</p></div>';
 return '<div class="norman-details"><h3>人格判定依据 · 诺曼设计方法</h3>'+n.lens.map(x=>'<div class="norman-evidence"><strong>'+x.axis+' · '+x.asset+'</strong><p>'+x.concept+'</p><p>'+(x.chapter?'第 '+x.chapter+' 章「'+x.action+'」 · '+x.spent+'/'+x.budget+'T':"本方向无筹码投入")+(x.axisEvidence.tie?' · 同分取舍':x.axisEvidence.weak?' · 依据较少':'')+'</p><p>'+x.meaning+'</p><a href="'+x.url+'" target="_blank" rel="noopener noreferrer">Don Norman · '+x.source+' ↗</a></div>').join("")+'<p class="profile-reminder"><strong>下次可尝试：</strong>'+n.next+'</p><p class="profile-reminder">原创娱乐模型，基于设计决策行为，未经心理测量验证。</p></div>';
}
function showResult(){const d=resultData();finalData=d;const p=d.profile;
 const assetList=ASSETS.map(a=>'<div class="asset-row"><span class="dot" style="background:'+a.color+'"></span><span>'+a.name+'</span><span class="value">'+PCT(d.scores[a.id]).toFixed(1)+'%</span></div>').join("");
 const assetBar=ASSETS.map(a=>d.scores[a.id]===0?"":'<div title="'+a.name+' '+PCT(d.scores[a.id])+'%" style="flex:'+d.scores[a.id]+';background:'+a.color+'"></div>').join("");
 const axes=d.axes.map((a,i)=>{let p1=a.total?a.v1/a.total*100:0,p2=a.total?100-p1:0;let note={none:"未投入 · 最后选择",balanced:"均衡 · 最后选择",weak:"依据较少",slight:"轻度偏好",moderate:"相对偏好",strong:"明显偏好"}[a.strength];return '<div><div class="axis-labels"><span class="'+(a.winner===a.a?"dominant":"")+'">'+byId[a.a].name+'</span><span class="'+(a.winner===a.b?"dominant":"")+'">'+byId[a.b].name+'</span></div><div class="axis-track"><div style="width:'+p1+'%;background:'+byId[a.a].color+'"></div><div style="width:'+p2+'%;background:'+byId[a.b].color+'"></div></div><div class="axis-sub"><span>'+AXIS_NAMES[i]+' · '+note+'</span><span class="num">'+(a.total?Math.round(p1)+'% : '+(100-Math.round(p1))+'%': '暂无投入')+'</span></div></div>'}).join("");
 setScreen("result",'<section class="screen"><header class="result-top"><h1>你的设计人格</h1></header><div class="result-grid compact-result" style="--result-accent:'+cardSkin(d.code).foil+'"><section class="share-panel"><div class="share-card"><canvas id="resultCanvas" width="1080" height="1350" role="img" aria-label="设计人格分享卡：'+p.name+' '+d.code+'"></canvas></div><div class="share-buttons"><button class="primary" id="shareResult">分享结果 <span class="arrow" aria-hidden="true">↗</span></button></div></section><div class="report"><article class="report-card result-identity"><div class="identity-row"><h2>'+p.name+'</h2><span class="code">'+d.code+'</span></div><p class="identity-desc">'+p.strength+'</p><div class="identity-meta"><span>'+d.style.name+'</span><span>互补搭档 · '+p.partner+'</span></div>'+normanHTML(d)+'<details class="profile-details"><summary>人格分析与依据</summary><p class="profile-reminder">'+p.desc+'</p><div class="compact-asset-details"><p class="profile-reminder">累计资产投入</p><div class="portfolio-bar" role="img" aria-label="六类资产组成">'+assetBar+'</div><div class="asset-grid">'+assetList+'</div></div><p class="profile-reminder">人格取向 · 六章等权</p><div class="axes">'+axes+'</div><p class="profile-reminder">'+p.blind+'</p>'+normanHTML(d,true)+'</details></article><article class="report-card project-card">'+storyHTML(d)+'<details class="story-journal"><summary>完整故事</summary><div class="story-chapters">'+storyData(d).parts.map(x=>'<div class="story-chapter"><div class="story-chapter-visual">'+spriteEnsemble(x.chapter,null,"thumb")+'</div><div class="story-chapter-copy"><small>'+x.label+'</small><p>'+x.text+'</p></div></div>').join("")+'</div></details></article></div></div></section>');
 prepareResultImage(d);$("#shareResult").onclick=()=>shareResult(d);
}
function roundRect(ctx,x,y,w,h,r,fill){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill()}
const FONT='"PingFang SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif';
function canvasText(ctx,t,x,y,fs,weight,color,align="left"){ctx.font=weight+" "+fs+"px "+FONT;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="alphabetic";ctx.fillText(t,x,y)}
/* Eight collectible finishes. The identities and the original illustration assets stay intact. */
const CARD_SKINS={
 USQ:{base:"#101a3d",deep:"#080f22",glow:"#3d5fbb",foil:"#9caeff",light:"#e3ecff",ink:"#b9c9ff",motif:"moon",side:"right"},
 USD:{base:"#0c2c42",deep:"#08161d",glow:"#1d739c",foil:"#67d8da",light:"#d0fffa",ink:"#bce9f4",motif:"blueprint",side:"left"},
 UEQ:{base:"#33132e",deep:"#1b1029",glow:"#a83682",foil:"#f5a0da",light:"#ffe5f5",ink:"#f1b5e3",motif:"ribbon",side:"right"},
 UED:{base:"#073530",deep:"#071d24",glow:"#159a78",foil:"#a8f2a4",light:"#defff4",ink:"#b2eadb",motif:"velocity",side:"left"},
 BSQ:{base:"#1d3526",deep:"#091b18",glow:"#497b49",foil:"#debf73",light:"#fff3c6",ink:"#ddedc0",motif:"arch",side:"right"},
 BSD:{base:"#352219",deep:"#111923",glow:"#a96222",foil:"#ffc279",light:"#fff0d4",ink:"#f3d4ae",motif:"strategy",side:"left"},
 BEQ:{base:"#431d23",deep:"#241018",glow:"#be4138",foil:"#ff975f",light:"#ffe0bc",ink:"#ffcbb5",motif:"prism",side:"right"},
 BED:{base:"#261644",deep:"#111b27",glow:"#6f469d",foil:"#d8f48f",light:"#efffd9",ink:"#dbd0fa",motif:"orbit",side:"left"}
};
function cardSkin(code){return CARD_SKINS[code]||CARD_SKINS.USQ;}
function hexRGBA(hex,a){let h=hex.replace("#","");if(h.length===3)h=h.split("").map(v=>v+v).join("");return "rgba("+parseInt(h.slice(0,2),16)+","+parseInt(h.slice(2,4),16)+","+parseInt(h.slice(4,6),16)+","+a+")";}
function foilStroke(ctx,t,x1,y1,x2,y2,alpha=1){const g=ctx.createLinearGradient(x1,y1,x2,y2);g.addColorStop(0,hexRGBA(t.foil,.35*alpha));g.addColorStop(.28,hexRGBA(t.light,.94*alpha));g.addColorStop(.48,hexRGBA(t.glow,.48*alpha));g.addColorStop(.7,hexRGBA(t.foil,.91*alpha));g.addColorStop(1,hexRGBA(t.light,.34*alpha));return g;}
function pathPoly(ctx,pts,close=true){ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));if(close)ctx.closePath();}
function cardMotif(ctx,t,cx,cy){
 ctx.save();ctx.beginPath();ctx.rect(36,125,1008,878);ctx.clip();
 ctx.lineCap="round";ctx.lineJoin="round";
 const h=t.foil,l=t.light,seed=t.motif.split("").reduce((a,c)=>a+c.charCodeAt(0),41),rand=rng(seed);
 const line=(pts,a=.23,w=2)=>{pathPoly(ctx,pts,false);ctx.strokeStyle=hexRGBA(h,a);ctx.lineWidth=w;ctx.stroke();};
 const ellipse=(x,y,rx,ry,rot,alpha,w=2)=>{ctx.beginPath();ctx.ellipse(x,y,rx,ry,rot,0,Math.PI*2);ctx.strokeStyle=hexRGBA(h,alpha);ctx.lineWidth=w;ctx.stroke();};
 if(t.motif==="moon"){
  // Lunar engraved contours and silver crescents.
  for(let k=0;k<7;k++)ellipse(cx,cy,188+k*44,255+k*54,-.32,.09+k*.024,2);
  for(let k=0;k<3;k++){ctx.beginPath();ctx.ellipse(cx,cy,256+k*60,350+k*40,-.35,.25,3.45);ctx.strokeStyle=hexRGBA(l,.22-k*.04);ctx.lineWidth=k===0?7:2;ctx.stroke();}
  for(let j=0;j<36;j++){let a=j*Math.PI*2/36;line([[cx+355*Math.cos(a),cy+405*Math.sin(a)],[cx+(361+(j%3===0?14:0))*Math.cos(a),cy+(411+(j%3===0?14:0))*Math.sin(a)]],.28,2);}
 }else if(t.motif==="blueprint"){
  // Drafting grid and isometric structure.
  for(let x=48;x<1040;x+=62)line([[x,130],[x,973]],x%124===48?.19:.08,1);
  for(let y=130;y<1000;y+=62)line([[36,y],[1044,y]],.11,1);
  for(let i=0;i<5;i++){let x=160+i*142,y=780-i*72,w=155,h2=110;pathPoly(ctx,[[x,y],[x+w*.54,y-55],[x+w,y],[x+w,y+h2],[x+w*.54,y+h2+55],[x,y+h2]]);ctx.strokeStyle=hexRGBA(h,.35);ctx.lineWidth=2;ctx.stroke();line([[x,y],[x+w*.54,y+55],[x+w,y]],.31);line([[x+w*.54,y+55],[x+w*.54,y+h2+55]],.31);}
  line([[52,925],[52,183],[330,183]],.7,3);line([[1026,185],[1026,935],[830,935]],.5,3);
 }else if(t.motif==="ribbon"){
  // Distinct free-flowing iridescent petals.
  for(let i=0;i<9;i++){ctx.beginPath();ctx.moveTo(-70,420+i*60);ctx.bezierCurveTo(335,90+i*32,850,1000-i*14,1110,310+i*62);ctx.strokeStyle=hexRGBA(i%2?h:l,i%3===0?.23:.12);ctx.lineWidth=i%3===0?7:2;ctx.stroke();}
  for(let j=0;j<5;j++){let a=j*2*Math.PI/5;ctx.save();ctx.translate(cx,cy);ctx.rotate(a);ctx.beginPath();ctx.ellipse(0,-210,90,190,0,0,Math.PI*2);ctx.strokeStyle=hexRGBA(h,.22);ctx.lineWidth=3;ctx.stroke();ctx.restore();}
 }else if(t.motif==="velocity"){
  // Fast diagonal light lanes and angular slashes.
  for(let j=-4;j<14;j++){let y=110+j*92;line([[-40,y+330],[460,y+35],[1120,y-230]],j%4===0?.39:.11,j%4===0?5:2);}
  for(let k=0;k<3;k++){ctx.beginPath();ctx.ellipse(cx,cy+80,350+k*65,165+k*30,-.32,0,Math.PI*1.8);ctx.strokeStyle=hexRGBA(k===0?l:h,.27);ctx.lineWidth=k===0?5:2;ctx.stroke();}
  for(let i=0;i<7;i++){const x=65+i*127,y=936-i*31;line([[x,y],[x+27,y-16],[x+48,y-4]],.46,3);}
 }else if(t.motif==="arch"){
  // Art-deco arch architecture and gold-inlaid pillars.
  for(let k=0;k<6;k++){let radius=150+k*44,x=cx-radius,y=530-k*19;ctx.beginPath();ctx.moveTo(x,967);ctx.lineTo(x,y);ctx.arc(cx,y,radius,Math.PI,0);ctx.lineTo(cx+radius,967);ctx.strokeStyle=hexRGBA(h,.11+k*.045);ctx.lineWidth=k===5?6:2;ctx.stroke();}
  for(let j=0;j<5;j++)line([[55,750+j*43],[1025,750+j*43]],.12,2);
  for(let x of [75,117,958,1000]){line([[x,265],[x,950]],.22,3);}
 }else if(t.motif==="strategy"){
  // Tactical board, chess-like alternating tiles and rails.
  ctx.save();ctx.translate(cx,785);ctx.transform(1,-.16,.65,.42,0,0);
  for(let i=-6;i<6;i++)for(let j=-5;j<5;j++){ctx.fillStyle=hexRGBA(h,(i+j)%2===0?.10:.025);ctx.fillRect(i*72,j*72,68,68);}
  ctx.restore();
  for(let i=0;i<5;i++){line([[48,210+i*34],[270+i*38,210+i*34],[560+i*34,925],[1026,925]],i%2?.18:.27,2);}
  for(let i=0;i<8;i++){const x=80+i*131;ctx.strokeStyle=hexRGBA(l,.38);ctx.lineWidth=2;ctx.strokeRect(x,943,9,9);}
 }else if(t.motif==="prism"){
  // Prismatic faceted geometry, red/amber asymmetric triangles.
  for(let k=0;k<7;k++){const r=130+k*57;let pts=[[-.75*r,1.28*r],[0,-r*1.6],[r*1.15,r*1.1]].map(([x,y])=>[cx+x,cy+y]);pathPoly(ctx,pts);ctx.strokeStyle=hexRGBA(k%2?l:h,.13+k*.022);ctx.lineWidth=k%3===0?5:2;ctx.stroke();}
  for(let i=0;i<8;i++){let x=68+i*132,y=(i%2===0?835:390)+rand()*112;let pts=[[x,y],[x+72,y-106],[x+126,y+23]];pathPoly(ctx,pts);ctx.fillStyle=hexRGBA(h,.06+rand()*.06);ctx.fill();ctx.strokeStyle=hexRGBA(l,.22);ctx.lineWidth=2;ctx.stroke();}
 }else{
  // Orbital telescope field, star chart and plotted trajectories.
  for(let k=0;k<6;k++)ellipse(cx,cy,145+k*56,95+k*50,k%2?-.52:.43,.12+k*.043,2);
  for(let i=0;i<3;i++){const a=i*2.09+.3;line([[cx,cy],[cx+490*Math.cos(a),cy+490*Math.sin(a)]],.15,1);}
  for(let i=0;i<10;i++){let a=rand()*Math.PI*2,r=120+rand()*310,x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r;ctx.beginPath();ctx.arc(x,y,3+i%3,0,Math.PI*2);ctx.fillStyle=hexRGBA(h,.8);ctx.fill();}
 }
 // Tiny foil highlights reserved for the perimeter, never obscuring the text.
 for(let i=0;i<56;i++){let x=55+rand()*970,y=140+rand()*840;if(Math.abs(x-cx)<155&&Math.abs(y-cy)<190)continue;let a=.08+rand()*.25;ctx.fillStyle=hexRGBA(i%2?h:l,a);let r=.6+rand()*2;ctx.fillRect(x,y,r,r);}
 ctx.restore();
}
function blendPortrait(ctx,img,x,y,w,h){
 if(!img)return;
 const sc=Math.min(w/img.width,h/img.height),dw=img.width*sc,dh=img.height*sc,dx=x+(w-dw)/2,dy=y+(h-dh)/2;
 let off=null;
 try{if(typeof OffscreenCanvas!=="undefined")off=new OffscreenCanvas(Math.round(dw),Math.round(dh));else if(typeof createCanvas==="function")off=createCanvas(Math.round(dw),Math.round(dh));else{off=document.createElement("canvas");off.width=Math.round(dw);off.height=Math.round(dh);}}catch{}
 if(!off||typeof off.getContext!=="function"){ctx.drawImage(img,dx,dy,dw,dh);return;}
 const g=off.getContext("2d"),ow=off.width,oh=off.height;g.drawImage(img,0,0,ow,oh);g.globalCompositeOperation="destination-in";
 let grad=g.createLinearGradient(0,0,ow,0);grad.addColorStop(0,"rgba(255,255,255,0)");grad.addColorStop(.10,"white");grad.addColorStop(.90,"white");grad.addColorStop(1,"rgba(255,255,255,0)");g.fillStyle=grad;g.fillRect(0,0,ow,oh);
 grad=g.createLinearGradient(0,0,0,oh);grad.addColorStop(0,"rgba(255,255,255,0)");grad.addColorStop(.04,"white");grad.addColorStop(.92,"white");grad.addColorStop(1,"rgba(255,255,255,0)");g.fillStyle=grad;g.fillRect(0,0,ow,oh);g.globalCompositeOperation="source-over";
 ctx.drawImage(off,dx,dy,dw,dh);
}
function fitCanvasText(ctx,t,x,y,fs,weight,color,maxWidth,align="left"){
 let n=fs;ctx.font=weight+" "+n+"px "+FONT;while(ctx.measureText(t).width>maxWidth&&n>17){n-=1;ctx.font=weight+" "+n+"px "+FONT;}canvasText(ctx,t,x,y,n,weight,color,align);
}
function drawShareCard(cv,d){
 const ctx=cv.getContext("2d"),p=d.profile,t=cardSkin(d.code),W=cv.width,H=cv.height,mirror=t.side==="left";
 const vals=ASSETS.map(a=>d.scores[a.id]),cx=mirror?497:583,cy=570;
 ctx.clearRect(0,0,W,H);ctx.save();
 const bg=ctx.createLinearGradient(0,80,W,H);bg.addColorStop(0,t.deep);bg.addColorStop(.44,t.base);bg.addColorStop(1,t.deep);ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 const glow=ctx.createRadialGradient(cx,cy,22,cx,cy,680);glow.addColorStop(0,hexRGBA(t.glow,.95));glow.addColorStop(.52,hexRGBA(t.glow,.39));glow.addColorStop(1,hexRGBA(t.glow,0));ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
 const shine=ctx.createRadialGradient(mirror?975:100,290,10,mirror?975:100,290,580);shine.addColorStop(0,hexRGBA(t.foil,.19));shine.addColorStop(1,hexRGBA(t.foil,0));ctx.fillStyle=shine;ctx.fillRect(0,0,W,1050);
 cardMotif(ctx,t,cx,cy);
 // A soft elliptical studio backdrop integrates the unchanged portrait with the foil artwork.
 ctx.save();ctx.translate(cx,575);ctx.scale(1,.98);const stage=ctx.createRadialGradient(0,0,40,0,0,540);stage.addColorStop(0,hexRGBA("#080f20",.98));stage.addColorStop(.56,hexRGBA("#080f20",.91));stage.addColorStop(.8,hexRGBA("#080f20",.43));stage.addColorStop(1,hexRGBA("#080f20",0));ctx.fillStyle=stage;ctx.fillRect(-540,-540,1080,1080);ctx.restore();
 // The original character illustration is the hero of the card, no stats overlay.
 const image=portraitCache[d.code];
 if(image)blendPortrait(ctx,image,cx-430,118,860,930);else art(ctx,cx-360,216,720,725,vals,{color:t.glow,light:t.light,accent:t.foil},{dark:true,background:false,seed:19,phase:0});
 // Integrate the character base into the coloured footer and protect the header.
 const top=ctx.createLinearGradient(0,0,0,220);top.addColorStop(0,hexRGBA(t.deep,.94));top.addColorStop(.55,hexRGBA(t.deep,.67));top.addColorStop(1,hexRGBA(t.deep,0));ctx.fillStyle=top;ctx.fillRect(0,0,W,220);
 const bottom=ctx.createLinearGradient(0,895,0,1160);bottom.addColorStop(0,hexRGBA(t.deep,0));bottom.addColorStop(.48,hexRGBA(t.deep,.82));bottom.addColorStop(1,t.deep);ctx.fillStyle=bottom;ctx.fillRect(0,895,W,455);
 // A restrained metallic border, matching the eight distinct motif finishes.
 ctx.beginPath();ctx.roundRect(25,25,1030,1300,28);ctx.lineWidth=3;ctx.strokeStyle=foilStroke(ctx,t,24,25,1050,1325,.95);ctx.stroke();
 ctx.beginPath();ctx.roundRect(39,39,1002,1272,20);ctx.lineWidth=1;ctx.strokeStyle=hexRGBA(t.foil,.28);ctx.stroke();
 roundRect(ctx,61,57,40,40,10,t.foil);canvasText(ctx,"D",81,87,29,900,t.deep,"center");canvasText(ctx,"设计人格实验室",114,87,29,500,"#F8FAFF");
 ctx.shadowColor=hexRGBA(t.foil,.45);ctx.shadowBlur=12;canvasText(ctx,d.code,1017,94,44,900,t.light,"right");ctx.shadowBlur=0;
 ctx.strokeStyle=foilStroke(ctx,t,61,124,1018,124,.6);ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(61,124);ctx.lineTo(1018,124);ctx.stroke();
 // Elegant lower identity plate: a single name and one personal line.
 const rule=ctx.createLinearGradient(225,0,855,0);rule.addColorStop(0,hexRGBA(t.foil,0));rule.addColorStop(.5,hexRGBA(t.foil,.8));rule.addColorStop(1,hexRGBA(t.foil,0));ctx.strokeStyle=rule;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(225,1056);ctx.lineTo(855,1056);ctx.stroke();
 ctx.shadowColor=hexRGBA(t.foil,.35);ctx.shadowBlur=10;fitCanvasText(ctx,p.name,540,1161,100,900,t.light,920,"center");ctx.shadowBlur=0;
 fitCanvasText(ctx,"“"+p.quote+"”",540,1231,34,600,t.ink,900,"center");
 for(const [x,y,sx,sy] of [[49,49,1,1],[1031,49,-1,1],[49,1301,1,-1],[1031,1301,-1,-1]]){ctx.beginPath();ctx.moveTo(x+sx*28,y);ctx.lineTo(x,y);ctx.lineTo(x,y+sy*28);ctx.strokeStyle=hexRGBA(t.light,.78);ctx.lineWidth=2.5;ctx.stroke();}
 ctx.restore();
}

// The PNG is a self-contained poster: one character, actual choices and a direct route to the game.
const POSTER_WIDTH=1080,POSTER_HEIGHT=1820;
const SHARE_QR=["111111100110000001111111001111111","100000100111000100101000101000001","101110101100101000000100101011101","101110101110100101111011001011101","101110101000111111111111001011101","100000101010011001000110001000001","111111101010101010101010101111111","000000001111100010001110000000000","101111100110111001100010101111100","010000000110010011111111001101101","110110100101111110000000011010110","011101011101010110001111101011111","110001111100001101001010110111011","011010000111100101111001001001111","001101111010100111001100111010110","100011011001011010100110111001100","001100110100011011010010010110001","000000010001100010111001001101101","101111100001100101001010010110100","101101011100010100001111010111111","010001110010001001000011010111011","111000000001000000111001011001101","100111100111111111000100010001110","101111010001001110001110011111111","101011100101000101011011111111001","000000001111100010111010100010101","111111100011001100100011101010110","100000101001100110001101100011110","101110101101011101000010111111001","101110101111000011111101110010111","101110101110010110101000101101000","100000100100001110000110000011100","111111101001011011001010101100010"];
function posterLines(ctx,text,width,size,weight){
 ctx.font=weight+" "+size+"px "+FONT;
 const lines=[];let line="";
 for(const c of Array.from(String(text||""))){
  if(c==="\n"){lines.push(line);line="";continue;}
  if(line&&ctx.measureText(line+c).width>width){lines.push(line);line=c;}else line+=c;
 }
 if(line)lines.push(line);
 return lines;
}
function posterParagraph(ctx,text,x,y,width,fs,weight,color,leading){
 const lines=posterLines(ctx,text,width,fs,weight);
 lines.forEach((line,i)=>canvasText(ctx,line,x,y+i*leading,fs,weight,color));
 return y+Math.max(0,lines.length-1)*leading;
}
function posterLine(ctx,x1,y,x2,color){
 ctx.beginPath();ctx.moveTo(x1,y);ctx.lineTo(x2,y);ctx.strokeStyle=color;ctx.lineWidth=1.2;ctx.stroke();
}
function posterPanel(ctx,t,x,y,w,h){
 const fill=ctx.createLinearGradient(x,y,x+w,y+h);fill.addColorStop(0,hexRGBA(t.base,.83));fill.addColorStop(1,hexRGBA(t.deep,.95));
 roundRect(ctx,x,y,w,h,23,fill);
 ctx.beginPath();ctx.roundRect(x+.5,y+.5,w-1,h-1,23);ctx.strokeStyle=hexRGBA(t.foil,.26);ctx.lineWidth=1.5;ctx.stroke();
}
function paintShareQR(ctx,x,y){
 const cell=4,quiet=4,n=SHARE_QR.length,size=(n+2*quiet)*cell;
 ctx.fillStyle="#ffffff";ctx.fillRect(x,y,size,size);
 ctx.fillStyle="#0a1020";for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(SHARE_QR[r][c]==="1")ctx.fillRect(x+(c+quiet)*cell,y+(r+quiet)*cell,cell,cell);
}
const RADAR_ORDER=["U","S","Q","B","E","D"];
const RADAR_SCALE=.7, RADAR_RINGS=7;
function radarData(d){
 const total=RADAR_ORDER.reduce((sum,id)=>sum+(d.preferences[id]||0),0)||1;
 const values=RADAR_ORDER.map(id=>(d.preferences[id]||0)/total);
 const closePair=PAIRS.some(([a,b])=>d.preferences[a]!==d.preferences[b]&&(values[RADAR_ORDER.indexOf(a)]*100).toFixed(1)===(values[RADAR_ORDER.indexOf(b)]*100).toFixed(1));
 const display=values.map(v=>(v*100).toFixed(closePair?2:1)+"%");
 return {order:RADAR_ORDER,values,display,scale:RADAR_SCALE,rings:RADAR_RINGS};
}
function drawSharePoster(cv,d){
 const ctx=cv.getContext("2d"),p=d.profile,t=cardSkin(d.code),W=POSTER_WIDTH,H=POSTER_HEIGHT;
 cv.width=W;cv.height=H;
 const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,t.deep);bg.addColorStop(.34,t.base);bg.addColorStop(.72,"#0b1423");bg.addColorStop(1,t.deep);ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 const glow=ctx.createRadialGradient(783,380,20,783,380,650);glow.addColorStop(0,hexRGBA(t.glow,.8));glow.addColorStop(.62,hexRGBA(t.glow,.24));glow.addColorStop(1,hexRGBA(t.glow,0));ctx.fillStyle=glow;ctx.fillRect(0,0,W,780);
 ctx.save();ctx.beginPath();ctx.rect(40,120,1000,630);ctx.clip();cardMotif(ctx,t,790,410);ctx.restore();
 const image=portraitCache[d.code];
 if(image)blendPortrait(ctx,image,457,112,565,655);
 else art(ctx,490,165,510,500,ASSETS.map(a=>d.scores[a.id]),{color:t.glow,light:t.light,accent:t.foil},{dark:true,background:false,seed:19,phase:0});
 // Keep the copy on a dedicated, darker area so all eight skins remain equally legible.
 const shade=ctx.createLinearGradient(48,0,555,0);shade.addColorStop(0,hexRGBA(t.deep,.92));shade.addColorStop(.81,hexRGBA(t.deep,.60));shade.addColorStop(1,hexRGBA(t.deep,0));ctx.fillStyle=shade;ctx.fillRect(36,125,500,630);
 const fade=ctx.createLinearGradient(0,678,0,767);fade.addColorStop(0,hexRGBA(t.deep,0));fade.addColorStop(1,hexRGBA(t.deep,.96));ctx.fillStyle=fade;ctx.fillRect(35,678,1010,89);
 // Fine foil outline and the identity of the game.
 ctx.beginPath();ctx.roundRect(25,25,W-50,H-50,31);ctx.lineWidth=2.3;ctx.strokeStyle=foilStroke(ctx,t,25,25,W-25,H-25,.88);ctx.stroke();
 roundRect(ctx,62,54,41,41,10,t.foil);
 canvasText(ctx,"D",82.5,84,29,900,t.deep,"center");
 fitCanvasText(ctx,"设计人格实验室",116,85,23,500,"#F5F7FC",209);
 // Pair the collectible code with its three actual preference labels.
 roundRect(ctx,337,49,90,54,27,hexRGBA(t.foil,.16));
 ctx.beginPath();ctx.roundRect(337.5,49.5,89,53,27);ctx.lineWidth=1.4;ctx.strokeStyle=hexRGBA(t.foil,.65);ctx.stroke();
 fitCanvasText(ctx,d.code,382,87,32,800,t.light,76,"center");
 Array.from(d.code).forEach((letter,j)=>{
  const x=452+j*189,asset=byId[letter];
  canvasText(ctx,letter,x,85,30,800,t.foil);
  canvasText(ctx,asset.name,x+33,85,27,600,"#e3eaf6");
 });
 posterLine(ctx,62,124,1019,hexRGBA(t.foil,.42));
 // Editorial hero: personality name, a personal motto and the actual personality explanation.
 fitCanvasText(ctx,"我的设计人格"+(d.axes.some(a=>a.tie)?" · 含同分取舍":""),65,189,29,600,t.foil,420);
 ctx.shadowColor=hexRGBA(t.foil,.30);ctx.shadowBlur=12;
 fitCanvasText(ctx,p.name,62,280,73,900,t.light,460);ctx.shadowBlur=0;
 const quoteEnd=posterParagraph(ctx,"“"+p.quote+"”",65,354,415,38,700,t.ink,54);
 const descStart=quoteEnd+64;
 const descEnd=posterParagraph(ctx,p.desc,66,descStart,414,30,400,"#e2eaf6",48);
 // Partner is share-worthy, especially when friends compare their results.
 const partnerY=Math.max(680,descEnd+54);
 const partnerText="互补搭档 · "+p.partner;
 ctx.font="600 26px "+FONT;const partnerW=Math.min(430,ctx.measureText(partnerText).width+42);
 roundRect(ctx,64,partnerY-34,partnerW,46,23,hexRGBA(t.foil,.12));
 canvasText(ctx,partnerText,84,partnerY-3,26,600,t.foil);
 // Six-axis radar. Axes on opposite sides compare the same personality dimension.
 // Common fixed scale; use the exact chapter-weighted preference basis of the code.
 posterPanel(ctx,t,55,775,970,434);
 canvasText(ctx,"我的设计资产偏好",84,827,37,800,t.light);
 canvasText(ctx,"六章等权",996,827,25,600,t.foil,"right");
 const {order,values,display,scale,rings}=radarData(d);
 const cx=540,cy=1020,radius=170;
 const angles=order.map((_,j)=>(j*60-60)*Math.PI/180);
 const pos=(j,r)=>[cx+Math.cos(angles[j])*r,cy+Math.sin(angles[j])*r];
 // Map the plotted values to the explicitly marked range.
 canvasText(ctx,"0~"+Math.round(scale*100)+"%",cx,856,24,500,"#b5c2d8","center");
 for(let ring=1;ring<=rings;ring++){
  const q=ring/rings;
  pathPoly(ctx,order.map((_,j)=>pos(j,radius*q)),true);
  ctx.strokeStyle=hexRGBA(t.foil,ring===rings?.35:.16);
  ctx.lineWidth=ring===rings?1.7:1;ctx.stroke();
 }
 for(let j=0;j<order.length;j++){
  const [x,y]=pos(j,radius);
  ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(x,y);ctx.strokeStyle=hexRGBA(t.foil,.24);ctx.lineWidth=1.25;ctx.stroke();
 }
 // Each vertex is a normalized preference score. Opposite axes compare the code pair.
 const points=values.map((v,j)=>pos(j,radius*v/scale));
 pathPoly(ctx,points,true);
 const fill=ctx.createRadialGradient(cx,cy,0,cx,cy,radius);
 fill.addColorStop(0,hexRGBA(t.foil,.16));fill.addColorStop(1,hexRGBA(t.foil,.48));
 ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=t.foil;ctx.lineWidth=3;ctx.lineJoin="round";ctx.stroke();
 // Guides originate on the true colored data vertices, not on the full-scale hexagon.
 // The fixed rows keep even tiny/zero values readable. Only genuine data points get markers.
 order.forEach((id,j)=>{
  const a=byId[id],right=j<3,[px,py]=points[j],ey=pos(j,radius)[1],lx=right?996:84,align=right?"right":"left";
  const labelSide=right?856:224;
  ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(labelSide,ey);
  ctx.save();ctx.setLineDash([6,5]);ctx.strokeStyle=hexRGBA(a.color,.72);ctx.lineWidth=1.8;ctx.stroke();ctx.restore();
  canvasText(ctx,a.name,lx,ey-6,29,600,"#e3eaf6",align);
  canvasText(ctx,display[j],lx,ey+29,33,800,t.light,align);
 });
 // Render highlighted vertices over the guides to make their origin unmistakable.
 points.forEach(([x,y],j)=>{
  ctx.beginPath();ctx.arc(x,y,values[j]>0?5.5:3,0,Math.PI*2);
  ctx.fillStyle=values[j]>0?byId[order[j]].color:t.foil;
  ctx.fill();ctx.strokeStyle=t.light;ctx.lineWidth=1.5;ctx.stroke();
 });
 // All relevant text from the former copy-results action appears inside the same image.
 posterPanel(ctx,t,55,1231,970,334);
 canvasText(ctx,"我的项目故事",84,1280,28,600,t.foil);
 const story=storyData(d);fitCanvasText(ctx,story.title,84,1334,45,800,t.light,912);
 posterLine(ctx,84,1357,996,hexRGBA(t.foil,.18));
 canvasText(ctx,"逐章配置",84,1399,25,500,"#b5c2d8");
 canvasText(ctx,"项目方向",560,1399,25,500,"#b5c2d8");
 fitCanvasText(ctx,d.style.name,84,1445,35,800,"#eff3fc",437);
 fitCanvasText(ctx,d.ending,560,1445,35,800,"#eff3fc",436);
 canvasText(ctx,"项目状态",84,1495,25,500,"#b5c2d8");
 fitCanvasText(ctx,d.outcome.title,84,1541,33,700,"#eff3fc",906);
 // QR points to the existing public game, so a shared image also invites a new player.
 posterLine(ctx,62,1593,1018,hexRGBA(t.foil,.23));
 canvasText(ctx,"你是哪一种设计人格？",64,1675,32,700,"#f4f7ff");
 canvasText(ctx,"扫码开启你的设计旅程",64,1720,26,500,"#b9c8dd");
 paintShareQR(ctx,845,1614);
}

let preparedResultImage=null;
function releaseResultImage(){
 const prev=preparedResultImage;preparedResultImage=null;
 if(prev?.objectURL)setTimeout(()=>URL.revokeObjectURL(prev.url),5000);
}
function toPNGBlob(cv){
 return new Promise(resolve=>{try{if(typeof cv.toBlob==="function")cv.toBlob(blob=>resolve(blob),"image/png");else resolve(null);}catch{resolve(null);}});
}
async function encodeResultImage(cv,d){
 const name="设计人格实验室_"+d.profile.name+"_"+d.code+"_分享海报.png";
 const blob=await toPNGBlob(cv);
 if(blob&&blob.size&&typeof URL.createObjectURL==="function"){
  const url=URL.createObjectURL(blob);let file=null;
  try{file=new File([blob],name,{type:"image/png"});}catch{}
  let previewUrl=url;
  if(mobileUI()&&typeof FileReader==="function")try{
   previewUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(blob);});
  }catch{}
  return {data:d,url,previewUrl,name,file,objectURL:true};
 }
 const url=cv.toDataURL("image/png");if(!url.startsWith("data:image/png"))throw Error("PNG");
 return {data:d,url,name,file:null,objectURL:false};
}
function prepareResultImage(d){
 const cv=$("#resultCanvas"),btn=$("#shareResult");
 if(!cv||!btn)return;
 releaseResultImage();btn.disabled=true;btn.setAttribute("aria-busy","true");
 drawShareCard(cv,d);
 loadPortrait(d.code).then(async()=>{
  if(activeScene!=="result"||finalData!==d||!cv.isConnected)return;
  try{
   drawShareCard(cv,d);
   const poster=document.createElement("canvas");
   drawSharePoster(poster,d);
   const result=await encodeResultImage(poster,d);
   if(activeScene!=="result"||finalData!==d||!cv.isConnected){if(result.objectURL)URL.revokeObjectURL(result.url);return;}
   preparedResultImage=result;
  }catch{}
  if(activeScene==="result"&&finalData===d&&btn.isConnected){btn.disabled=false;btn.removeAttribute("aria-busy");}
 });
}
function canShareCard(prepared){
 try{return !!(prepared.file&&navigator.share&&navigator.canShare&&navigator.canShare({files:[prepared.file]}));}catch{return false;}
}
function openSharePreview(prepared){
 const mobile=mobileUI(),share=canShareCard(prepared);
 openDialog('<div class="modal-content share-poster-dialog"><div class="save-preview-head"><h2>分享结果</h2><button class="save-preview-close" id="closeSharePreview" aria-label="关闭">×</button></div><div class="share-poster-scroll"><img id="sharePosterImage" alt="完整的设计人格分享海报，含角色、人格说明、设计资产和项目成果"></div><div class="share-poster-footer">'+(mobile?'<p id="savePreviewHint" class="intro">长按海报也可保存</p>':'<p id="savePreviewHint" class="intro" hidden></p>')+'<div class="save-preview-actions"><a class="'+(share?'secondary':'primary')+'" id="downloadPoster">保存海报 <span class="arrow" aria-hidden="true">↓</span></a>'+(share?'<button class="primary" id="shareNative">分享海报 <span class="arrow" aria-hidden="true">↗</span></button>':'')+'</div></div></div>',"share-poster");
 $("#sharePosterImage").src=prepared.previewUrl||prepared.url;
 const a=$("#downloadPoster");a.href=prepared.url;a.download=prepared.name;
 $("#closeSharePreview").onclick=closeDialog;
 if(share)$("#shareNative").onclick=async()=>{try{await navigator.share({files:[prepared.file],title:prepared.data.profile.name+" · 我的设计人格"});}catch(e){if(e?.name!=="AbortError"){const hint=$("#savePreviewHint");if(hint){hint.hidden=false;hint.textContent="分享暂不可用，请保存海报后分享。";}}}};
}
function shareResult(d){
 if(activeScene!=="result"||finalData!==d)return;
 let prepared=preparedResultImage;
 if(!prepared||prepared.data!==d){
  try{
   const poster=document.createElement("canvas");drawSharePoster(poster,d);
   const url=poster.toDataURL("image/png");if(!url.startsWith("data:image/png"))throw Error("PNG");
   prepared={data:d,url,name:"设计人格实验室_"+d.profile.name+"_"+d.code+"_分享海报.png",file:null,objectURL:false};
  }catch{toast("海报生成失败，请重试。");return;}
 }
 openSharePreview(prepared);
}

window.addEventListener("resize",()=>{if(activeScene==="cover"&&!coverAnim){let c=$("#coverCanvas");if(c)makeResponsiveCanvas(c,(ctx,w,h)=>art(ctx,0,0,w,h,[7,3,6,2,4,2],{color:"#4b58ef",light:"#b7c2ff",accent:"#dbfa84"},{seed:13,dark:true}),false);} else if(activeScene==="game"&&!coverAnim){let c=$("#sceneCanvas");if(c)makeResponsiveCanvas(c,(ctx,w,h)=>art(ctx,0,0,w,h,[2+state.round,5,3,3,6-state.round,4],{color:"#4054ed",light:"#7e98f1",accent:"#dfff86"},{dark:true,seed:28+state.round*12}),false);}});
renderCover();
document.body.dataset.interactiveMs=String(Math.round(performance.now()));
function recordInitialCover(){
 const imgs=Array.from(document.querySelectorAll("#coverPersonas img"));
 Promise.all(imgs.map(im=>im.decode?im.decode().catch(()=>{}):Promise.resolve())).then(()=>{
  if(imgs.length===3&&imgs.every(im=>im.naturalWidth>0)){
   requestAnimationFrame(()=>{
    document.body.dataset.coverReadyMs=String(Math.round(performance.now()));
    const nav=performance.getEntriesByType("navigation")[0];
    if(nav)document.body.dataset.responseStartMs=String(Math.round(nav.responseStart));
    const initial=performance.getEntriesByType("resource").filter(r=>r.name.includes("persona-")||r.name.endsWith("designer-v31.js"));
    document.body.dataset.initialEncodedBytes=String((nav?.encodedBodySize||0)+initial.reduce((sum,r)=>sum+r.encodedBodySize,0));
   });
  }
 });
}
recordInitialCover();
// Defer network use until initial hero is ready and give the browser a chance to paint.
window.addEventListener("load",()=>{
 const warm=()=>{
  if(musicWanted)loadFxBytes().catch(()=>{});
 };
 if("requestIdleCallback" in window)window.requestIdleCallback(warm,{timeout:1200});
 else setTimeout(warm,600);
},{once:true});
