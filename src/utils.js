export const digits = (s = '') => String(s).replace(/\D/g, '');
export const jidFromNumber = (s = '') => `${digits(s)}@s.whatsapp.net`;
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export function safeCalc(input) {
  const s = String(input).replace(/\s+/g, '');
  if (!s || !/^[0-9+\-*/().%]+$/.test(s)) throw new Error('Use numbers and + - * / % ( ) only.');
  // A tiny recursive-descent parser; no eval/Function.
  let i = 0;
  function expr() {
    let v = term();
    while (s[i] === '+' || s[i] === '-') {
      const op = s[i++], n = term(); v = op === '+' ? v + n : v - n;
    }
    return v;
  }
  function term() {
    let v = factor();
    while (['*','/','%'].includes(s[i])) {
      const op = s[i++], n = factor();
      if ((op === '/' || op === '%') && n === 0) throw new Error('Division by zero.');
      v = op === '*' ? v * n : op === '/' ? v / n : v % n;
    }
    return v;
  }
  function factor() {
    if (s[i] === '+') { i++; return factor(); }
    if (s[i] === '-') { i++; return -factor(); }
    if (s[i] === '(') {
      i++; const v = expr();
      if (s[i++] !== ')') throw new Error('Unmatched parenthesis.');
      return v;
    }
    const start = i;
    while (/[0-9.]/.test(s[i] || '')) i++;
    if (start === i) throw new Error('Invalid expression.');
    const n = Number(s.slice(start, i));
    if (!Number.isFinite(n)) throw new Error('Invalid number.');
    return n;
  }
  const result = expr();
  if (i !== s.length || !Number.isFinite(result)) throw new Error('Invalid expression.');
  return result;
}

export function getMentioned(message, quotedParticipant) {
  const ctx = message?.message?.extendedTextMessage?.contextInfo;
  const mentioned = ctx?.mentionedJid || [];
  if (mentioned.length) return mentioned;
  return quotedParticipant ? [quotedParticipant] : [];
}
