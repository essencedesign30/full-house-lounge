// Frame overlays have a transparent centre. Only the decorative layers move.
export const achievementFrames=[
 {id:'win-streak',name:'Серия побед',metric:'win_streak',target:5,hint:'Победи в 5 турнирах подряд',color:'#8ee8b7'},
 {id:'consistency',name:'Стабильность',metric:'weeks_streak',target:4,hint:'Играй 4 недели подряд',color:'#8ee8b7'},
 {id:'fighter',name:'Боец',metric:'best_ko',target:5,hint:'Сделай 5 нокаутов в одном баунти-турнире',color:'#f59b55'},
 {id:'hunter',name:'Охотник',metric:'knockouts',target:20,hint:'Сделай 20 нокаутов в баунти-турнирах',color:'#f74548'},
 {id:'marathon',name:'Марафонец',metric:'tournaments',target:25,hint:'Сыграй в 25 завершённых турнирах',color:'#e4c28a'},
 {id:'monthly-no1',name:'№1 месяца',metric:'monthly_no1',target:1,hint:'Займи первое место по итогам закрытого месяца',color:'#b8eee1'},
 {id:'ten-wins',name:'Десять побед',metric:'wins',target:10,hint:'Победи в 10 турнирах',color:'#e8bd80'}
];
export const mercuryFrame={id:'mercury',name:'UNTITLED Mercury',color:'#ffffff'};
export const saturnaliaFrame={id:'mercury-saturnalia',name:'UNTITLED Mercury · Saturnalia',color:'#ffffff'};
export function mercuryArt(h){
 return h('span',{className:'frame-art mercury-art','aria-hidden':'true'});
}

export function achievementArt(h,id){
 return h('span',{className:'frame-art achievement-art','data-achievement-frame':id,'aria-hidden':'true'});
}
