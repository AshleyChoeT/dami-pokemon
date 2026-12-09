/* =========================================================
   데이터 — 포켓몬 41종 · 놀이터 배경 · 등급
   ========================================================= */

const ART_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/';
const artwork = (id) => ART_BASE + id + '.png';

/* 등급 */
const RARITY = {
  common: { label: '일반', cls: 'r-common', weight: 10 },
  rare:   { label: '희귀', cls: 'r-rare',   weight: 2.5 },
  epic:   { label: '진화', cls: 'r-epic',   weight: 0 },
  legend: { label: '전설', cls: 'r-legend', weight: 0.35 },
};

/* 타입 색 */
const TYPE_COLORS = {
  '풀': '#6DA65A', '독': '#A15BA6', '불꽃': '#E8793F', '비행': '#8FA9D8',
  '물': '#5B9BD3', '전기': '#D9AE35', '노말': '#A79B84', '페어리': '#DD8FB5',
  '고스트': '#7A6BA6', '얼음': '#6FBCC6', '드래곤': '#6D69C4', '에스퍼': '#D97FA8',
  '강철': '#8C97A6', '격투': '#C0704B',
};

/* 그룹(도감 필터) */
const GROUPS = {
  kanto:   { label: '관동지방', emoji: '🔴' },
  penguin: { label: '팽도리',   emoji: '🐧' },
  legend:  { label: '전설',     emoji: '🌈' },
  custom:  { label: '커스텀',   emoji: '✏️' },
};

/* 놀이터 배경 4종 */
const BACKGROUNDS = [
  { key: 'amusement',  label: '놀이동산',     emoji: '🎡', src: 'assets/bg-amusement.png' },
  { key: 'playground', label: '동네 놀이터',  emoji: '🛝', src: 'assets/bg-playground.png' },
  { key: 'forest',     label: '숲속 비밀기지', emoji: '🌲', src: 'assets/bg-forest.png' },
  { key: 'soccer',     label: '축구장',       emoji: '⚽', src: 'assets/bg-soccer.png' },
];

/* 놀이터에 세울 수 있는 자리 (16:9 무대 기준 %) */
const STAGE_SLOTS = [
  { x: 13, y: 94 }, { x: 36, y: 87 }, { x: 59, y: 94 }, { x: 82, y: 88 },
  { x: 22, y: 73 }, { x: 45, y: 70 }, { x: 68, y: 74 }, { x: 89, y: 72 },
];

/* =========================================================
   포켓몬 41종
   group: kanto | penguin | legend
   evo: [{ to, cost }]
   ========================================================= */
