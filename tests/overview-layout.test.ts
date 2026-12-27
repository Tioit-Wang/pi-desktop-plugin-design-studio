import test from 'node:test';
import assert from 'node:assert/strict';
import { starterProjects } from '../src/demos';
import { members } from '../src/board/geometry';
import type { Frame, Item, Project } from '../src/model';

/**
 * 三示例最终数据（含内置组件 / 组件实战 / 美术扩展）的画板总览布局回归。
 * 只读取真实 starterProjects.create() 结果，不构造几何夹具。
 */

type Rect = { x: number; y: number; width: number; height: number };
type Labeled = Rect & { id: string; kind: string };

const projects: { id: string; project: Project }[] = starterProjects.map(starter => ({
  id: starter.id,
  project: starter.create(),
}));

const right = (r: Rect) => r.x + r.width;
const bottom = (r: Rect) => r.y + r.height;
// 严格相交：边缘接触不算遮挡，只有正面积重叠才算。
const overlaps = (a: Rect, b: Rect) =>
  Math.min(right(a), right(b)) > Math.max(a.x, b.x) &&
  Math.min(bottom(a), bottom(b)) > Math.max(a.y, b.y);
const inside = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x && inner.y >= outer.y &&
  right(inner) <= right(outer) && bottom(inner) <= bottom(outer);
const gap = (a: Rect, b: Rect) => {
  const dx = Math.max(b.x - right(a), a.x - right(b), 0);
  const dy = Math.max(b.y - bottom(a), a.y - bottom(b), 0);
  return Math.hypot(dx, dy);
};
const overlapSize = (a: Rect, b: Rect) => ({
  width: Math.min(right(a), right(b)) - Math.max(a.x, b.x),
  height: Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y),
});
const rectOf = (id: string, kind: string, r: Rect): Labeled => ({ id, kind, x: r.x, y: r.y, width: r.width, height: r.height });
const kindOf = (o: Frame | Item) => ('kind' in o ? o.kind : 'frame');
const describe = (o: Labeled) => `${o.kind}:${o.id}[x=${o.x},y=${o.y},${o.width}×${o.height}]`;
const describeRect = (r: Rect) => `[x=${r.x},y=${r.y},${r.width}×${r.height}]`;

// 画布标题由 .dsb-title 渲染在画布上方：line-height 21px + 距画布 5px = 26px 标题带。
const FRAME_TITLE_LINE = 21;
const FRAME_TITLE_GAP = 5;
const FRAME_TITLE_BAND = FRAME_TITLE_LINE + FRAME_TITLE_GAP;
// 分区标签渲染在分区框上方：line-height 21px + 内边距 4px + 边框 2px = 27px，距分区 5px，最大宽 340px。
const SECTION_LABEL = { height: 27, gap: 5, maxWidth: 340 };
// 标题文字与相邻对象/分区边界之间至少保留 3 × 8px 节奏。
const MIN_HEADING_GAP = 24;

const frameTitle = (f: Frame): Rect => ({
  x: f.x,
  y: f.y - FRAME_TITLE_BAND,
  width: Math.max(f.width, 90),
  height: FRAME_TITLE_LINE,
});
const sectionLabel = (s: Item): Rect => ({
  x: s.x,
  y: s.y - SECTION_LABEL.gap - SECTION_LABEL.height,
  width: SECTION_LABEL.maxWidth,
  height: SECTION_LABEL.height,
});

const ownerSectionId = (board: Project['boards'][number], item: Item): string | undefined => {
  const frame = board.frames.find(f => f.id === item.targetId);
  if (frame) return frame.sectionId;
  return board.items.some(i => i.kind === 'section' && i.id === item.targetId) ? item.targetId : undefined;
};

