// 金额格式化（旧版未补齐两位小数）
export function formatYuan(fen) {
  if (!Number.isInteger(fen) || fen < 0) {
    throw new RangeError('fen must be a non-negative integer');
  }
  return '¥' + Math.floor(fen / 100) + '.' + (fen % 100);
}
