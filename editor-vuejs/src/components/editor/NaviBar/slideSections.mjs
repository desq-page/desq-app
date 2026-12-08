export function sectionAssignments(slides, sections) {
  const known = new Set(sections.map(section => section.id));
  let sectionId = null;
  return slides.map(slide => {
    if (slide.sectionId === null || known.has(slide.sectionId)) sectionId = slide.sectionId;
    return slide.sectionId === sectionId ? slide : { ...slide, sectionId };
  });
}

export function insertSlideSection(slides, sections, slideId, section) {
  const assigned = sectionAssignments(slides, sections);
  const start = assigned.findIndex(slide => slide.id === slideId);
  if (start < 0) return;
  const previous = assigned[start].sectionId;
  let end = start + 1;
  while (end < assigned.length && assigned[end].sectionId === previous) end++;
  const nextSections = [...sections];
  const previousIndex = sections.findIndex(item => item.id === previous);
  const sectionIndex = previousIndex + 1;
  nextSections.splice(sectionIndex, 0, section);
  return {
    slideSections: nextSections,
    slides: assigned.map((slide, index) => index >= start && index < end ? { ...slide, sectionId: section.id } : slide),
  };
}

export function sectionHeaderPositions(slides, sections) {
  const first = new Map();
  for (const [index, slide] of slides.entries()) {
    if (!first.has(slide.sectionId)) first.set(slide.sectionId, index);
  }
  const positions = new Map();
  let next = slides.length;
  for (const section of [...sections].reverse()) {
    const index = first.get(section.id) ?? next;
    positions.set(section.id, index);
    next = index;
  }
  return positions;
}

export function moveSlidesToSection(slides, sections, draggedIds, target) {
  const assigned = sections.length ? sectionAssignments(slides, sections) : slides;
  const moving = new Set(draggedIds);
  const picked = assigned.filter(slide => moving.has(slide.id));
  const rest = assigned.filter(slide => !moving.has(slide.id));
  if (!picked.length) return;
  let sectionId, position;
  if (target.slideId) {
    const index = rest.findIndex(slide => slide.id === target.slideId);
    if (index < 0) return;
    sectionId = rest[index].sectionId;
    position = index + (target.after ? 1 : 0);
  } else if (target.sectionId) {
    if (!sections.some(section => section.id === target.sectionId)) return;
    sectionId = target.sectionId;
    const end = rest.findLastIndex(slide => slide.sectionId === sectionId);
    position = end >= 0 ? end + 1 : sectionHeaderPositions(rest, sections).get(sectionId);
  } else {
    sectionId = rest.at(-1)?.sectionId ?? picked.at(-1).sectionId;
    position = rest.length;
  }
  rest.splice(position, 0, ...picked.map(slide => slide.sectionId === sectionId ? slide : { ...slide, sectionId }));
  if (rest.every((slide, index) => slide === assigned[index])) return;
  return rest;
}

export function renameSlideSection(slides, sections, sectionId, name) {
  const section = sections.find(item => item.id === sectionId);
  const nextName = name.trim();
  if (!section || !nextName || section.name === nextName) return;
  return {
    slides,
    slideSections: sections.map(item => item === section ? { ...item, name: nextName } : item),
  };
}

export function removeSlideSection(slides, sections, sectionId) {
  const index = sections.findIndex(item => item.id === sectionId);
  if (index < 0) return;
  const previous = sections[index - 1]?.id ?? null;
  return {
    slideSections: sections.filter(section => section.id !== sectionId),
    slides: sectionAssignments(slides, sections).map(slide =>
      slide.sectionId === sectionId ? { ...slide, sectionId: previous } : slide),
  };
}