test('OVERVIEW-01 分区包含：画布与标注归属明确，成员均落在分区边界内', () => {
  const issues: string[] = [];
  for (const { id: starterId, project } of projects) {
    for (const board of project.boards) {
      const where = `${starterId}/${board.id}`;
      const sections = board.items.filter(i => i.kind === 'section');
      if (!sections.length) issues.push(`${where}：画板没有分区`);
      const sectionById = new Map(sections.map(s => [s.id, s]));
      const frameById = new Map(board.frames.map(f => [f.id, f]));

      for (const frame of board.frames) {
        if (!frame.sectionId) { issues.push(`${where}/${frame.id}：画布未声明所属分区`); continue; }
        const section = sectionById.get(frame.sectionId);
        if (!section) { issues.push(`${where}/${frame.id}：所属分区 ${frame.sectionId} 不存在于同一画板`); continue; }
        if (!inside(section, frame)) {
          issues.push(`${where}/${frame.id}：画布 ${describeRect(frame)} 超出分区 ${section.id} ${describeRect(section)}`);
        }
      }

      for (const item of board.items) {
        if (item.kind === 'section') continue;
        if (item.targetId && !frameById.has(item.targetId) && !sectionById.has(item.targetId)) {
          issues.push(`${where}/${item.id}（${item.kind}）：目标 ${item.targetId} 不存在于同一画板`);
        }
        const ownerId = ownerSectionId(board, item);
        if (!ownerId) continue;
        const section = sectionById.get(ownerId);
        if (!section) {
          issues.push(`${where}/${item.id}（${item.kind}）：归属分区 ${ownerId} 不存在`);
          continue;
        }
        if (!inside(section, item)) {
          issues.push(`${where}/${item.id}（${item.kind}）：${describeRect(item)} 超出归属分区 ${section.id} ${describeRect(section)}`);
        }
      }

      // 生产代码的 members() 是分区移动/折叠的真实成员集合；完全落在分区内的对象必须归属该分区。
      for (const section of sections) {
        const memberIds = new Set(members(board, section).map(o => o.id));
        const contained: (Frame | Item)[] = [
          ...board.frames.filter(f => inside(section, f)),
          ...board.items.filter(i => i.kind !== 'section' && i.id !== section.id && inside(section, i)),
        ];
        for (const obj of contained) {
          if (!memberIds.has(obj.id)) {
            issues.push(`${where}/${obj.id}（${kindOf(obj)}）：几何上完全位于分区 ${section.id} ${describeRect(section)} 内，却未归属该分区（移动/折叠分区时不会跟随）`);
          }
        }
      }
    }
  }
  assert.equal(issues.length, 0, `分区包含问题共 ${issues.length} 项：\n${issues.join('\n')}`);
});

test('OVERVIEW-02 画布、注释、便签与色板互不遮挡', () => {
  const issues: string[] = [];
  const kinds = new Set(['comment', 'note', 'palette']);
  for (const { id: starterId, project } of projects) {
    for (const board of project.boards) {
      const where = `${starterId}/${board.id}`;
      // 分区是有意的容器背景，箭头是有意的跨画布连接器，二者不参与遮挡判定。
      const objects: Labeled[] = [
        ...board.frames.map(f => rectOf(f.id, 'frame', f)),
        ...board.items.filter(i => kinds.has(i.kind)).map(i => rectOf(i.id, i.kind, i)),
      ];
      for (let i = 0; i < objects.length; i++) {
        for (let j = i + 1; j < objects.length; j++) {
          const a = objects[i], b = objects[j];
          if (!overlaps(a, b)) continue;
          const size = overlapSize(a, b);
          issues.push(`${where}：${describe(a)} 与 ${describe(b)} 遮挡 ${size.width}×${size.height}px`);
        }
      }
    }
  }
  assert.equal(issues.length, 0, `画布/注释/便签/色板遮挡共 ${issues.length} 处：\n${issues.join('\n')}`);
});