const POKEMON = [
  /* ---- 관동지방 핵심 (25) ---- */
  { n: 1, name: '이상해씨', types: ['풀', '독'], rarity: 'common', group: 'kanto',
    evo: [{ to: 2, cost: 1 }],
    desc: '등에 튼튼한 씨앗을 지고 다녀요. 햇빛을 받으면 쑥쑥 자라요!' },
  { n: 2, name: '이상해풀', types: ['풀', '독'], rarity: 'rare', group: 'kanto',
    evo: [{ to: 3, cost: 1 }],
    desc: '등의 봉오리가 부풀어 올라요. 달콤한 냄새가 나요!' },
  { n: 3, name: '이상해꽃', types: ['풀', '독'], rarity: 'epic', group: 'kanto', evo: [],
    desc: '등에 커다란 꽃이 활짝 펴요. 꽃에서 좋은 향기가 나요!' },

  { n: 4, name: '파이리', types: ['불꽃'], rarity: 'common', group: 'kanto',
    evo: [{ to: 5, cost: 1 }],
    desc: '꼬리 끝에 불꽃이 타요. 기분이 좋으면 살랑살랑 흔들려요!' },
  { n: 5, name: '리자드', types: ['불꽃'], rarity: 'rare', group: 'kanto',
    evo: [{ to: 6, cost: 1 }],
    desc: '날카로운 발톱으로 싸워요. 꼬리를 휘둘러 공격해요!' },
  { n: 6, name: '리자몽', types: ['불꽃', '비행'], rarity: 'epic', group: 'kanto', evo: [],
    desc: '하늘을 날아다니며 불꽃을 뿜어요. 아주 든든한 친구예요!' },

  { n: 7, name: '꼬부기', types: ['물'], rarity: 'common', group: 'kanto',
    evo: [{ to: 8, cost: 1 }],
    desc: '등껍질이 아주 단단해요. 물을 뿜어 공격해요!' },
  { n: 8, name: '어니부기', types: ['물'], rarity: 'rare', group: 'kanto',
    evo: [{ to: 9, cost: 1 }],
    desc: '등껍질이 더 커졌어요. 귀여운 꼬리를 흔들어요!' },
  { n: 9, name: '거북왕', types: ['물'], rarity: 'epic', group: 'kanto', evo: [],
    desc: '커다란 물대포를 쏘아요. 등껍질 안에 물을 저장해요!' },

  { n: 172, name: '피츄', types: ['전기'], rarity: 'common', group: 'kanto',
    evo: [{ to: 25, cost: 1 }],
    desc: '아주 작은 전기 쥐예요. 볼에서 짜릿짜릿 전기가 나와요!' },
  { n: 25, name: '피카츄', types: ['전기'], rarity: 'common', group: 'kanto',
    evo: [{ to: 26, cost: 1 }],
    desc: '볼에서 번쩍번쩍 전기를 내요. 아주 빠르게 달려요!' },
  { n: 26, name: '라이츄', types: ['전기'], rarity: 'epic', group: 'kanto', evo: [],
    desc: '꼬리가 번개 같아요. 전기를 모아서 꼬리에 저장해요!' },

  { n: 39, name: '푸린', types: ['노말', '페어리'], rarity: 'common', group: 'kanto', evo: [],
    desc: '동그란 몸으로 예쁜 노래를 불러요. 노래를 들으면 스르르 잠이 와요!' },

  { n: 52, name: '냐옹', types: ['노말'], rarity: 'common', group: 'kanto', evo: [],
    desc: '반짝이는 동전을 좋아해요. 밤에는 눈이 반짝반짝 빛나요!' },

  { n: 54, name: '고라파덕', types: ['물'], rarity: 'common', group: 'kanto', evo: [],
    desc: '항상 머리를 감싸요. 깊이 명상하면 엄청난 힘이 생겨요!' },

  { n: 94, name: '팬텀', types: ['고스트', '독'], rarity: 'rare', group: 'kanto', evo: [],
    desc: '그림자에 숨어 나타나요. 장난치는 걸 아주 좋아해요!' },

  { n: 129, name: '잉어킹', types: ['물'], rarity: 'common', group: 'kanto',
    evo: [{ to: 130, cost: 1 }],
    desc: '힘없이 팔딱팔딱 튀기만 해요. 하지만 엄청난 비밀이 숨어 있어요!' },
  { n: 130, name: '갸라도스', types: ['물', '비행'], rarity: 'rare', group: 'kanto', evo: [],
    desc: '잉어킹이 진화한 모습! 화가 나면 커다란 폭풍을 일으켜요.' },

  { n: 131, name: '라프라스', types: ['물', '얼음'], rarity: 'rare', group: 'kanto', evo: [],
    desc: '등에 사람을 태워서 바다를 건너요. 마음이 아주 따뜻해요!' },

  { n: 133, name: '이브이', types: ['노말'], rarity: 'common', group: 'kanto',
    evo: [{ to: 134, cost: 1 }, { to: 135, cost: 1 }, { to: 136, cost: 1 }],
    desc: '여러 모습으로 진화할 수 있어요. 무엇이 될지 두근두근!' },
  { n: 134, name: '샤미드', types: ['물'], rarity: 'epic', group: 'kanto', evo: [],
    desc: '물과 하나가 되어 사라질 수 있어요. 비 오는 날을 좋아해요!' },
  { n: 135, name: '쥬피썬더', types: ['전기'], rarity: 'epic', group: 'kanto', evo: [],
    desc: '온몸에 전기가 사나워요. 털이 삐죽삐죽 서요!' },
  { n: 136, name: '부스터', types: ['불꽃'], rarity: 'epic', group: 'kanto', evo: [],
    desc: '몸에서 뜨거운 불꽃이 나와요. 아주 따뜻한 친구예요!' },

  { n: 143, name: '잠만보', types: ['노말'], rarity: 'rare', group: 'kanto', evo: [],
    desc: '먹고 자는 걸 제일 좋아해요. 배 위에서 낮잠 자면 최고예요!' },

  { n: 149, name: '망나뇽', types: ['드래곤', '비행'], rarity: 'epic', group: 'kanto', evo: [],
    desc: '바다를 가로질러 하늘을 날아요. 사람을 구해 주는 정의로운 친구예요!' },

  /* ---- 넷플릭스 팽도리 시즌 (3) ---- */
  { n: 393, name: '팽도리', types: ['물'], rarity: 'common', group: 'penguin',
    evo: [{ to: 394, cost: 1 }],
    desc: '펭귄 모양 포켓몬이에요. 걸음걸이가 뒤뚱뒤뚱 귀여워요!' },
  { n: 394, name: '팽태자', types: ['물'], rarity: 'rare', group: 'penguin',
    evo: [{ to: 395, cost: 1 }],
    desc: '팽도리가 자랐어요! 멋진 뿔이 생겨서 아주 씩씩해졌어요.' },
  { n: 395, name: '엠페르트', types: ['물', '강철'], rarity: 'epic', group: 'penguin', evo: [],
    desc: '물과 강철의 힘을 가졌어요. 물속을 총알처럼 헤엄쳐요!' },

  /* ---- 전설·환상 (13) ---- */
  { n: 144, name: '프리저', types: ['얼음', '비행'], rarity: 'legend', group: 'legend', evo: [],
    desc: '얼음으로 하늘을 날아요. 차가운 눈보라를 뿜어요!' },
  { n: 145, name: '썬더', types: ['전기', '비행'], rarity: 'legend', group: 'legend', evo: [],
    desc: '번개를 타고 다니는 전설의 새예요. 하늘을 가르며 날아요!' },
  { n: 146, name: '파이어', types: ['불꽃', '비행'], rarity: 'legend', group: 'legend', evo: [],
    desc: '불꽃 날개를 활짝 펴고 날아요. 새벽 하늘처럼 빛나요!' },
  { n: 150, name: '뮤츠', types: ['에스퍼'], rarity: 'legend', group: 'legend', evo: [],
    desc: '아주 강한 힘을 가진 포켓몬이에요. 조용히 하늘을 날아다녀요.' },
  { n: 151, name: '뮤', types: ['에스퍼'], rarity: 'legend', group: 'legend', evo: [],
    desc: '아주 오래전부터 살아온 환상의 포켓몬! 모든 기술을 쓸 수 있어요.' },

  { n: 483, name: '디아루가', types: ['강철', '드래곤'], rarity: 'legend', group: 'legend', evo: [],
    desc: '시간을 움직이는 전설의 포켓몬! 다이아몬드처럼 빛나는 몸이 멋져요.' },
  { n: 484, name: '펄기아', types: ['물', '드래곤'], rarity: 'legend', group: 'legend', evo: [],
    desc: '공간을 움직이는 전설의 포켓몬! 진주빛 몸이 반짝반짝 빛나요.' },
  { n: 493, name: '아르세우스', types: ['노말'], rarity: 'legend', group: 'legend', evo: [],
    desc: '모든 것을 만든 전설의 포켓몬! 우주에서 가장 강해요.' },

  { n: 250, name: '칠색조', types: ['불꽃', '비행'], rarity: 'legend', group: 'legend', evo: [],
    desc: '무지개빛 날개를 가진 전설의 새! 지우에게 무지개 날개를 주었어요.' },
  { n: 802, name: '마샤도', types: ['고스트', '격투'], rarity: 'legend', group: 'legend', evo: [],
    desc: '그림자 속에 사는 환상의 포켓몬! 그림자로 그림자를 잡아요.' },

  { n: 244, name: '앤테이', types: ['불꽃'], rarity: 'legend', group: 'legend', evo: [],
    desc: '화산 속에서 사는 전설의 포켓몬! 불꽃 갈기를 휘날려요.' },
  { n: 245, name: '스이쿤', types: ['물'], rarity: 'legend', group: 'legend', evo: [],
    desc: '깨끗한 물을 따라서 다니는 전설의 포켓몬! 북쪽 바람을 타고 달려요.' },
  { n: 243, name: '라이코', types: ['전기'], rarity: 'legend', group: 'legend', evo: [],
    desc: '번개처럼 달리는 전설의 포켓몬! 천둥 소리를 내며 나타나요.' },
];

