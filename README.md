# Pelototal

Plataforma de análisis de fútbol. El panel, los partidos, los perfiles y las predicciones usan datos reales de [football-data.org](https://www.football-data.org/). Si un dato no viene en la API, la interfaz muestra «Información no disponible».

## Qué incluye

- Dashboard con partidos del día, en vivo, próximos y resultados.
- Tarjetas con escudos que abren el perfil del equipo.
- Centro de partido: estadísticas, plantillas, historial, análisis y predicción.
- Match Explorer: escudos interactivos, forma de 5/10/20 partidos, estado físico por jugador y escenarios de alineación.
- Perfiles de equipos y jugadores, clasificación y goleadores.
- Favoritos, buscador, historial de consultas y alertas de marcador.
- Lesiones: el parte médico y la estimación de calendario van separados.

## Modelo

Las probabilidades salen de un modelo de Poisson con ataque y defensa ajustado por máxima verosimilitud sobre los partidos de la competición, combinado con la forma reciente y la corrección de Dixon-Coles (ρ = -0.1). No son porcentajes fijos. La metodología también se muestra dentro de cada partido.

El xG, la posesión, los remates, las alineaciones iniciales, las fotos, los dorsales y los reportes médicos no están en el plan de football-data.org, así que no se inventan.

## Arranque

Terminal 1:

```powershell
backend\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --port 8000
```

Terminal 2:

```powershell
npm --prefix frontend run dev
```

Abre http://localhost:3000.

Copia `.env.example` a `.env` si todavía no existe. El token de fútbol y la clave de Supabase solo los lee el backend.

## Publicar un enlace para otras personas

GitHub Pages (`*.github.io`) no sirve: solo muestra el README. Pelototal necesita frontend + API.

1. **Backend en Render**  
   - New → Blueprint → repo `CodeYTell` (usa `render.yaml`).  
   - Env vars: `FOOTBALL_API_TOKEN`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, y `ALLOWED_ORIGINS` con la URL de Vercel.  
   - Anota la URL del servicio, por ejemplo `https://pelototal-api.onrender.com`.

2. **Frontend en Vercel**  
   - Importa el mismo repo. Root Directory: `frontend`.  
   - Env var: `BACKEND_URL=https://pelototal-api.onrender.com` (sin slash final).  
   - Despliega y comparte la URL `https://….vercel.app`.

El plan gratuito de Render puede dormir tras inactividad; la primera visita puede tardar ~30–60 s.

## Supabase

La clave del proyecto es publicable: puede leer y escribir tablas, pero no crearlas. En el editor SQL de Supabase ejecuta `supabase/schema.sql`. Hasta ese momento los favoritos y el historial se guardan en `backend/data/user_store.json`.

## Pruebas del modelo

```powershell
backend\.venv\Scripts\python backend\tests\test_model.py
```
