// Шторка меню, кнопка «Назад» и команды от Android.
const drawer = on => { document.body.classList.toggle('drawer', on); $('scrim').hidden = !on; $('menuBtn').setAttribute('aria-expanded', on); };
$('menuBtn').append(colorIcon('cog')); $('menuBtn').onclick = () => drawer(!document.body.classList.contains('drawer')); $('scrim').onclick = () => drawer(false);
$('nav').addEventListener('click', e => { if (e.target.closest('.nav,#allHist')) drawer(false); });
let sx = 0, sy = 0; document.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
document.addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - sx, dy = Math.abs(e.changedTouches[0].clientY - sy); if (document.body.classList.contains('drawer') && dx < -60 && dy < 50) drawer(false); }, { passive: true });
$('searchForm').addEventListener('submit', () => $('search').blur());
window.__back = () => {
  if ($('dlg').open) { $('dlg').close('no'); return true; } if (!$('menu').hidden) { $('menu').hidden = true; return true; } if (document.body.classList.contains('drawer')) { drawer(false); return true; }
  if (document.body.classList.contains('full')) { $('lyBtn').click(); return true; } if (past.length) { $('back').click(); return true; } return false;
};
window.__cmd = c => { if (c === 'play' && paused() || c === 'pause' && !paused()) toggle(); if (c === 'next') next(); if (c === 'prev') prev(); if (c.startsWith('seek:')) seekTo(+c.slice(5) / 1000); syncPlay(); };
// Правила YouTube не разрешают играть видео в фоне, остальные источники продолжают играть.
window.__bg = () => { if (E === 'youtube' && !paused()) halt(); };
