import test from 'node:test';
import assert from 'node:assert/strict';
import {shiftSlots} from './calendar.mjs';
const shift = {starts:'20:00:00',ends:'04:00:00',days:[6]};
test('Saturday overnight continues into Sunday',()=>{
  assert.deepEqual(shiftSlots(shift,6),['20:00–24:00']);
  assert.deepEqual(shiftSlots(shift,7),['00:00–04:00']);
});
test('Sunday overnight continues into Monday',()=>{
  assert.deepEqual(shiftSlots({...shift,days:[7]},1),['00:00–04:00']);
});
test('midnight ending has no zero-length second segment',()=>{
  assert.deepEqual(shiftSlots({...shift,ends:'00:00'},7),[]);
});
test('daytime shift appears only on its starting weekday',()=>{
  const daytime={...shift,starts:'08:00',ends:'18:00'};
  assert.deepEqual(shiftSlots(daytime,6),['08:00–18:00']);
  assert.deepEqual(shiftSlots(daytime,7),[]);
});
