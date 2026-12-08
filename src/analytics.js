/* ===== Statystyki odwiedzin: Umami Cloud (bez cookies, bez danych osobowych) =====
   1. Załóż konto na https://cloud.umami.is i dodaj stronę pokolenia.roszakrafal.pl.
   2. Wklej poniżej jej Website ID (Settings → Websites → Edit → Website ID).
   Puste UMAMI_ID = statystyki wyłączone. Skrypt ładuje się tylko na STATS_HOST,
   więc podgląd lokalny (localhost) niczego nie liczy.
   Własne wizyty: otwórz raz https://pokolenia.roszakrafal.pl/?nie-licz-mnie
   (cofnięcie: ?licz-mnie). To zapisuje w tej przeglądarce flagę umami.disabled. */
const UMAMI_ID = '18604514-97b4-4d9f-9d85-536c67ae40d3';
const STATS_HOST = 'pokolenia.roszakrafal.pl';

const stats = (() => {
  const q = new URLSearchParams(location.search);
  try {
    if (q.has('nie-licz-mnie')) localStorage.setItem('umami.disabled', '1');
    if (q.has('licz-mnie')) localStorage.removeItem('umami.disabled');
  } catch (e) { /* tryb prywatny */ }
  let optedOut = false;
  try { optedOut = localStorage.getItem('umami.disabled') === '1'; } catch (e) { /* brak */ }
  const on = !!UMAMI_ID && location.hostname === STATS_HOST && !optedOut;
  const debug = q.has('stats-debug');   // podgląd zdarzeń w konsoli, także lokalnie

  const queue = [];
  let ready = false;
  function fire(name, data) {
    try { name ? window.umami.track(name, data) : window.umami.track(); } catch (e) { /* sieć */ }
  }
  function send(name, data) {
    if (debug) console.log('[stats]', name || 'pageview', data || '');
    if (!on) return;
    if (ready && window.umami) fire(name, data);
    else if (queue.length < 30) queue.push([name, data]);
  }
  if (on) {
    const s = document.createElement('script');
    s.defer = true;
    s.src = 'https://cloud.umami.is/script.js';
    s.dataset.websiteId = UMAMI_ID;
    s.dataset.autoTrack = 'false';      // odsłony wysyłamy sami: suwak roku zmienia adres przy każdym ruchu
    s.dataset.excludeHash = 'true';     // profil z adresu (#p-…) trafia do zdarzeń, nie do listy stron
    s.dataset.domains = STATS_HOST;
    s.onload = () => { ready = !!window.umami; if (ready) queue.splice(0).forEach(([n, d]) => fire(n, d)); };
    document.head.appendChild(s);
  }

  /* Profil jako dane zdarzenia, czytelne w raporcie Umami (Events → właściwości). */
  const PLEC = { k: 'kobieta', m: 'mężczyzna' };
  function profileData(st) {
    const d = Math.floor(st.by / 10) * 10;
    return {
      profil: `p-${st.by}-${st.reg}-${st.set}-${st.sex}${st.par && st.par !== 'avg' ? '-' + st.par : ''}`,
      rocznik: st.by,
      dekada: `${d}–${d + 9}`,
      region: REG[st.reg] ? REG[st.reg].name : st.reg,
      miejscowosc: SETTLE[st.set] ? SETTLE[st.set].name : st.set,
      plec: PLEC[st.sex] || st.sex,
      rodzice: PAR[st.par] ? PAR[st.par].short : 'przeciętna rodzina',
      wagi: PRESETS[st.preset] ? PRESETS[st.preset].name : st.preset
    };
  }

  /* Wybrany profil: wysyłany 3 s po ostatniej zmianie (suwak nie generuje serii zdarzeń),
     najwyżej 3 różne profile na wizytę. Pierwszy to zwykle rocznik samego odwiedzającego. */
  const PROFILE_MAX = 3;
  let profTimer = null, profSent = 0, lastProf = null;
  function profileSettled(st) {
    if (profSent >= PROFILE_MAX) return;
    clearTimeout(profTimer);
    const snap = { ...st };
    profTimer = setTimeout(() => {
      const data = profileData(snap);
      const key = data.profil + '|' + data.wagi;
      if (key === lastProf) return;
      lastProf = key; profSent++;
      send('profil', { ...data, nr: profSent });
    }, 3000);
  }

  /* Przewinięcie do sekcji (raz na wizytę): czy ludzie docierają do porównania, udostępniania i metodologii. */
  function watchSections(map) {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      send('doczytal', { sekcja: map.get(e.target) });
    }), { threshold: 0.35 });
    map.forEach((_, el) => io.observe(el));
  }

  return {
    pageview: () => send(),
    event: (name, data) => send(name, data),
    profileData,
    profileSettled,
    watchSections
  };
})();
