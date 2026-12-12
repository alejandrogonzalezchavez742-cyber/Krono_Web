// Aplica el tema antes del primer pintado para evitar el destello claro.
// Va en un archivo aparte (no inline) para que la CSP no tenga que permitir scripts inline.
(function () {
  try {
    var pref = localStorage.getItem('krono-tema');
    var oscuro = pref === 'oscuro' || (pref !== 'claro' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', oscuro);
    document.documentElement.style.colorScheme = oscuro ? 'dark' : 'light';
  } catch (e) {}
})();
