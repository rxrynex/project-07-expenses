'use strict';
const CURRENCY = '₽';              // поменяйте на нужную валюту: '$', '€', 'сом' и т.д.
const KEY = 'expenses.v1';
const CATS = {
  out: ['Продукты', 'Транспорт', 'Жильё', 'Кафе и рестораны', 'Здоровье', 'Развлечения', 'Покупки', 'Другое'],
  in:  ['Зарплата', 'Подработка', 'Подарки', 'Проценты', 'Другое']
};
const $ = id => document.getElementById(id);
const state = { tx: load(), period: 'all', filter: 'all' };
let removed = null, toastTimer;

/* ---------- Хранилище ---------- */
function load() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(a) ? a.filter(t => t && (t.type === 'in' || t.type === 'out') &&
      Number.isInteger(t.amount) && t.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && typeof t.category === 'string') : [];
  } catch { return []; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state.tx)); } catch { /* хранилище недоступно */ } }

/* ---------- Форматирование (суммы хранятся в копейках) ---------- */
const nf = frac => new Intl.NumberFormat('ru-RU', { minimumFractionDigits: frac, maximumFractionDigits: 2 });
const money = c => nf(c % 100 ? 2 : 0).format(Math.abs(c) / 100) + ' ' + CURRENCY;
const signed = c => (c < 0 ? '−' : '') + money(c);
const pad = n => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
function dateLabel(s) {
  const [y, m, d] = s.split('-').map(Number);
  const opt = { day: 'numeric', month: 'short' };
  if (y !== new Date().getFullYear()) opt.year = 'numeric';
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', opt);
}
function monthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
}

/* ---------- Форма ---------- */
const typeNow = () => document.querySelector('input[name=type]:checked').value;

function fillCategories() {
  const sel = $('category');
  sel.textContent = '';
  CATS[typeNow()].forEach(c => sel.add(new Option(c, c)));
}

function parseAmount(raw) {
  const n = Number(raw.replace(/\s/g, '').replace(',', '.'));
  if (!raw.trim() || !isFinite(n)) return { err: 'Введите сумму числом, например 1250,50.' };
  if (n <= 0) return { err: 'Сумма должна быть больше нуля.' };
  if (n > 1e9) return { err: 'Слишком большая сумма.' };
  return { cents: Math.round(n * 100) };
}

$('form').addEventListener('submit', e => {
  e.preventDefault();
  const { cents, err } = parseAmount($('amount').value);
  const date = $('date').value;
  if (err) { $('error').textContent = err; return $('amount').focus(); }
  if (!date) { $('error').textContent = 'Выберите дату.'; return $('date').focus(); }
  $('error').textContent = '';
  state.tx.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    type: typeNow(), amount: cents, category: $('category').value,
    note: $('note').value.trim(), date, ts: Date.now()
  });
  save();
  $('amount').value = '';
  $('note').value = '';
  $('amount').focus();
  render();
});
document.querySelectorAll('input[name=type]').forEach(r => r.addEventListener('change', fillCategories));

/* ---------- Действия ---------- */
function removeTx(id) {
  const i = state.tx.findIndex(t => t.id === id);
  if (i < 0) return;
  removed = { item: state.tx.splice(i, 1)[0], i };
  save();
  render();
  toast('Операция удалена', 'Отменить', () => {
    if (!removed) return;
    state.tx.splice(Math.min(removed.i, state.tx.length), 0, removed.item);
    removed = null;
    save();
    render();
  });
}
$('clearAll').onclick = () => {
  if (!state.tx.length) return;
  if (confirm('Удалить все операции? Это действие нельзя отменить.')) { state.tx = []; save(); render(); }
};
$('period').onchange = e => { state.period = e.target.value; render(); };
$('tabs').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) { state.filter = b.dataset.f; render(); }
});

function toast(msg, actionText, action) {
  const t = $('toast');
  t.textContent = '';
  t.append(msg);
  if (action) {
    const b = document.createElement('button');
    b.textContent = actionText;
    b.onclick = () => { action(); t.hidden = true; };
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; removed = null; }, 5000);
}

/* ---------- Отрисовка ---------- */
function renderPeriods() {
  const months = [...new Set(state.tx.map(t => t.date.slice(0, 7)))].sort().reverse();
  if (state.period !== 'all' && !months.includes(state.period)) state.period = 'all';
  const sel = $('period');
  sel.textContent = '';
  sel.add(new Option('Всё время', 'all'));
  months.forEach(m => sel.add(new Option(monthLabel(m), m)));
  sel.value = state.period;
}

function render() {
  renderPeriods();
  const inPeriod = state.tx.filter(t => state.period === 'all' || t.date.startsWith(state.period));
  const sum = type => inPeriod.filter(t => t.type === type).reduce((a, t) => a + t.amount, 0);
  const inc = sum('in'), out = sum('out'), bal = inc - out;

  $('balance').textContent = signed(bal);
  $('balance').classList.toggle('neg', bal < 0);
  $('sumIn').textContent = money(inc);
  $('sumOut').textContent = money(out);
  $('periodLabel').textContent = state.period === 'all' ? 'Баланс за всё время' : 'Баланс за ' + monthLabel(state.period);

  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.f === state.filter));

  const rows = inPeriod.filter(t => state.filter === 'all' || t.type === state.filter)
    .sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);
  const list = $('list');
  list.textContent = '';
  rows.forEach(t => {
    const li = document.createElement('li');
    li.className = 'tx ' + t.type;
    const info = document.createElement('div');
    const cat = document.createElement('div');
    cat.className = 'cat';
    cat.textContent = t.category;
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = dateLabel(t.date) + (t.note ? ' · ' + t.note : '');
    info.append(cat, meta);
    const amt = document.createElement('div');
    amt.className = 'amt';
    amt.textContent = (t.type === 'in' ? '+' : '−') + money(t.amount);
    const del = document.createElement('button');
    del.className = 'del';
    del.textContent = '×';
    del.setAttribute('aria-label', 'Удалить операцию');
    del.onclick = () => removeTx(t.id);
    li.append(info, amt, del);
    list.appendChild(li);
  });
  const empty = $('empty');
  empty.hidden = rows.length > 0;
  empty.textContent = state.tx.length ? 'Нет операций по выбранным фильтрам.' : 'Операций пока нет. Добавьте первую в форме.';
  $('clearAll').hidden = !state.tx.length;

  // расходы по категориям
  const by = {};
  inPeriod.filter(t => t.type === 'out').forEach(t => by[t.category] = (by[t.category] || 0) + t.amount);
  const cats = Object.entries(by).sort((a, b) => b[1] - a[1]);
  const bd = $('breakdown');
  bd.textContent = '';
  cats.forEach(([name, cents]) => {
    const li = document.createElement('li');
    const line = document.createElement('div');
    line.className = 'line';
    const n = document.createElement('span'), v = document.createElement('span');
    n.textContent = name;
    v.textContent = `${money(cents)} · ${Math.round(cents / out * 100)}%`;
    line.append(n, v);
    const track = document.createElement('div');
    track.className = 'track';
    const bar = document.createElement('i');
    bar.style.width = (cents / cats[0][1] * 100) + '%';
    track.appendChild(bar);
    li.append(line, track);
    bd.appendChild(li);
  });
  $('bdEmpty').hidden = cats.length > 0;
}

window.addEventListener('storage', e => { if (e.key === KEY) { state.tx = load(); render(); } });

$('date').value = todayStr();
fillCategories();
render();