test('OVERVIEW-03 标题间距：画布标题与分区标签不越界、不撞击，标题文本保有净距', () => {
  const issues: string[] = [];
  for (const { id: starterId, project } of projects) {
    for (const board of project.boards) {
      const where = `${starterId}/${board.id}`;
      const sections = board.items.filter(i => i.kind === 'section');
      const sectionById = new Map(sections.map(s => [s.id, s]));
      // 箭头为有意的连接器，允许贴近画布，不作为标题碰撞障碍。
      const blockers: Labeled[] = [
        ...board.frames.map(f => rectOf(f.id, 'frame', f)),
        ...board.items.filter(i => i.kind !== 'section' && i.kind !== 'arrow').map(i => rectOf(i.id, i.kind, i)),
      ];
      const titleRects = board.frames.map(f => ({ frame: f, rect: frameTitle(f) }));

      for (const { frame, rect } of titleRects) {
        const section = frame.sectionId ? sectionById.get(frame.sectionId) : undefined;
        if (section) {
          const label = `画布标题 ${frame.id}`;
          if (!inside(section, rect)) {
            issues.push(`${where}/${label} ${describeRect(rect)} 超出分区 ${section.id} ${describeRect(section)}`);
          } else {
            const clearance = rect.y - section.y;
            if (clearance < MIN_HEADING_GAP) {
              issues.push(`${where}/${label} 距分区 ${section.id} 顶部仅 ${clearance}px，小于 ${MIN_HEADING_GAP}px`);
            }
          }
        }
        for (const other of blockers) {
          if (other.kind === 'frame' && other.id === frame.id) continue;
          if (overlaps(rect, other)) {
            issues.push(`${where}/画布标题 ${frame.id} ${describeRect(rect)} 与 ${describe(other)} 重叠`);
          }
        }
      }
      for (let i = 0; i < titleRects.length; i++) {
        for (let j = i + 1; j < titleRects.length; j++) {
          const a = titleRects[i], b = titleRects[j];
          if (overlaps(a.rect, b.rect)) {
            issues.push(`${where}/画布标题 ${a.frame.id} 与 ${b.frame.id} 相互重叠`);
          }
        }
      }

      const labelRects = sections.map(s => ({ section: s, rect: sectionLabel(s) }));
      for (const { section, rect } of labelRects) {
        for (const other of [...blockers, ...titleRects.map(t => rectOf(t.frame.id, 'frame-title', t.rect))]) {
          if (overlaps(rect, other)) {
            issues.push(`${where}/分区标签 ${section.id} ${describeRect(rect)} 与 ${describe(other)} 重叠`);
          }
        }
        for (const other of labelRects) {
          if (other.section.id !== section.id && overlaps(rect, other.rect)) {
            issues.push(`${where}/分区标签 ${section.id} 与 ${other.section.id} 相互重叠`);
          }
        }
      }

      for (const text of board.items.filter(i => i.kind === 'text')) {
        for (const other of [...blockers, ...labelRects.map(l => rectOf(l.section.id, 'section', l.rect))]) {
          if (other.id === text.id && other.kind === 'text') continue;
          const distance = gap(text, other);
          if (distance < MIN_HEADING_GAP) {
            issues.push(`${where}/标题文本 ${text.id} ${describeRect(text)} 与 ${describe(other)} 间距仅 ${distance}px，小于 ${MIN_HEADING_GAP}px`);
          }
        }
        for (const section of sections) {
          if (inside(section, text)) {
            const clearance = Math.min(text.x - section.x, text.y - section.y, right(section) - right(text), bottom(section) - bottom(text));
            if (clearance < MIN_HEADING_GAP) {
              issues.push(`${where}/标题文本 ${text.id} 距分区 ${section.id} 边界仅 ${clearance}px，小于 ${MIN_HEADING_GAP}px`);
            }
          } else if (gap(text, section) < MIN_HEADING_GAP) {
            issues.push(`${where}/标题文本 ${text.id} 距分区 ${section.id} 仅 ${gap(text, section)}px，小于 ${MIN_HEADING_GAP}px`);
          }
        }
      }
    }
  }
  assert.equal(issues.length, 0, `标题间距问题共 ${issues.length} 项：\n${issues.join('\n')}`);
});
