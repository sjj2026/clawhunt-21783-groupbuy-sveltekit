// 金额格式化：整数分转人民币展示字符串
export function formatYuan(fen) {
  if (!Number.isInteger(fen) || fen < 0) {
    throw new RangeError('fen must be a non-negative integer');
  }
  const yuan = Math.floor(fen / 100);
  const rest = String(fen % 100).padStart(2, '0');
  return '¥' + yuan + '.' + rest;
}
