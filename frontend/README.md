# Frontend

React 19 + TypeScript + Vite + Tailwind CSS 4 UI for the local Alzheimer's MRI research app.
It talks only to the FastAPI backend under `/api` (Vite proxies that to `127.0.0.1:8000` in
development). No fonts, analytics, or API calls leave the machine.

## Commands

```powershell
npm install
npm run dev      # http://localhost:5173, proxies /api to the backend
npm run build    # tsc -b + vite build -> dist/, served by FastAPI at http://127.0.0.1:8000
npm run lint
```

## Screens

- **Overview** — what the app does, label mapping, limits, and the medical disclaimer.
- **MRI Scan** — inspect → confirm the already-preprocessed checkbox → processing → results,
  with Grad-CAM++, LIME, occlusion, and optional SHAP.
- **Model Card** — metrics and architecture from `/api/model-card`.
- **Methods & Limits** — training/evaluation caveats, XAI interpretation, privacy.

The production build is what `start.ps1` / `start.bat` serve. Rebuild after changing source.
