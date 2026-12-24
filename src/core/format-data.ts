// Approved collection assets and suggested achievement definitions.
export type Mode = {id:string;title:string;primary_format:string;main:boolean;freeroll:boolean;badges:string[];status:string};
export type Achievement = {id:string;title:string;category:string;condition:string;xp:number;metric:string;target:number;one_time:boolean;secret?:boolean};
export const modes:Mode[]=[
 {
  "id": "holdem",
  "title": "Classic Tournament",
  "primary_format": "holdem",
  "main": true,
  "freeroll": false,
  "badges": [
   "holdem"
  ],
  "status": "tournament"
 },
 {
  "id": "bounty",
  "title": "Mystery Bounty",
  "primary_format": "bounty",
  "main": true,
  "freeroll": false,
  "badges": [
   "bounty"
  ],
  "status": "tournament"
 },
 {
  "id": "ghost",
  "title": "Ghost Seat",
  "primary_format": "ghost",
  "main": true,
  "freeroll": false,
  "badges": [
   "ghost"
  ],
  "status": "tournament"
 },
 {
  "id": "deep",
  "title": "Deep Stack",
  "primary_format": "deep",
  "main": true,
  "freeroll": false,
  "badges": [
   "deep"
  ],
  "status": "tournament"
 },
 {
  "id": "knockout",
  "title": "Bounty K.O.",
  "primary_format": "knockout",
  "main": true,
  "freeroll": false,
  "badges": [
   "knockout"
  ],
  "status": "tournament"
 },
 {
  "id": "reentry",
  "title": "Progressive Re-Entry",
  "primary_format": "reentry",
  "main": true,
  "freeroll": false,
  "badges": [
   "reentry"
  ],
  "status": "tournament"
 },
 {
  "id": "roulette",
  "title": "Roulette Re-Buy",
  "primary_format": "roulette",
  "main": true,
  "freeroll": false,
  "badges": [
   "roulette"
  ],
  "status": "tournament"
 },
 {
  "id": "pro",
  "title": "PRO Tournament",
  "primary_format": "pro",
  "main": true,
  "freeroll": false,
  "badges": [
   "pro"
  ],
  "status": "tournament"
 },
 {
  "id": "freeroll_classic",
  "title": "FreeRoll Classic",
  "primary_format": "holdem",
  "main": false,
  "freeroll": true,
  "badges": [
   "freeroll",
   "holdem"
  ],
  "status": "tournament"
 },
 {
  "id": "freeroll_ko",
  "title": "FreeRoll Bounty K.O.",
  "primary_format": "knockout",
  "main": false,
  "freeroll": true,
  "badges": [
   "freeroll",
   "knockout"
  ],
  "status": "tournament"
 },
 {
  "id": "phoenix",
  "title": "Red Phoenix",
  "primary_format": "phoenix",
  "main": false,
  "freeroll": false,
  "badges": [
   "phoenix"
  ],
  "status": "archive"
 },
 {
  "id": "academy",
  "title": "Академия покера",
  "primary_format": "academy",
  "main": false,
  "freeroll": false,
  "badges": [
   "academy"
  ],
  "status": "training"
 }
];
export const achievements:Achievement[]=[
 {
  "id": "debut",
  "title": "Первая сдача",
  "category": "Участие",
  "condition": "Сыграть первый турнир",
  "xp": 20,
  "metric": "tournaments",
  "target": 1,
  "one_time": true
 },
 {
  "id": "return",
  "title": "Снова за столом",
  "category": "Участие",
  "condition": "Сыграть в 3 разные даты",
  "xp": 35,
  "metric": "days",
  "target": 3,
  "one_time": true
 },
 {
  "id": "regular",
  "title": "Свой в клубе",
  "category": "Участие",
  "condition": "Играть 4 недели подряд",
  "xp": 80,
  "metric": "weeks_streak",
  "target": 4,
  "one_time": true
 },
 {
  "id": "veteran",
  "title": "Завсегдатай",
  "category": "Участие",
  "condition": "Сыграть 25 турниров",
  "xp": 150,
  "metric": "tournaments",
  "target": 25,
  "one_time": true
 },
 {
  "id": "podium",
  "title": "На пьедестале",
  "category": "Результаты",
  "condition": "Впервые попасть в топ-3",
  "xp": 50,
  "metric": "podiums",
  "target": 1,
  "one_time": true
 },
 {
  "id": "silver",
  "title": "В шаге от победы",
  "category": "Результаты",
  "condition": "Занять второе место",
  "xp": 60,
  "metric": "second_places",
  "target": 1,
  "one_time": true
 },
 {
  "id": "stars",
  "title": "Три звезды",
  "category": "Результаты",
  "condition": "Трижды попасть в топ-3",
  "xp": 100,
  "metric": "podiums",
  "target": 3,
  "one_time": true
 },
 {
  "id": "summit",
  "title": "На высоте",
  "category": "Результаты",
  "condition": "Войти в топ-3 при 30+ игроках",
  "xp": 120,
  "metric": "large_podiums",
  "target": 1,
  "one_time": true
 },
 {
  "id": "target",
  "title": "Точно в цель",
  "category": "Нокауты в Баунти",
  "condition": "Сделать первый нокаут",
  "xp": 25,
  "metric": "knockouts",
  "target": 1,
  "one_time": true
 },
 {
  "id": "double",
  "title": "Двойной удар",
  "category": "Нокауты в Баунти",
  "condition": "2 нокаута за турнир",
  "xp": 45,
  "metric": "best_ko",
  "target": 2,
  "one_time": true
 },
 {
  "id": "fire",
  "title": "В огне",
  "category": "Нокауты в Баунти",
  "condition": "5 нокаутов за турнир",
  "xp": 110,
  "metric": "best_ko",
  "target": 5,
  "one_time": true
 },
 {
  "id": "eagle",
  "title": "Орлиный глаз",
  "category": "Нокауты в Баунти",
  "condition": "50 нокаутов в Баунти",
  "xp": 250,
  "metric": "knockouts",
  "target": 50,
  "one_time": true
 },
 {
  "id": "holdem",
  "title": "Классика",
  "category": "Форматы",
  "condition": "Сыграть в Classic Tournament",
  "xp": 20,
  "one_time": true,
  "secret": false,
  "metric": "attended_holdem",
  "target": 1
 },
 {
  "id": "bounty",
  "title": "Охотник за тайнами",
  "category": "Форматы",
  "condition": "Сыграть в Mystery Bounty",
  "xp": 25,
  "one_time": true,
  "secret": false,
  "metric": "attended_bounty",
  "target": 1
 },
 {
  "id": "ghost",
  "title": "Паранормальное",
  "category": "Форматы",
  "condition": "Сыграть в Ghost Seat",
  "xp": 25,
  "one_time": true,
  "secret": false,
  "metric": "attended_ghost",
  "target": 1
 },
 {
  "id": "deep",
  "title": "Глубокие воды",
  "category": "Форматы",
  "condition": "Сыграть в Deep Stack",
  "xp": 25,
  "one_time": true,
  "secret": false,
  "metric": "attended_deep",
  "target": 1
 },
 {
  "id": "knockout",
  "title": "Контракт",
  "category": "Форматы",
  "condition": "Сыграть в Bounty K.O.",
  "xp": 25,
  "one_time": true,
  "secret": false,
  "metric": "attended_knockout",
  "target": 1
 },
 {
  "id": "reentry",
  "title": "Второе дыхание",
  "category": "Форматы",
  "condition": "Сыграть в Progressive Re-Entry",
  "xp": 30,
  "one_time": true,
  "secret": false,
  "metric": "attended_reentry",
  "target": 1
 },
 {
  "id": "roulette",
  "title": "Поворот судьбы",
  "category": "Форматы",
  "condition": "Сыграть в Roulette Re-Buy",
  "xp": 30,
  "one_time": true,
  "secret": false,
  "metric": "attended_roulette",
  "target": 1
 },
 {
  "id": "pro",
  "title": "Высшая лига",
  "category": "Форматы",
  "condition": "Сыграть в PRO Tournament",
  "xp": 50,
  "one_time": true,
  "secret": false,
  "metric": "attended_pro",
  "target": 1
 },
 {
  "id": "freeroll",
  "title": "Свободный вход",
  "category": "Форматы",
  "condition": "Сыграть любой из двух фрироллов",
  "xp": 20,
  "one_time": true,
  "secret": false,
  "metric": "attended_freeroll",
  "target": 1
 },
 {
  "id": "phoenix",
  "title": "Восставший",
  "category": "Форматы",
  "condition": "Сыграть в Red Phoenix",
  "xp": 35,
  "one_time": true,
  "secret": false,
  "metric": "attended_phoenix",
  "target": 1
 },
 {
  "id": "academy",
  "title": "Ученик",
  "category": "Форматы",
  "condition": "Посетить занятие Академии",
  "xp": 25,
  "one_time": true,
  "secret": false,
  "metric": "attended_academy",
  "target": 1
 },
 {
  "id": "chameleon",
  "title": "Хамелеон",
  "category": "Форматы",
  "condition": "Победить в 5 разных основных форматах",
  "xp": 500,
  "one_time": true,
  "secret": true,
  "metric": "unique_main_wins",
  "target": 5
 },
 {
  "id": "trio",
  "title": "Все грани",
  "category": "Форматы",
  "condition": "Сыграть во всех 8 основных форматах",
  "xp": 200,
  "one_time": true,
  "secret": false,
  "metric": "unique_main_played",
  "target": 8
 }
];
