export function shiftSlots(shift, weekday) {
  const start = shift.starts.slice(0, 5);
  const end = shift.ends.slice(0, 5);
  const overnight = end < start;
  const previousDay = weekday === 1 ? 7 : weekday - 1;
  const slots = [];
  if (overnight && end !== '00:00' && shift.days.includes(previousDay)) {
    slots.push('00:00–' + end);
  }
  if (shift.days.includes(weekday)) {
    slots.push(start + '–' + (overnight ? '24:00' : end));
  }
  return slots;
}
