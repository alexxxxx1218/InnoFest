# Aqyl Üy

A bilingual service for apartment residents and dispatchers in Kyzylorda. Residents can report an issue without sharing personal data, follow its status through a private link, and receive a shared status when a dispatcher merges duplicate reports.

## Features

- Kazakh-first resident flow with a Қазақша / Русский language switch.
- FastAPI + SQLite backend shared by resident and dispatcher screens.
- Unpredictable status-link tokens; dispatcher login protects status changes, category edits, and merging.
- Optional OpenAI-compatible classification and concise summaries. The backend reads `OPENAI_API_KEY`; when AI is unavailable, the bilingual keyword classifier keeps the service running and labels its result **Rules analysis / Ережелер бойынша талдау**.
- Similarity suggestions are limited to open reports from the same demo building and entrance. They need at least two shared issue signals; category alone never triggers a suggestion.
- Demo data is seeded once in a new database. The two water-leak reports in the live demo are intentionally left for the presenter to submit.

## Run locally

Requirements: Python 3.11+ and Node.js 20+.

### Windows PowerShell

```powershell
Copy-Item .env.example .env
# Edit .env and set DISPATCHER_PASSWORD and DISPATCHER_TOKEN_SECRET.

py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

In another PowerShell window:

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. The dispatcher screen is at <http://localhost:5173/dispatcher>. The resident status page is available at the unique link shown after submitting a report.

### macOS / Linux

```bash
cp .env.example .env
# Edit .env and set DISPATCHER_PASSWORD and DISPATCHER_TOKEN_SECRET.
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

The backend loads `.env` on startup. Keep `.env`, the SQLite database, and dispatcher credentials out of version control. The example file contains placeholders only.

## Live demo (under three minutes)

1. Open the resident page and submit `Екінші подъезде төбеден су тамып тұр` for building 12, entrance 2.
2. Keep the generated status link, then submit `На лестнице второго подъезда с потолка капает вода` for the same building and entrance.
3. Open `/dispatcher`, sign in with `DISPATCHER_PASSWORD`, select either report, and review the suggested pair. The two original messages and the reason are shown side by side.
4. Choose **Merge**, then change the shared incident status to **In progress**.
5. Open both resident links (or refresh them in another browser). Both show the same **In progress** status.
6. Submit the same leak report for building 18, then submit `Во втором подъезде не горит свет` for building 12. Neither should be offered as a duplicate of the water leak.

The sample requests already in the dispatcher queue use fictional addresses and do not replace either live-demo submission.

## Three-minute presentation (Қазақша)

**0:00–0:25 — Мәселе.** «Көпқабатты үйдегі ақау туралы көршілер әр тілде хабарлауы мүмкін. Бір оқиға бірнеше өтінім болып, диспетчерге қайталанып түседі. Aqyl Üy өтінімдерді қазақша да, орысша да қабылдап, тұрғын мен диспетчерге ортақ жұмыс кеңістігін береді».

**0:25–1:00 — Тұрғын.** «Мына жерде үйді, кіреберісті таңдап, мәселені өз тілімде жазамын. ЖСН, телефон немесе аты-жөн сұралмайды. Жіберген соң бірегей өтінім нөмірі мен мәртебені тексеретін жеке сілтеме беріледі».

**1:00–1:40 — Ұқсас өтінімдер.** «Екінші көрші сол ақауды орысша жазады. Диспетчер екі бастапқы мәтінді қатар көріп, неліктен ұқсас екенін оқиды. Жүйе алдымен үй мен кіреберіс бойынша ашық өтінімдерді ғана қарайды; ортақ санаттың өзі біріктіруге жеткіліксіз. Диспетчер біріктіруді өзі растайды».

**1:40–2:10 — Ортақ мәртебе.** «Диспетчер мәртебені “Жұмыс барысында” деп өзгертеді. Екі тұрғынның жеке сілтемесінде де ортақ мәртебе жаңарады. Үйі басқа немесе жарыққа қатысты өтінім су ағу оқиғасына қосылмайды».

**2:10–2:40 — AI және команда жасаған логика.** «Қосылған кезде дайын OpenAI моделі сервер арқылы мәтінді санаттап, қысқаша сипаттама береді; кілт браузерге шықпайды. Кілт болмаса, екі тілдегі сөздікке негізделген ережелер жұмыс істейді және нәтиже “Ережелер бойынша талдау” деп белгіленеді. Қауіпсіз мәртебе сілтемелерін, SQLite сақтауын, ұқсастық шарттарын және біріктіруді растауды командамыз жүзеге асырды».

**2:40–3:00 — Қорытынды.** «Aqyl Üy тұрғындарға өтінімнің жолын көруге, ал диспетчерге бірнеше хабарламаны бір оқиға ретінде реттеуге көмектеседі. Келесі қадам — Кызылордадағы нақты сервистермен және тұрғын үй ұйымдарымен пилот өткізу».

## Online deployment with persistent SQLite

Deploy the backend and frontend as separate services or containers. Configure the frontend build with `VITE_API_URL` pointing to the public backend URL. On the backend set:

- `DISPATCHER_PASSWORD` to a strong, unique dispatcher password.
- `DISPATCHER_TOKEN_SECRET` to a random secret of at least 32 bytes (for example, generate one with `python -c "import secrets; print(secrets.token_urlsafe(48))"`).
- `DATABASE_PATH` to a file on a **persistent mounted volume**, for example `/var/lib/aqyl-uy/aqyl_uy.sqlite3`.
- `CORS_ORIGINS` to the exact HTTPS frontend origin(s), comma-separated.
- Optionally, `OPENAI_API_KEY` and `OPENAI_MODEL` for model-based analysis.

Mount persistent writable storage at the directory containing `DATABASE_PATH`; an ephemeral container filesystem loses reports on restart. SQLite is intended for a single backend instance with a persistent local volume. Use HTTPS for both services. Keep dispatcher secrets in the hosting provider's secret manager, not in frontend build variables. Rotate `DISPATCHER_TOKEN_SECRET` to invalidate existing dispatcher sessions. Status tokens are generated independently with a cryptographically secure random generator.

This project has not been published online; there is no verified public demo URL.

## Verification

Run backend tests from the repository root:

```bash
python -m unittest discover -s backend/tests -v
```

Build the frontend:

```bash
cd frontend
npm run build
```

## Demo credentials and analysis

Set the dispatcher password yourself in `.env`; there is no committed default credential. Without `OPENAI_API_KEY`, reports continue to be accepted and analyzed by the bilingual rule-based classifier. The model-based classification and summary require a working key and API access.
