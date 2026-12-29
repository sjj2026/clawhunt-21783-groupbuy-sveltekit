export function formatYuan(fen) {
  if (typeof fen !== 'number' || !Number.isInteger(fen) || fen < 0) {
    throw new RangeError('invalid fen amount');
  }
  const whole = (fen / 100) | 0;
  const cents = fen - whole * 100;
  return ['¥', whole, '.', cents < 10 ? '0' : '', cents].join('');
}
