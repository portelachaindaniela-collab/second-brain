# Letra Chica

Web app que lee contratos de alquiler, pólizas de seguro y contratos de trabajo y marca en criollo los puntos para mirar bien. Todo corre en el navegador (PDF con pdf.js, fotos con tesseract.js): no hay servidor ni base de datos.

Stack: Vite + React + Tailwind.

## Correr local

```
npm install
npm run dev
```

## Publicar en GitHub Pages

1. Crear el repo `letra-chica` en la cuenta `portelachaindaniela-collab` y subir este código a `main`.
2. El workflow `.github/workflows/deploy.yml` buildea y publica solo en cada push a `main`.
3. En el repo: Settings → Pages → Source: **GitHub Actions**.
4. Queda en `https://portelachaindaniela-collab.github.io/letra-chica/`.

## Pendiente

- `src/config.js`: cargar `CONTACT_WHATSAPP` (con código de país, sin +) y/o `CONTACT_EMAIL` para que funcione el formulario de revisión. Hasta entonces el botón queda desactivado.
- `src/config.js`: precios de revisión y consulta (vacíos muestran "A confirmar").
- Las reglas del lector están en `src/analyzer.js` (array `RULES`).
