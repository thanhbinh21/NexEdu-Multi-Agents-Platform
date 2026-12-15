export function getCreatorPathEditorScrollTop(sectionTop: number, scrollportTop: number, currentScrollTop: number) {
  return Math.max(0, sectionTop - scrollportTop + currentScrollTop - 24);
}

export function getActiveCreatorPathEditorSection(sections: Array<{ id: string; top: number }>, threshold: number, atBottom = false, requestedId = '') {
  if (atBottom && sections.length) {
    const requested = sections.find(({ id, top }) => id === requestedId && top >= threshold - 1);
    return requested?.id ?? sections[sections.length - 1].id;
  }
  return sections.reduce((active, section) => section.top <= threshold ? section.id : active, sections[0]?.id ?? 'path-information');
}
