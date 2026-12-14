// Сумма прописью: 50000 -> "пятьдесят тысяч долларов"
function dollarsToWords(input) {
  const n = parseInt(String(input).replace(/\D/g, ''), 10);
  if (isNaN(n)) return '';
  const ones = [['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'],
                ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять']];
  const teens = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать',
                 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
  const tens = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
  const hundreds = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
  const plural = (x, f) => { const a = x % 100, b = x % 10; if (a > 10 && a < 20) return f[2]; if (b === 1) return f[0]; if (b >= 2 && b <= 4) return f[1]; return f[2]; };
  const triad = (x, fem) => {
    const r = [], h = Math.floor(x / 100), t = Math.floor(x / 10) % 10, o = x % 10;
    if (h) r.push(hundreds[h]);
    if (t === 1) r.push(teens[o]); else { if (t) r.push(tens[t]); if (o) r.push(ones[fem ? 1 : 0][o]); }
    return r.join(' ');
  };
  if (n === 0) return 'ноль долларов';
  const groups = [[null, false], [['тысяча', 'тысячи', 'тысяч'], true], [['миллион', 'миллиона', 'миллионов'], false], [['миллиард', 'миллиарда', 'миллиардов'], false]];
  const parts = []; let rest = n, i = 0;
  while (rest > 0 && i < groups.length) {
    const x = rest % 1000;
    if (x) { const [forms, fem] = groups[i]; parts.unshift(triad(x, fem) + (forms ? ' ' + plural(x, forms) : '')); }
    rest = Math.floor(rest / 1000); i++;
  }
  return parts.join(' ') + ' ' + plural(n, ['доллар', 'доллара', 'долларов']);
}
