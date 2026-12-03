import { deck, spreads } from './catalog';
import type { Entry } from './types';

export function getSample(): Entry {
  const spread = spreads.find((item) => item.positions.length === 3 && item.positions.some((position) => position.name.includes('挑战'))) ?? spreads.find((item) => item.positions.length === 3)!;
  const id = (name: string) => deck.find((card) => card.en.toLowerCase() === name)?.id ?? deck[0].id;
  return {
    id: globalThis.crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    reading: {
      question: '我该如何找回自己的生活节奏？',
      category: 'growth',
      spreadId: spread.id,
      cards: [{ id: id('the moon'), reversed: false }, { id: id('the sun'), reversed: true }, { id: id('the star'), reversed: false }],
    },
    result: {
      source: 'sample',
      interpretation: {
        overview: {
          theme: '先辨认消耗自己的节奏，再做一个能够重复的小调整。',
          tension: '月亮提示线索模糊，逆位太阳则提醒你可能期待一次找到清晰、顺畅的答案。两者放在一起，容易把拿不准的感受变成对自己的催促。',
          focus: '回想最近一次感到自在的时刻。当时有哪些具体条件？哪些来自你自己可以调整的安排？',
          trend: '从月亮的朦胧到星星的稳定光线，这副牌提示用渐进、可观察的变化来理解现状。',
        },
        cards: [
          { symbolism: '月亮照着小径、塔楼和水边。脚下有路，视野仍有遮挡。', meaning: '正位指向尚未厘清的情绪和信息。', position: '这个位置关注你当前看得清和暂时看不清的部分。', connection: '若生活节奏一直变化，可以先确认疲惫发生在什么时间、什么场合。', reminder: '写下一条观察，再写下一条推测，把它们分别看待。' },
          { symbolism: '太阳、向日葵与白马把注意力带到活力、舒展和可见性。', meaning: '逆位可提示活力受到遮挡，也可能碰到对快乐或成效的过高期待。', position: '挑战位突出恢复过程里可能遇到的阻碍。', connection: '一次排满运动、早起和社交，可能让调整本身也成为新负担。', reminder: '把能坚持一周的改动设为起点。' },
          { symbolism: '星星下的人在池边倒水，照顾水面与土地。', meaning: '正位指向恢复和稳定地投入精力。', position: '建议位提示值得尝试的行动方向。', connection: '择一项有恢复感的日常习惯，小幅调整，隔几天看实际效果。', reminder: '留一个宽松的最低版本，即使忙也能做。' },
        ],
        relationships: [
          { title: '光线的变化', analysis: '月亮和太阳都涉及可见度。前者让你承认信息不足，后者的逆位让你检查期待。星星把范围缩到可以持续照顾的一小块生活。' },
          { title: '牌组与朝向', analysis: '三张大阿尔卡那、两张正位与一张逆位。本例的逆位集中在挑战位，解读重点是恢复的方式。没有小阿尔卡那花色可供四元素计数，三个数字也没有重复。' },
        ],
        specialized: [
          { title: '当前状态', analysis: '先区分来自日程的疲惫和来自不确定性的紧张，分别记录它们出现的场合。' },
          { title: '可能忽略的需求', analysis: '也许需要一段边界清楚的休息时间。星星强调稳定投入，可以从每天给自己留十分钟开始。' },
        ],
        actions: {
          now: '给明天设置一个十分钟的散步或休息时段。',
          watch: '观察这项调整前后，精力和注意力各有什么变化。',
          avoid: '一次更改所有习惯。',
          reflection: '如果我无需向别人证明效率，哪件事最值得保留？',
        },
        summary: '先把看不清的一部分写下来，再用一个足够小的行动测试自己的需要。一周后回到你观察到的变化，决定接下来想保留什么。',
      },
    },
    messages: [],
  };
}