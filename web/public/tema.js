// Aplica el tema guardado antes de que la página pinte, para que no parpadee, y marca si esta
// pestaña ya vio la presentación del loader (así las recargas no la repiten).
// Va en un archivo aparte porque la política de seguridad no permite scripts incrustados.
(function () {
  try {
    if (localStorage.getItem('carsystem-tema') === 'oscuro') {
      document.documentElement.dataset.tema = 'oscuro';
    }
  } catch (error) {
    // Sin acceso al almacenamiento queda el tema claro.
  }
  try {
    if (sessionStorage.getItem('carsystem-carga') === 'vista') {
      document.documentElement.dataset.carga = 'vista';
    }
  } catch (error) {
    // Sin almacenamiento de sesión, el loader se presenta en cada carga.
  }
})();
