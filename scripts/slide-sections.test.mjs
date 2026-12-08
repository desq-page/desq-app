import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  insertSlideSection, moveSlidesToSection, removeSlideSection, renameSlideSection, sectionAssignments, sectionHeaderPositions,
} from '../editor-vuejs/src/components/editor/NaviBar/slideSections.mjs';

const slides = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id }));
const first = { id: 'one', name: 'Section 1' };
const second = { id: 'two', name: 'Section 2' };

test('inserting a section splits the clicked slide’s section without reordering slides', () => {
  const initial = insertSlideSection(slides, [], 'b', first);
  const added = insertSlideSection(initial.slides, initial.slideSections, 'd', second);
  assert.deepEqual(added.slides.map(slide => slide.id), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(added.slides.map(slide => slide.sectionId), [null, 'one', 'one', 'two', 'two']);
  const withNewSlide = [...added.slides.slice(0, 2), { id: 'new' }, ...added.slides.slice(2)];
  assert.equal(sectionAssignments(withNewSlide, added.slideSections)[2].sectionId, 'one');
});

test('dropping slides on a heading keeps the selected slides in deck order and leaves empty sections usable', () => {
  const initial = insertSlideSection(slides, [], 'b', first);
  const added = insertSlideSection(initial.slides, initial.slideSections, 'd', second);
  const moved = moveSlidesToSection(added.slides, added.slideSections, ['c', 'b'], { sectionId: 'two' });
  assert.deepEqual(moved.map(slide => slide.id), ['a', 'd', 'e', 'b', 'c']);
  assert.deepEqual(moved.map(slide => slide.sectionId), [null, 'two', 'two', 'two', 'two']);
  assert.equal(sectionHeaderPositions(moved, added.slideSections).get('one'), 1);
  const restored = moveSlidesToSection(moved, added.slideSections, ['c', 'b'], { sectionId: 'one' });
  assert.deepEqual(restored, added.slides);
  assert.equal(moveSlidesToSection(restored, added.slideSections, ['b', 'c'], { sectionId: 'one' }), undefined);
});

test('dropping beside another thumbnail works with or without sections', () => {
  const reordered = moveSlidesToSection(slides, [], ['e'], { slideId: 'a', after: false });
  assert.deepEqual(reordered.map(slide => slide.id), ['e', 'a', 'b', 'c', 'd']);
  const initial = insertSlideSection(slides, [], 'b', first);
  const moved = moveSlidesToSection(initial.slides, initial.slideSections, ['a'], { slideId: 'c', after: true });
  assert.deepEqual(moved.map(slide => slide.id), ['b', 'c', 'a', 'd', 'e']);
  assert.equal(moved[2].sectionId, 'one');
});

test('renaming keeps the section identity and slide membership', () => {
  const original = insertSlideSection(slides, [], 'b', first);
  const renamed = renameSlideSection(original.slides, original.slideSections, 'one', '  Planning  ');
  assert.deepEqual(renamed.slideSections, [{ id: 'one', name: 'Planning' }]);
  assert.equal(renamed.slides, original.slides);
  assert.equal(renameSlideSection(original.slides, original.slideSections, 'one', '  '), undefined);
});

test('removing sections preserves all slides and their order', () => {
  const initial = insertSlideSection(slides, [], 'b', first);
  const added = insertSlideSection(initial.slides, initial.slideSections, 'd', second);
  const removed = removeSlideSection(added.slides, added.slideSections, 'two');
  assert.deepEqual(removed, initial);
  const removedFirst = removeSlideSection(added.slides, added.slideSections, 'one');
  assert.deepEqual(removedFirst.slides.map(slide => slide.id), slides.map(slide => slide.id));
  assert.deepEqual(removedFirst.slides.map(slide => slide.sectionId), [null, null, null, 'two', 'two']);
  assert.deepEqual(removeSlideSection(removed.slides, removed.slideSections, 'one').slideSections, []);
});
