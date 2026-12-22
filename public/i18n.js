const TEXT = {
  ru: {
    title: 'Гонка-кричалка', scan: 'Наведи камеру телефона', orcode: 'или открой {u} и введи код',
    drivers: 'Гонщики', empty: 'Ждём первого гонщика. После входа его машина появится здесь.', start: 'Начать гонку',
    again: 'Ещё раз', stop: 'Закончить гонку', lobby: 'К списку гонщиков', bot: 'Добавить бота', kick: 'Убрать: {n}',
    len: 'Трасса', short: 'Короткая', mid: 'Средняя', long: 'Длинная',
    sens: 'Чтобы разогнаться, надо кричать', high: 'Негромко', midS: 'Громко', low: 'Очень громко',
    go: 'Кричи!', win: 'Победа: {n}', sec: 'с', wait: 'Связь потеряна, подключаюсь снова…', full: 'На весь экран',
    name: 'Твоё имя', code: 'Код с экрана', join: 'Сесть за руль', ask: 'Телефон спросит про микрофон. Нажми «Разрешить». Звук не записывается, игра видит только громкость.',
    test: 'Проверь мотор: крикни!', ready: 'Жди старта. Держи телефон у рта.', next: 'Гонка уже идёт. Ты поедешь в следующей.',
    place: 'место', of: 'из {n}', finished: 'Финиш!', hold: 'Не выключай экран',
    noroom: 'Нет игры с таким кодом. Проверь код на экране.', nameE: 'Напиши имя.', fullE: 'Мест больше нет.', codeE: 'Введи 4 буквы кода.',
    mic: 'Микрофон закрыт. Разреши его в настройках браузера для этого сайта и попробуй ещё раз.', kicked: 'Тебя убрали из игры. Можно войти снова.', gone: 'Игра закончилась.',
    other: 'Игра открыта в другой вкладке.', phoneTip: 'Ты участник? Войти по коду',
  },
  kk: {
    title: 'Айқай жарысы', scan: 'Телефон камерасын бағытта', orcode: 'немесе {u} ашып, кодты енгіз',
    drivers: 'Жүргізушілер', empty: 'Алғашқы жүргізушіні күтеміз. Кірген соң көлігі осында шығады.', start: 'Жарысты бастау',
    again: 'Тағы бір рет', stop: 'Жарысты аяқтау', lobby: 'Жүргізушілер тізіміне', bot: 'Бот қосу', kick: 'Шығару: {n}',
    len: 'Жол', short: 'Қысқа', mid: 'Орташа', long: 'Ұзын',
    sens: 'Жылдам жүру үшін айқайлау керек', high: 'Ақырын', midS: 'Қатты', low: 'Өте қатты',
    go: 'Айқайла!', win: 'Жеңімпаз: {n}', sec: 'с', wait: 'Байланыс үзілді, қайта қосылуда…', full: 'Толық экран',
    name: 'Атың', code: 'Экрандағы код', join: 'Рульге отыру', ask: 'Телефон микрофонға рұқсат сұрайды. «Рұқсат беру» түймесін бас. Дыбыс жазылмайды, ойын тек дауыс қаттылығын көреді.',
    test: 'Моторды тексер: айқайла!', ready: 'Стартты күт. Телефонды аузыңа жақын ұста.', next: 'Жарыс жүріп жатыр. Сен келесісіне қатысасың.',
    place: 'орын', of: '{n} ішінен', finished: 'Мәре!', hold: 'Экранды өшірме',
    noroom: 'Мұндай кодпен ойын жоқ. Экрандағы кодты тексер.', nameE: 'Атыңды жаз.', fullE: 'Орын қалмады.', codeE: 'Кодтың 4 әрпін енгіз.',
    mic: 'Микрофон жабық. Браузер баптауынан осы сайтқа рұқсат беріп, қайта көр.', kicked: 'Сені ойыннан шығарды. Қайта кіруге болады.', gone: 'Ойын аяқталды.',
    other: 'Ойын басқа бетте ашық.', phoneTip: 'Қатысушысың ба? Кодпен кіру',
  },
};
let LANG = 'ru';
const T = (k, v) => (TEXT[LANG][k] || k).replace(/\{(\w)\}/g, (_, x) => (v && v[x] !== undefined ? v[x] : ''));
function paintText() {
  document.documentElement.lang = LANG;
  document.title = T('title');
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T(e.dataset.t); });
}
const COLORS = ['#e2231a', '#1f6fe0', '#ffffff', '#12a150', '#ff7a00', '#8b3fd1', '#17c3c9', '#ff5fa2', '#ffd000', '#8a5a33', '#b6e021', '#9aa3ad'];
const colorOf = n => COLORS[(n - 1) % COLORS.length];
const inkOn = c => ['#ffffff', '#17c3c9', '#ffd000', '#b6e021', '#9aa3ad', '#ff7a00', '#ff5fa2'].includes(c) ? '#1b1512' : '#ffffff';
const store = { get(k) { try { return sessionStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} } };
// Машина сверху, носом вправо
const carSVG = (n, attrs = '') => { const c = colorOf(n), k = inkOn(c); return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 64" ${attrs}>
<g fill="#15110f"><rect x="16" y="2" width="24" height="12" rx="4"/><rect x="16" y="50" width="24" height="12" rx="4"/><rect x="82" y="4" width="22" height="11" rx="4"/><rect x="82" y="49" width="22" height="11" rx="4"/></g>
<rect x="2" y="8" width="11" height="48" rx="3" fill="#15110f"/><rect x="10" y="26" width="10" height="12" fill="#15110f"/>
<path d="M14 14Q14 9 22 9H76Q104 10 120 22Q126 27 126 32Q126 37 120 42Q104 54 76 55H22Q14 55 14 50Z" fill="${c}" stroke="#15110f" stroke-width="3"/>
<path d="M76 15Q88 17 92 21V43Q88 47 76 49Q81 32 76 15Z" fill="#23343f"/><path d="M80 20L88 24V31H81Z" fill="#8fb6c9"/>
<path d="M28 17H34Q30 32 34 47H28Q23 32 28 17Z" fill="#23343f"/>
<path d="M104 16L114 21L110 24L101 20ZM104 48L114 43L110 40L101 44Z" fill="#fff6c8" stroke="#15110f"/>
<circle cx="55" cy="32" r="16" fill="${k === '#ffffff' ? '#15110f' : '#ffffff'}" opacity=".95"/>
<text x="55" y="39.5" text-anchor="middle" font-family="Rubik,Arial,sans-serif" font-weight="800" font-size="21" fill="${k}">${n}</text></svg>`; };