/* 기본 할 일 */
const DEFAULT_HABITS = [
  { id: 'h1', emoji: '🧼', name: '손씻기', desc: '다녀오면 깨끗하게!' },
  { id: 'h2', emoji: '🧦', name: '양말과 옷정리', desc: '벗은 옷은 제자리에' },
  { id: 'h3', emoji: '🎒', name: '가방정리', desc: '내일 준비물도 챙기기' },
];

const DEFAULT_READING = [
  { id: 'r1', emoji: '📖', name: '한글책 1권 혼자읽기', desc: '소리 내어 읽어보기' },
];

const DEFAULT_CRAFT = [
  { id: 'b1', emoji: '⛵', name: '색종이로 배 접기', desc: '색종이 한 장으로 척척!' },
];

/* 말풍선 대사 */
const HELLO_LINES = [
  '안녕! 나는 {name}야!',
  '오늘 같이 놀자~!',
  '{name}는 네가 아주 좋아!',
  '우리 도감에서 만났지!',
  '히히, 반가워!',
];
const PET_LINES = ['히히, 간지러워!', '기분이 좋아졌어!', '좋아좋아~ 한 번 더!', '네 손이 따뜻해~', '으르렁? 아니야, 좋아!'];
const BERRY_LINES = ['냠냠! 맛있어!', '열매 최고야!', '냠냠, 힘이 솟아!', '고마워! 냠냠~'];
const BALL_LINES = ['볼 속은 아늑해~', '또 꺼내 줄 거지?', '잘 자~ 이따 봐!'];

/* 진화 사탕 가격 (모든 진화 공통) */
const EVO_COST = 1;
/* 친밀도 */
const MAX_INTIMACY = 95;      /* Lv.20 */
const INTIMACY_PER_LEVEL = 5; /* 5당 1레벨 */
