import type { Frame, Project } from '../../src/model';

export const benchmarkSizes = [10, 50, 100, 300] as const;

/** Fixed local content: no network, clock, random IDs or shared mutable objects. */
export function benchmarkProject(count: number): Project {
  if (!benchmarkSizes.some(n => n === count)) throw new RangeError('Expected 10, 50, 100 or 300 frames');
  const columns = Math.ceil(Math.sqrt(count * 2));
  const frames = Array.from({ length: count }, (_, i): Frame => {
    const id = `bench-${i}`;
    const title = i === 0 ? 'bench-title' : `${id}-title`;
    const cards = ['山林步道', '湖畔骑行', '日落营地'].map((name, j) => `
      <article data-ds-id="${id}-card-${j}" style="background:white;padding:16px;border-radius:12px;margin:12px 0">
        <h2 data-ds-id="${id}-route-${j}" style="font-size:18px">${name}</h2>
        <p data-ds-id="${id}-distance-${j}">${i + j + 1} 公里 · ${j + 1} 小时</p>
        <button data-ds-id="${id}-action-${j}" style="background:#28584a;color:white;border:0;padding:8px 16px">查看路线</button>
      </article>`).join('');
    return { id, name: `旅行指南 ${i + 1}`, x: (i % columns) * 480, y: Math.floor(i / columns) * 944,
      width: 390, height: 844, html: `<main data-ds-id="${id}-root" style="padding:20px;background:#edf4f0;color:#163329">
      <h1 data-ds-id="${title}">旅行指南 ${i + 1}</h1>
      <p data-ds-id="${id}-intro">本周精选</p>${cards}</main>` };
  });
  return { version: 1, id: `bench-project-${count}`, name: `DS-49 · ${count} 画布`, revision: 0, updatedAt: 1704067200000,
    boards: [{ id: 'bench-board', name: '旅行指南', frames, items: [] }], links: [], flows: [], tokens: {},
    components: [], assets: [], libraries: [], design: '', data: {} };
}
