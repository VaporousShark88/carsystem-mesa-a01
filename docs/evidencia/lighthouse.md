# Lighthouse

Medición de la página de inicio publicada (<https://carsystem-connect.web.app/>) con Lighthouse 12 en Chrome, el 4 de diciembre de 2026.

| Categoría | Celular | Escritorio |
|---|---|---|
| Rendimiento | 98 | 99 |
| Accesibilidad | 100 | 100 |
| Buenas prácticas | 100 | 100 |
| SEO | 92 | 92 |

El único punto de SEO que faltaba era un `robots.txt` válido: el sitio respondía con la página de inicio. El PR #21 agrega `robots.txt`, `sitemap.xml`, `llms.txt` (la guía para asistentes de IA) y datos estructurados de schema.org en `web/index.html`. Con esos archivos, la misma medición en local da 100 en SEO, 100 en accesibilidad y 100 en buenas prácticas. El rendimiento en local es menor porque el servidor local no comprime ni usa la CDN de Firebase.

Para repetirla:

```
npx lighthouse https://carsystem-connect.web.app/ --view
npx lighthouse https://carsystem-connect.web.app/ --preset=desktop --view
```

La accesibilidad de las demás pantallas, con cada rol y en los dos temas, la revisa `npm run auditar` (`e2e/auditoria.mjs`).
