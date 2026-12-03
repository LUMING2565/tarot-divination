import deckData from '../data/tarot-knowledge.json' with { type: 'json' };
import spreadData from '../data/spreads.json' with { type: 'json' };

export const deck = Object.freeze(deckData);
export const spreads = Object.freeze(spreadData);
export const cardsById = Object.fromEntries(deck.map((card) => [card.id, card]));
export const spreadsById = Object.fromEntries(spreads.map((spread) => [spread.id, spread]));
export const categories = [
  { id: 'love', name: '感情', examples: ['这段关系里，有哪些需要坦诚讨论的期待？', '我可以怎样表达自己的边界？'] },
  { id: 'career', name: '事业', examples: ['换岗之前，我该核实哪些条件？', '怎样用现有资源推动手上的项目？'] },
  { id: 'study', name: '学业', examples: ['如何让学习安排更容易坚持？', '我可以在哪一个环节改善复习策略？'] },
  { id: 'relationships', name: '人际关系', examples: ['怎样把反复发生的分歧说清楚？', '我如何在合作中协调彼此的节奏？'] },
  { id: 'growth', name: '自我成长', examples: ['我可以怎样回应这个阶段的焦虑感？', '哪些日常习惯在影响我的精力？'] },
  { id: 'choice', name: '生活选择', examples: ['继续现状和尝试新机会，各要付出什么代价？', '有哪些现实信息能帮助我比较这两个选项？'] },
  { id: 'daily', name: '每日指引', examples: ['今天最值得投入精力的一件事是什么？', '今天有什么小事值得留意？'] },
];
const categoryMap = new Map(categories.map((category) => [category.id, category]));
const byCard = new Map(deck.map((card) => [card.id, card]));
const bySpread = new Map(spreads.map((spread) => [spread.id, spread]));

function uniform(limit) {
  const buffer = new Uint32Array(1);
  const safe = 2 ** 32 - (2 ** 32 % limit);
  do { crypto.getRandomValues(buffer); } while (buffer[0] >= safe);
  return buffer[0] % limit;
}

export function shuffleDeck() {
  const shuffled = deck.map((card) => ({ id: card.id, reversed: uniform(2) === 1 }));
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swap = uniform(index + 1);
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled;
}

export function pickCard(shuffled, index, positionIndex) {
  const picked = shuffled[index];
  if (!picked || !Number.isInteger(positionIndex) || positionIndex < 0 || positionIndex >= 10) throw new RangeError('抽牌位置无效。');
  return { id: picked.id, reversed: picked.reversed };
}

export function validateReading(input) {
  if (!input || typeof input.question !== 'string' || input.question.length > 500 || !categoryMap.has(input.category)) throw new Error('问题类型或内容不正确。');
  const spread = bySpread.get(input.spreadId);
  if (!spread || !Array.isArray(input.cards) || input.cards.length !== spread.positions.length) throw new Error('牌阵与抽到的牌数不一致。');
  const ids = new Set();
  const cards = input.cards.map(({ id, reversed }) => {
    if (!byCard.has(id) || ids.has(id) || typeof reversed !== 'boolean') throw new Error('牌面或正逆位无效。');
    ids.add(id);
    return { id, reversed };
  });
  return { question: input.question.trim(), category: input.category, spreadId: input.spreadId, cards };
}

