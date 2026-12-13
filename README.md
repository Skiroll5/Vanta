# Vanta

**Piattaforma di e-learning con watermarking forense per la protezione dei contenuti video.**

Vanta Learn distribuisce lezioni in streaming HLS in cui ogni spettatore riceve una sequenza di segmenti marcati in modo univoco e invisibile. Se una registrazione viene diffusa senza autorizzazione, il sistema ne estrae il watermark e risale all'account da cui proviene, con un verdetto probabilistico e verificabile.

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.166-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![RabbitMQ](https://img.shields.io/badge/RabbitMQ-4-FF6600?logo=rabbitmq&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_Compose-2496ED?logo=docker&logoColor=white)
![Modal](https://img.shields.io/badge/Modal-GPU_T4-7FEE64)
![Grafana](https://img.shields.io/badge/Grafana-13-F46800?logo=grafana&logoColor=white)

## Funzionalità

- **Gestione didattica** — corsi, codici di invito e iscrizioni con RBAC (`admin`, `teacher`, `student`).
- **Ingestione su GPU** — ogni video è segmentato e marcato in due varianti (A/B) su GPU NVIDIA T4 tramite Modal.
- **Streaming personalizzato** — l'API, come gateway HLS, sceglie per ogni segmento la variante A o B in base al codice personale dello spettatore.
- **Watermark visibile** — codice di sessione disegnato nel canvas del player, con rilevamento delle manomissioni.
- **Analisi forense** — da una registrazione trapelata il sistema stima il codice dello spettatore e lo attribuisce solo oltre soglie statistiche conservative.
- **Audit e osservabilità** — log JSON strutturati, audit trail e dashboard Grafana preconfigurata.

## Stack tecnologico

| Livello                  | Tecnologie                                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| **Frontend**             | React 19, TypeScript 7, Vite 8, React Router 8, Tailwind CSS 4, shadcn/ui, hls.js, nginx             |
| **Backend API**          | Python 3.12, FastAPI, SQLAlchemy 2 (async) + asyncpg, Alembic, PyJWT, bcrypt, aio-pika, boto3, NumPy |
| **Elaborazione video**   | Modal (GPU NVIDIA T4), Meta VideoSeal e AudioSeal, PyTorch, FFmpeg (H.264 / AAC, HLS MPEG-TS)        |
| **Dati e messaggistica** | PostgreSQL 17, RabbitMQ 4 (code quorum, dead-letter exchange), SeaweedFS (API S3)                    |
| **Infrastruttura**       | Docker Compose, Caddy (TLS sul VPS)                                                                  |
| **Osservabilità**        | Grafana 13, Loki, Alloy                                                                              |
| **Qualità**              | pytest, Ruff, Oxlint, uv                                                                             |

## Architettura

```mermaid
flowchart LR
    B[Browser<br/>React + hls.js] -- HTTPS --> N[nginx]
    N -- /api --> A[FastAPI]
    A <--> P[(PostgreSQL)]
    A <--> S[(SeaweedFS S3)]
    A <-- comandi / eventi --> R{{RabbitMQ}}
    R <--> I[Worker ingest]
    R <--> F[Worker forensic]
    I -- remote_gen --> M1[Modal: embedding GPU]
    F -- remote_gen --> M2[Modal: rilevamento GPU]
    M1 <--> S
    M2 <--> S
```

**Principi di progettazione**

- **Modal misura, l'API decide.** Il motore GPU non conosce utenti né codici: solo l'API, che custodisce il segreto `WATERMARK_SEED`, può attribuire una fuga di contenuti.
- **Worker stateless.** I worker sono bridge tra RabbitMQ e Modal; lo stato risiede in PostgreSQL e nello storage S3.
- **Messaggistica affidabile.** Code quorum con limite di riconsegna, dead-letter exchange e job idempotenti.
- **Fail-safe sul verdetto.** In caso di dubbio l'esito è `INCONCLUSIVE`: meglio non nominare nessuno che accusare la persona sbagliata.

## Struttura del repository

```
vanta/
├── web/              SPA React (servita da nginx)
├── services/api/     API FastAPI: auth, corsi, upload, playback, casi forensi, migrazioni Alembic
├── worker/           Bridge RabbitMQ ↔ Modal (ingest, forensic)
├── modal_app/        Applicazione Modal: embedding e rilevamento su GPU
├── core/             Libreria di watermarking (payload, embed, detect, clock, HLS)
├── infra/            Configurazione di RabbitMQ, SeaweedFS, Loki, Alloy, Grafana e VPS
└── docker-compose.yml
```

## Avvio rapido

**Prerequisiti:** Docker Desktop, [uv](https://docs.astral.sh/uv/) (CLI Modal), un account Modal, Node.js ≥ 24 (solo per lo sviluppo frontend).

```powershell
Copy-Item services/api/.env.example services/api/.env
Copy-Item web/.env.example web/.env
Copy-Item worker/.env.example worker/.env
```

In `services/api/.env` impostare `JWT_SECRET` e `WATERMARK_SEED` con due stringhe casuali diverse (`python -c "import secrets; print(secrets.token_hex(32))"`). Poi:

```powershell
docker compose up -d --build
docker compose exec api python seed.py
echo "s3.bucket.create -name vanta" | docker compose exec -T seaweedfs weed shell
```

Deploy dell'applicazione Modal (la prima volta e dopo ogni modifica a `modal_app/` o `core/`):

```powershell
modal token set
modal secret create vanta-s3 S3_ENDPOINT=https://s3.vantaseal.it S3_ACCESS_KEY=... S3_SECRET_KEY=... S3_BUCKET=vanta
start.cmd deploy
```

Modal deve raggiungere il bucket da Internet, quindi API e Modal puntano allo stesso storage sul VPS (configurazione in [infra/vps/](infra/vps/)).

| Servizio            | Endpoint                   |
| ------------------- | -------------------------- |
| Applicazione web    | http://localhost:5173      |
| API / Swagger UI    | http://localhost:3001/docs |
| Grafana             | http://localhost:3000      |
| RabbitMQ Management | http://localhost:15672     |
| pgAdmin             | http://localhost:5050      |

**Account di sviluppo** (solo locale, password `password`): `admin@vanta.local`, `teacher@vanta.local`, `student1@vanta.local`, `student2@vanta.local`.

## Comandi principali

| Comando                                      | Descrizione                                              |
| -------------------------------------------- | -------------------------------------------------------- |
| `docker compose up -d --build`               | Avvio con rebuild incrementale                           |
| `docker compose logs -f api ingest forensic` | Log applicativi                                          |
| `docker compose down`                        | Arresto (i volumi persistono)                            |
| `uv run pytest` (in `services/api`)          | Test RBAC e della logica di watermark                    |
| `uv run ruff check .` (in `services/api`)    | Lint backend                                             |
| `npx tsc -b` / `npm run lint` (in `web`)     | Type check e lint frontend                               |
| `npm run dev` (in `web`)                     | Frontend con hot reload (dopo `docker compose stop web`) |
| `.\scripts\record-leak.ps1`                  | Simula una registrazione trapelata da analizzare         |

## Limitazioni

Limiti intrinseci del sistema, che derivano dalle scelte sullo schema del watermark e sulla distribuzione:

- **Capienza**: al massimo 127 persone per corso, tra studenti e staff che hanno riprodotto le lezioni (codici a 16 bit con distanza minima 6). Corsi più grandi richiedono codici più lunghi.
- **Durata minima della registrazione**: il codice si ripete ogni 32 s (16 segmenti da 2 s). Una registrazione più breve mostra solo una parte dei bit, e spesso l'esito è `INCONCLUSIVE`.
- **Ripresa con fotocamera**: il watermark invisibile sopravvive a download e registrazioni dello schermo, ma non a uno smartphone che riprende lo schermo. Per questo caso c'è solo il codice visibile nel player.
- **Codice visibile rimovibile**: è disegnato dal browser, quindi chi controlla il browser può disattivarlo; la manomissione viene però rilevata e registrata.
- **Collusione**: lo schema non è progettato contro più account che combinano i propri segmenti. Il codice risultante è un misto, e l'attribuzione non è garantita.
- **Formato**: una sola qualità (720p, senza bitrate adattivo) e video caricati fino a 1 GB. Ogni segmento è salvato in due varianti, quindi lo spazio occupato è doppio.

## Dichiarazione sull'uso dell'IA

Si dichiara che per la realizzazione del presente progetto software ci si è avvalsi dell'ausilio dei seguenti strumenti di Intelligenza Artificiale Generativa:

- **Claude Opus**: utilizzato per il supporto alla scrittura e al refactoring del codice e definizione dell'architettura dell'applicazione.
- **Gemini 4 Neon**: utilizzato come supporto per attività di brainstorming architetturale e per la generazione del design e la realizzazione della presentazione del progetto.

L'architettura del software, la logica di business e l'idea progettuale del sistema di watermarking forense A/B con playlist HLS condivisa rimangono interamente frutto dell'elaborazione originale dell'autore.

L'autore dichiara di aver effettuato personalmente la verifica funzionale e di sicurezza del codice generato, assumendosi la piena e personale responsabilità del progetto presentato.
