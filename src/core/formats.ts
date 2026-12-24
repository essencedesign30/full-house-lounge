import {modes,achievements} from './format-data.ts';
export {modes,achievements};

const aliases:Record<string,string>={classic:'holdem','mystery-bounty':'bounty','ghost-seat':'ghost',intro:'academy'};
export function modeFor(rules:{id:string}){
 return modes.find(m=>m.id===(aliases[rules.id]??rules.id));
}
export const modeCover=(id:string)=>'mode-'+id.replaceAll('_','-');
type Game={
 id:string;startsAt:string;finishedAt:string|null;attended?:number;rules:{id:string;kind:string};
 mine?:{attended:boolean;status?:string;stats?:{place?:number|null;knockouts?:number|null}|null}|null
};
const day=(iso:string)=>new Date(Date.parse(iso)+4*3600000).toISOString().slice(0,10);
const week=(iso:string)=>{
 const d=new Date(day(iso)+'T00:00:00Z');
 return Math.floor((+d/86400000+3)/7);
};
export function collectionOf(events:Game[]=[],academyCompleted=0,monthlyChampion=false){
 const own=[...new Map(events.filter(e=>e.mine?.attended&&e.mine.status==='confirmed').map(e=>[e.id,e])).values()];
 const games=own.filter(e=>e.finishedAt&&e.rules.kind==='Турнир').sort((a,b)=>a.startsAt.localeCompare(b.startsAt)||a.id.localeCompare(b.id));
 const played=new Set<string>(),won=new Set<string>(),badges=new Set<string>();
 for(const game of games){
  const m=modeFor(game.rules);
  if(!m)continue;
  for(const badge of m.badges)badges.add(badge);
  // Freerolls count toward their underlying format once.
  if(m.main||m.freeroll){played.add(m.primary_format);if(game.mine?.stats?.place===1)won.add(m.primary_format);}
 }
 if(own.some(e=>modeFor(e.rules)?.id==='academy'))badges.add('academy');
 const weeks=[...new Set(games.map(e=>week(e.startsAt)))].sort((a,b)=>a-b);
 let streak=0,run=0,last=NaN;
 for(const w of weeks){run=w===last+1?run+1:1;streak=Math.max(streak,run);last=w;}
 let bestWinStreak=0,winStreak=0;
 for(const g of games){winStreak=g.mine?.stats?.place===1?winStreak+1:0;bestWinStreak=Math.max(bestWinStreak,winStreak);}
 const podium=(g:Game)=>typeof g.mine?.stats?.place==='number'&&g.mine.stats.place>=1&&g.mine.stats.place<=3&&(g.attended??0)>=6;
 const ko=games.filter(g=>['bounty','knockout','freeroll_ko'].includes(modeFor(g.rules)?.id??'')&&typeof g.mine?.stats?.knockouts==='number').map(g=>g.mine!.stats!.knockouts!);
 const wins=games.filter(g=>g.mine?.stats?.place===1).length;
 const metrics:Record<string,number>={
  tournaments:games.length,days:new Set(games.map(e=>day(e.startsAt))).size,weeks_streak:streak,
  podiums:games.filter(podium).length,second_places:games.filter(g=>podium(g)&&g.mine?.stats?.place===2).length,
  large_podiums:games.filter(g=>podium(g)&&(g.attended??0)>=30).length,
  knockouts:ko.reduce((x,y)=>x+y,0),best_ko:Math.max(0,...ko),unique_main_played:played.size,unique_main_wins:won.size,
  wins,win_streak:bestWinStreak,monthly_no1:monthlyChampion?1:0
 };
 for(const badge of badges)metrics['attended_'+badge]=1;
 const items=achievements.map(a=>({...a,value:metrics[a.metric]??0,earned:(metrics[a.metric]??0)>=a.target}));
 return {items,metrics,xp:items.reduce((xp,a)=>xp+(a.earned?a.xp:0),0),knockoutsKnown:ko.length>0};
}