export function readingContext(input) {
  const reading = validateReading(input);
  const spread = bySpread.get(reading.spreadId);
  const cards = reading.cards.map(({ id, reversed }, index) => ({
    ...byCard.get(id), reversed, orientation: reversed ? '逆位' : '正位',
    meaning: reversed ? byCard.get(id).reversed : byCard.get(id).upright,
    position: spread.positions[index],
  }));
  const ranks = new Map();
  const numbers = new Map();
  const rankOrder = ['ace', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const elements = { 火: 0, 水: 0, 风: 0, 土: 0 };
  for (const card of cards) {
    if (card.element in elements) elements[card.element]++;
    if (card.arcana === 'minor') ranks.set(card.rank, (ranks.get(card.rank) ?? 0) + 1);
    const number = card.arcana === 'major' ? Number(card.rank) : rankOrder.indexOf(card.rank) + 1;
    if ((card.arcana === 'major' || number > 0) && Number.isInteger(number)) {
      numbers.set(number, (numbers.get(number) ?? 0) + 1);
    }
  }
  const repeatRanks = [...ranks].filter(([, count]) => count > 1).map(([rank, count]) => ({ rank, count }));
  const repeatNumbers = [...numbers].filter(([, count]) => count > 1).map(([number, count]) => ({ number, count }));
  const major = cards.filter((card) => card.arcana === 'major').length;
  const reversed = cards.filter((card) => card.reversed).length;
  return { question: reading.question, category: categoryMap.get(reading.category), spread, cards, stats: { major, upright: cards.length - reversed, reversed, elements, repeatRanks, repeatNumbers } };
}

const advice = {
  love: ['写下需要沟通的事实和感受，然后请对方补充自己的视角。', '注意期待是否说清、双方是否都有回应空间。', '在求证前替对方解释动机。', '我最希望对方理解哪一个具体需求？'],
  career: ['梳理一个当前机会和它所需的已知资源。', '留意可以用反馈、时间和分工衡量的改进。', '在核实条件之前一次承诺太多。', '哪一步最能帮助我验证这个方向？'],
  study: ['选一个可以在半小时完成的练习，并检查实际结果。', '观察是什么条件改变注意力和执行力。', '用任务数量替代掌握程度。', '这周我能用什么证据确认掌握了内容？'],
  relationships: ['约定一个关于具体行为的交流主题。', '观察双方何时容易合作、何时出现理解偏差。', '用一次冲突概括整段关系。', '哪一条边界可以表达得再具体一点？'],
  growth: ['记下一个最近反复触发情绪的场景及可观察事实。', '留意自己有精力与没精力的时段。', '把暂时的感受变成对整个人的判断。', '此刻最容易忽略的是哪一项需要？'],
  choice: ['给每个选项写一条优势、一条风险以及一项可恢复成本。', '验证会改变选择的关键事实，同时保留回旋空间。', '把牌意变成作出不可逆选择的唯一依据。', '如果试行一周再决定，哪些条件应该保持？'],
  daily: ['安排一个十分钟可完成的小步骤。', '观察在哪种情境下节奏最自然。', '把一时波动评价为一天的结果。', '今天什么能让我回到自己想要的节奏？'],
};
const rankNames = { ace: '一',two: '二',three: '三',four: '四',five: '五',six: '六',seven: '七',eight: '八',nine: '九',ten: '十',page: '侍从',knight: '骑士',queen: '女王',king: '国王' };
const end = (text) => text.replace(/[。！？]+$/, '');
const caption = (card) => '「' + card.position.name + '」的' + card.name + '（' + card.orientation + '）';

export function localInterpretation(input) {
  const { cards, spread, category, question, stats } = readingContext(input);
  const first = cards[0];
  const final = cards.find((card) => card.position.name.includes('建议')) ?? cards.at(-1);
  const second = cards[1];
  const cardTheme = (card) => card.meaning.keywords.slice(0, 2).join('、');
  const contextual = question ? '结合「' + question + '」，' : '针对这次' + category.name + '，';
  const relationship = second
    ? caption(first) + '强调' + cardTheme(first) + '。' + caption(second) + '把视角移向' + cardTheme(second) + '。比较这两个牌位时，先找出哪些在描述既有条件，哪些提示需要调整。'
    : '单张牌阵适合从' + cardTheme(first) + '集中观察这个问题。';
  const pair = cards.slice(1).map((card, i) => {
    const previous = cards[i];
    const relation = previous.element === card.element
      ? '两张牌都带有' + card.element + '元素。可以比较同一类主题如何从' + previous.position.name + '发展到' + card.position.name + '。'
      : '元素由' + previous.element + '转到' + card.element + '。从' + cardTheme(previous) + '转向' + cardTheme(card) + '时，检查现实里的阻力或支持。';
    return { title: previous.name + '与' + card.name, analysis: relation };
  });
  const repeatedNumbers = stats.repeatNumbers.map(({ number, count }) => number + ' 出现 ' + count + ' 次');
  const repeatedCourts = stats.repeatRanks.filter(({ rank }) => ['page', 'knight', 'queen', 'king'].includes(rank))
    .map(({ rank, count }) => rankNames[rank] + '出现 ' + count + ' 次');
  const repeats = [...repeatedNumbers, ...repeatedCourts].join('，');
  const [now, watch, avoid, reflection] = advice[category.id];
  return {
    overview: {
      theme: spread.name + '把注意力带到' + caption(first) + '，尤其是' + cardTheme(first) + '。',
      tension: relationship,
      focus: contextual + '找一个现实例子核对“' + cardTheme(first) + '”是否真的影响到当下。',
      trend: caption(final) + '提示可留意' + cardTheme(final) + '。如果你采取一个小行动，再根据现实反馈判断后续方向。',
    },
    cards: cards.map((card) => ({
      symbolism: card.scene + '。' + card.symbols.join('、') + '构成这一牌面的观察线索。',
      meaning: card.meaning.meaning,
      position: card.position.name + '。' + card.position.meaning,
      connection: contextual + '可以透过这一牌位检查' + cardTheme(card) + '在哪个具体场景出现。',
      reminder: card.action,
    })),
    relationships: [
      { title: '牌阵组合', analysis: relationship },
      ...pair,
      { title: '分布与重复', analysis: '大阿尔卡那 ' + stats.major + ' 张，正位 ' + stats.upright + ' 张、逆位 ' + stats.reversed + ' 张。' + Object.entries(stats.elements).map(([element,count]) => element + ' ' + count).join('、') + '。' + (repeats ? '重复数字或宫廷位阶：' + repeats + '。' : '这个牌阵没有重复数字或宫廷位阶。') + '这些分布提示可以比较牌面的共同语言，请用各自牌位校验象征之间是否确有呼应。' },
    ],
    specialized: [
      { title: category.name + '观察', analysis: first.domains[category.id] ?? contextual + '用牌面里的' + cardTheme(first) + '衡量这个问题所需的资源和边界。' },
      { title: '接下来怎么核对', analysis: now + watch },
    ],
    actions: { now: end(final.action) + '。' + now, watch, avoid, reflection },
    summary: '把' + caption(first) + '的' + cardTheme(first) + '带回可观察的现实，再从' + caption(final) + '挑一个具体、可回顾的小行动。',
  };
}
