# Divine Trails – Frontend

**Divine Trails** is a multilingual (Tamil, English, Hindi) web and Android app that brings temple information, festival dates, facility comparison, trip planning and nearby hospitality services together for pilgrims visiting 10 major temples in Coimbatore. One React codebase serves both the website and the Android app (via Capacitor).

- **Live demo:** https://divine-trails-frontend.onrender.com
- **Backend repository (Node, Express, MongoDB):** https://github.com/durgaeswari97/Divine-Trails

## Features

- **Temple directory and details** – search and filter temples, with comfort, accessibility and hygiene ratings, timings, facilities and pooja schedule.
- **Temple comparison** – compare selected temples side by side on facility scores.
- **Festival calendar** – upcoming festivals with a countdown and the temples they belong to.
- **Visit planner** – pick temples, detect your location (GPS or draggable map pin), and get a suggested route with travel time per leg. Uses Leaflet with OpenStreetMap, OSRM for road travel time, the Haversine formula for distance, and tries every visiting order for the shortest total distance.
- **Hospitality directory and chatbot** – nearest hospital, police station, bus stand, railway station, airport, restaurants, accommodation, ATM, petrol bunk and pooja shops. A rule-based chatbot with Levenshtein fuzzy matching handles spelling mistakes.
- **Emergency SOS** – national emergency numbers, plus the nearest police station and hospital for the temple being viewed.
- **Visitor requests and feedback** – visitors can suggest a facility, report a problem (with photos) or send feedback. Requests and feedback are saved to MongoDB through the backend API.
- **Admin dashboard** – login with role-based access (super admin or temple admin) to update temple facilities, contact details, pooja schedule, fees, events and hospitality, and to accept or deny visitor requests. Visitors are notified by SMS and email.
- **Three languages** – Tamil, English and Hindi across the whole interface, with text wrapping tuned for Tamil and Hindi on screens as narrow as 320 px.
- **Android app** – the same build is packaged with Capacitor, with a custom app icon and animated splash screen.

## Tech stack

| Area | Technology |
|---|---|
| UI | React 19, Vite |
| Routing | react-router-dom |
| Internationalization | i18next, react-i18next, i18next-browser-languagedetector |
| Maps and location | Leaflet, OpenStreetMap, OSRM, Nominatim, Capacitor Geolocation |
| Mobile | Capacitor (Android) |
| Backend API | Node.js, Express, MongoDB (separate repository) |
| Hosting | Render (static site) |

## How the data works

Public pages load instantly from a bundled temple dataset (`src/temples.js`) so the app works even if the server is slow or offline. When the app opens, it also calls the backend (`GET /api/temples`) and merges the latest MongoDB data on top, so updates made in the admin dashboard reach visitors on their next page load. Requests, feedback and the admin dashboard talk to the backend API directly. The festival calendar currently uses the bundled `src/festivalDates.js`.

## Project structure

```
my-app/
├── src/
│   ├── App.jsx              # Pages and components
│   ├── api.js               # All backend calls
│   ├── TemplesContext.jsx   # Temple data context
│   ├── temples.js           # Bundled temple data
│   ├── festivalDates.js     # Bundled festival data
│   ├── i18n.js              # i18next setup
│   ├── locales/             # en.json, ta.json, hi.json
│   └── ...
├── capacitor.config.json    # Android app config
├── render.yaml              # Render static-site deployment
├── vite.config.js
└── package.json
```

## Getting started

### Prerequisites

- Node.js 18 or later
- The backend running locally or deployed (see the backend repository)

### Run locally

```bash
git clone <this-repository-url>
cd my-app
npm install
```

Create a `.env` file:

```
VITE_API_URL=http://localhost:5000
```

Then start the dev server:

```bash
npm run dev
```

Open the HTTPS link shown in the terminal (for example `https://localhost:5173`). The dev server uses a self-signed certificate so that location detection works on a phone over the local network, so the browser will show a warning the first time. Choose **Advanced → Proceed**.

If `VITE_API_URL` is not set, the app calls the backend on the same host at port 5000. For the backend to accept the requests, its `CLIENT_ORIGIN` must include `https://localhost:5173`.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Preview the production build |
| `npm run lint` | Run ESLint |

### Build the Android app

```bash
npm run build
npx cap sync android
npx cap open android      # opens Android Studio, then Build → Build APK(s)
```

Run `npm run build` and `npx cap sync android` again after every code change so the app picks it up.

## Deployment

The frontend is deployed as a **Render static site** (see `render.yaml`): build command `npm install && npm run build`, publish directory `dist`, with a rewrite rule so React Router routes work on refresh. Set `VITE_API_URL` to the deployed backend URL in the Render dashboard.

## Data sources

Temple details are compiled from Tamil Nadu HR&CE listings, and nearby hospitality details from Google Maps. Both were curated manually for academic, non-commercial use. The visual design was inspired by Incredible India and TripAdvisor.

<!-- Add screenshots here, for example: ![Home page](docs/screenshots/home.png) -->

## Author

**Durga Eswari R** – MCA, Bharathiar University, Coimbatore  
LinkedIn: https://linkedin.com/in/durga-eswari-r  
Project guide: Dr. S. Palanisamy, MCA., Ph.D.