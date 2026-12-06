export function previewPosition(travelled, length, mode) {
  if (!length) return {distance:0, complete:true};
  if (mode === 'one-way') return {distance:Math.min(travelled,length), complete:travelled>=length};
  const cycle = 2 * length;
  const progress = mode === 'loop' ? travelled % cycle : Math.min(travelled,cycle);
  return {distance:progress <= length ? progress : cycle-progress,
    complete:mode !== 'loop' && travelled >= cycle};
}
