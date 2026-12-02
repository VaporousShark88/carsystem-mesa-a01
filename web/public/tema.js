// Aplica el tema guardado antes de que la página pinte, para que no parpadee.
// Va en un archivo aparte porque la política de seguridad no permite scripts incrustados.
(function () {
  try {
    if (localStorage.getItem('carsystem-tema') === 'oscuro') {
      document.documentElement.dataset.tema = 'oscuro';
    }
  } catch (error) {
    // Sin acceso al almacenamiento queda el tema claro.
  }
})();
