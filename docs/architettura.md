# Vanta — Documentazione tecnica

Approfondimento dell'architettura descritta nel [README](../README.md): dominio, pipeline video, playback, schema del watermark, analisi forense, sicurezza e osservabilità.

## Indice

1. [Topologia di messaggistica](#1-topologia-di-messaggistica)
2. [Dominio applicativo](#2-dominio-applicativo)
3. [Pipeline di ingestione video](#3-pipeline-di-ingestione-video)
4. [Distribuzione e playback](#4-distribuzione-e-playback)
5. [Schema del watermark](#5-schema-del-watermark)
6. [Analisi forense](#6-analisi-forense)
7. [Sicurezza e autenticazione](#7-sicurezza-e-autenticazione)
8. [Osservabilità](#8-osservabilità)
9. [Object storage su VPS](#9-object-storage-su-vps)

---

## 1. Topologia di messaggistica

| Exchange | Tipo | Uso |
|---|---|---|
| `commands` | direct | Comandi dall'API ai worker (`ingest.video`, `forensic.case`) |
| `events` | topic | Eventi dai worker all'API (`video.*`, `case.*`) |
| `dlx` | fanout | Dead-letter exchange per i messaggi oltre il limite di riconsegna |

| Coda | Consumer | Caratteristiche |
|---|---|---|
| `ingest` | worker `ingest` | quorum, `x-delivery-limit: 3`, DLX |
| `forensic` | worker `forensic` | quorum, `x-delivery-limit: 3`, DLX |
| `api.events` | API | binding su `video.*` e `case.*` |
| `dead-letter` | — | raccolta dei messaggi scartati |

La topologia è dichiarata in modo dichiarativo in [infra/rabbitmq/definitions.json](../infra/rabbitmq/definitions.json) e caricata all'avvio del broker.

---

## 2. Dominio applicativo

### Ruoli

| Ruolo | Permessi |
|---|---|
| `admin` | Gestione di tutti gli utenti e di tutti i corsi; creazione di docenti e amministratori. |
| `teacher` | Gestione dei propri corsi, lezioni, studenti e indagini forensi. |
| `student` | Iscrizione ai corsi tramite codice di invito e visione delle lezioni pubblicate. |

La registrazione pubblica crea esclusivamente account `student`. Docenti e amministratori sono creati da un amministratore.

### Corsi e iscrizioni

- Alla creazione, ogni corso riceve un **codice di invito** casuale, rigenerabile dalla scheda *Studenti*.
- Lo studente si iscrive inserendo il codice (*Corsi → Unisciti al corso*) oppure viene aggiunto dal docente tramite e-mail.
- **Visibilità**: i docenti vedono solo i propri corsi, gli studenti solo quelli a cui sono iscritti, gli amministratori tutti.
- **Rimozione soft**: lo studente rimosso perde immediatamente l'accesso, ma la riga di iscrizione (e quindi il suo codice watermark) viene conservata. Una fuga di contenuti avvenuta prima della rimozione resta attribuibile; in caso di reiscrizione lo studente riottiene lo stesso codice.

---

## 3. Pipeline di ingestione video

```mermaid
sequenceDiagram
    autonumber
    participant T as Docente
    participant API as FastAPI
    participant S3 as SeaweedFS
    participant MQ as RabbitMQ
    participant W as Worker ingest
    participant M as Modal (T4)

    T->>API: POST upload video
    API->>S3: raw/<id>.mp4
    API->>MQ: ingest.video
    MQ->>W: consegna
    W->>M: ingest.remote_gen(video_id, raw_key, tag)
    M->>S3: download raw
    M->>M: probe, embed A/B su GPU, packaging
    M->>S3: hls/<id>/720p/<k>_A.ts, <k>_B.ts, manifest.json
    M-->>W: progresso (download, probe, embed i/N, package, upload i/N)
    W->>MQ: video.progress / video.ready / video.failed
    MQ->>API: api.events
    API->>API: aggiornamento riga videos
```

1. **Upload.** L'API trasferisce il file in streaming nel bucket come `raw/<videoId><ext>`, elimina il file temporaneo e pubblica `ingest.video`.
2. **Orchestrazione.** Il worker invoca la funzione Modal `ingest` e converte ogni aggiornamento di avanzamento in un evento `video.progress`. Misura inoltre la durata di ciascuna fase; i tempi sono salvati nel report del video e l'API espone `processingSeconds`.
3. **Elaborazione.** Modal scarica il video, utilizza il Volume `vanta-jobs` come area di lavoro condivisa tra container CPU e GPU, distribuisce i segmenti su un massimo di 4 GPU T4 in un'unica ondata e scrive `hls/<id>/manifest.json` per ultimo. **Idempotenza**: se il job viene riconsegnato e il manifest esiste già, il risultato viene restituito senza rielaborazione. Ogni esecuzione usa una propria cartella di lavoro (`<videoId>-<id casuale>`), quindi due esecuzioni contemporanee dello stesso video non cancellano né sovrascrivono i file l'una dell'altra: entrambe caricano gli stessi segmenti negli stessi percorsi.
4. **Gestione errori.** Qualsiasi errore (app Modal non deployata, video illeggibile, ecc.) produce `video.failed` con il messaggio di errore: la lezione non resta mai bloccata in `processing`.
5. **Aggiornamento di stato.** L'API consuma gli eventi e aggiorna la tabella `videos`; la pagina del corso esegue polling ogni 1,5 s durante l'elaborazione. Gli studenti vedono soltanto i video in stato `ready`.

---

## 4. Distribuzione e playback

### Gateway HLS

Tutti gli utenti ricevono la stessa playlist (`/api/videos/<id>/720p.m3u8`) e gli stessi URL di segmento (`/api/media/<id>/720p/<k>.ts`). Per ogni richiesta l'API:

1. verifica il cookie di sessione e l'autorizzazione (gestore del corso o studente iscritto);
2. seleziona `hls/<id>/720p/<k>_A.ts` oppure `<k>_B.ts` in base al bit `k mod 16` del codice dello spettatore;
3. trasmette il segmento da S3 con `Cache-Control: private`, poiché lo stesso URL restituisce byte diversi per utenti diversi.

Il client non è in grado di sapere quale variante abbia ricevuto. Il controllo di accesso e il codice sono mantenuti in una cache in memoria per 60 s per coppia (utente, video), così la maggior parte delle richieste di segmento non richiede query al database.

### Assegnazione dei codici

- Il codice di uno studente deriva da `enrollments.code_index`, univoco per corso, assegnato da un contatore (`courses.next_code_index`) e mai riutilizzato.
- Anche docenti e amministratori ricevono un codice alla prima visione di un video del corso, con una propria riga in `enrollments` presa dallo stesso contatore: ogni persona che abbia mai riprodotto il corso ha un codice distinto. Quella riga contiene solo il codice: l'accesso dello staff deriva dalla gestione del corso, e l'elenco iscritti e il conteggio studenti mostrano solo gli studenti (`users.role`).
- Ogni visione è registrata in `video_views` (video, utente, primo accesso), base per la successiva rosa dei sospetti.
- Con `DEMO_HUD=true` il player mostra il codice A/B dello spettatore evidenziando il segmento corrente (`WatermarkHud.tsx`); con il flag disattivato la rotta restituisce 404.

### Codice di sessione visibile

Il watermark invisibile sopravvive a download e registrazioni dello schermo, ma non a una ripresa con fotocamera. Per coprire questo scenario il player sovrappone un codice visibile:

| Meccanismo | Implementazione |
|---|---|
| **Codice per sessione** | `POST /api/videos/<id>/sessions` genera un codice casuale di 7 caratteri (es. `K7Q-M4XP`) salvato in `viewing_sessions`. Il codice è opaco: solo lo staff del corso può risolverlo tramite *Cerca un codice a schermo* (`GET /api/viewing-sessions/<code>`). |
| **Rendering nel frame** | L'elemento `<video>` è nascosto; un canvas disegna frame e codice negli stessi pixel (`useCodeCanvas.ts`). Il codice fa parte del sigillo del player e si sposta in un angolo diverso ogni 3–5 minuti. |
| **Tamper guard** | Ogni secondo, e a ogni modifica di stile, `useTamperGuard.ts` verifica integrità e visibilità del canvas, assenza di overlay all'interno del player, disattivazione del picture-in-picture e integrità delle funzioni di disegno. In caso di anomalia la riproduzione si interrompe e l'evento viene segnalato (`POST /api/viewing-sessions/<code>/tampering`) e registrato nei log come `possible tampering`. |

Il codice visibile è un deterrente, non un vincolo crittografico: chi controlla il browser può disattivarlo. Il modello di minaccia lo accetta, poiché una copia scaricata conserva comunque il watermark invisibile.

---

## 5. Schema del watermark

Il watermark è composto da due livelli: un **payload** invisibile in ogni segmento e un **codice personale** che determina quale variante di ciascun segmento riceve ogni spettatore.

### 5.1 Payload di segmento — 16 bit (`core/payload.py`)

```
| position (4) | tag (4) | crc (3) | variant (5) |
```

| Campo | Bit | Significato |
|---|---|---|
| `position` | 4 | Indice del segmento `k mod 16`: quale bit del codice è trasportato dal segmento |
| `tag` | 4 | Identificativo del video (`int(video_id[:2], 16) mod 16`), restringe la ricerca all'upload corretto |
| `crc` | 3 | CRC-3 (x³+x+1) di posizione e tag: le letture corrotte vengono scartate |
| `variant` | 5 | `00000` nella copia A, `11111` nella copia B, decodificato a maggioranza |

- Ogni segmento da 2 s è codificato due volte (A e B), che differiscono solo nel campo `variant`.
- VideoSeal trasporta 256 bit per frame: i 16 bit sono ripetuti 16 volte e il rilevatore ne calcola la media. AudioSeal trasporta gli stessi 16 bit nella traccia audio.
- Poiché ogni segmento dichiara la propria posizione, il rilevatore non richiede che la registrazione parta dall'inizio né che sia a velocità normale: stima il clock di riproduzione dalle posizioni lette (`core/clock.py`).

| Parametro (`core/config.py`) | Valore |
|---|---|
| Durata segmento | 2 s |
| Robustezza video (residuo VideoSeal) | PSNR ≈ 42 dB |
| Robustezza audio (AudioSeal) | SNR ≈ 23 dB |
| Campionamento in rilevazione | 6 fps, finestre da 0,5 s, frame 960×540 |

### 5.2 Codice personale — 16 bit (`services/api/codebook.py`)

- Il bit `k mod 16` determina se lo spettatore riceve il segmento `k` come A (0) o B (1). Il pattern si ripete ogni **32 s**: una registrazione di almeno 32 s rivela tutti i bit.
- La tabella dei codici è un **lexicode a 16 bit con distanza di Hamming minima 6** (128 parole): due codici qualsiasi differiscono in almeno 6 segmenti su 16.
- La parola 0 (tutta A) non viene mai assegnata: **ogni corso supporta fino a 127 persone** tra studenti e staff che hanno riprodotto i contenuti.
- La tabella è permutata per corso con HMAC-SHA256(`WATERMARK_SEED`, id corso): senza il segreto non è possibile associare un codice a una persona.

Aumentare la capienza richiede codici più lunghi, con il conseguente aumento della durata minima di registrazione necessaria.

---

## 6. Analisi forense

```mermaid
sequenceDiagram
    autonumber
    participant T as Docente
    participant API as FastAPI
    participant MQ as RabbitMQ
    participant F as Worker forensic
    participant M as Modal Forensic (T4)

    T->>API: POST /courses/<id>/cases (registrazione)
    API->>API: leaks/<caseId>.mp4 su S3, riga cases (queued)
    API->>MQ: forensic.case {case_id, leak_key}
    MQ->>F: consegna
    F->>M: Forensic().analyse(case_id, leak_key)
    M->>M: rilevamento finestre video+audio, voto tag, fit del clock, LLR per posizione
    M-->>F: evidenza {tag, llr[16], observed, clock}
    F->>MQ: case.done / case.failed
    MQ->>API: api.events
    API->>API: rosa dei candidati, scoring, verdetto
```

**Modal misura, l'API decide.** Il servizio GPU non ha accesso a utenti, iscrizioni o codici: restituisce esclusivamente misure. L'attribuzione avviene nell'API, l'unico componente che detiene `WATERMARK_SEED`.

1. **Apertura del caso.** Il docente carica la registrazione nella scheda *Indagine* del corso. L'API la salva come `leaks/<caseId><ext>`, crea il caso e pubblica `forensic.case`. Se nessun video del corso è mai stato visto, la richiesta è rifiutata con 400.
2. **Rilevamento.** Su GPU T4 il watermark viene letto in finestre brevi; il sistema vota il tag del video, stima il clock di riproduzione (gestendo tagli e accelerazioni) e somma l'evidenza A/B per posizione (`core/attribute.py`). Se nessun tag emerge rispetto al caso, l'esito è `INCONCLUSIVE` con motivazione, non un errore.
3. **Rosa dei candidati.** L'API seleziona i video del corso con il tag rilevato e le persone con un codice nel corso che li hanno visti (`video_views`). Il tag restringe la rosa; i codici determinano l'attribuzione.
4. **Regola di decisione** (`services/api/verdict.py`). Una persona è identificata (`IDENTIFIED`) solo se **tutte** le condizioni sono soddisfatte:

| Condizione | Soglia |
|---|---|
| Probabilità a posteriori del miglior candidato | ≥ 0,95 |
| Posizioni osservate in cui miglior candidato e secondo differiscono (`K_MIN`) | ≥ 3 |
| Corrispondenza assoluta con la lettura A/B delle posizioni osservate (`MIN_MATCH`) | ≥ 80% (13 su 16) |

L'ultima condizione è assoluta: impedisce di attribuire una registrazione proveniente da un altro corso (con lo stesso tag) alla persona che "sbaglia di meno". In tutti gli altri casi l'esito è `INCONCLUSIVE` e viene mostrata solo la rosa. Il verdetto conserva i titoli dei video corrispondenti e la data della prima visione da parte della persona identificata.

---

## 7. Sicurezza e autenticazione

### Flusso di autenticazione

1. `POST /login` verifica la password rispetto all'hash **bcrypt** in PostgreSQL e firma un **JWT** con validità di un'ora.
2. Il token è impostato in un cookie `vanta_session` **`httpOnly`, `SameSite=Lax`**: non è mai accessibile dal JavaScript della pagina.
3. Il browser invia il cookie a ogni richiesta same-origin; nginx (produzione) e il proxy Vite (sviluppo) mantengono l'API sullo stesso origin, senza necessità di configurare CORS.
4. All'avvio la SPA invoca `GET /me` per ripristinare la sessione; `POST /logout` invalida il cookie.
5. `current_user` (`services/api/auth.py`) verifica firma e scadenza; `require_role(...)` verifica il ruolo. **L'autorizzazione è applicata esclusivamente lato server**; l'interfaccia nasconde le funzioni non consentite solo per usabilità (`nav.ts`, `RoleRoute`). Una risposta 401 chiude la sessione nel client.

### Controlli di sicurezza

| Area | Controllo |
|---|---|
| Credenziali | Hash bcrypt, nessuna password in chiaro nei log |
| Sessione | JWT firmato, cookie `httpOnly` + `SameSite=Lax`, scadenza 1 h |
| Autorizzazione | RBAC su ogni endpoint, coperto da test automatici per ciascun ruolo |
| Segreti di watermark | `WATERMARK_SEED` noto solo all'API; Modal non riceve dati personali |
| Media | Accesso ai segmenti autorizzato per richiesta; `Cache-Control: private` |
| Storage | Richieste S3 firmate SigV4, TLS terminato da Caddy sul VPS |
| Audit | Registro di accessi, rifiuti e modifiche con `user_id` (mai nome o e-mail) |

---

## 8. Osservabilità

| Livello | Componente | Configurazione |
|---|---|---|
| Emissione | stdout dei container, JSON lines (`logs.py`) | campi `level`, `logger`, `msg`, `video_id`, `case_id`, `type`, `timings` |
| Raccolta | Grafana Alloy | [infra/alloy/config.alloy](../infra/alloy/config.alloy): etichetta ogni riga con il servizio Compose |
| Storage | Grafana Loki | [infra/loki/config.yaml](../infra/loki/config.yaml): retention 7 giorni |
| Visualizzazione | Grafana | [infra/grafana/](../infra/grafana/): dashboard "Vanta Learn" provisionata |

La dashboard riporta: volume di log per servizio, errori e warning, messaggi RabbitMQ per tipo, risposte API per status code, tempi di upload e di indagine, verdetti, audit trail e dettaglio delle letture forensi. Ogni messaggio pubblicato o consumato è registrato con il relativo `video_id` o `case_id`, consentendo il tracciamento end-to-end di un upload o di un'indagine attraverso API, broker e worker.

### Categorie di eventi registrati

| Categoria | Contenuto |
|---|---|
| **Audit** (`logger="audit"`) | Login (falliti come warning), registrazioni, modifiche a profili, account, corsi, codici di invito, iscrizioni, video e casi; prima visione di ogni lezione; rifiuti (accesso negato, token non valido, studente rimosso, codice errato, corso pieno). |
| **Job** | Ogni fase di upload e indagine. `video ready`: segmenti, durata, parametri di watermark, riuso in caso di riconsegna. `case analysed`: finestre valide, voto del tag. `case decided`: verdetto con tutte le grandezze su cui si basa. |
| **Errori** | Job falliti, eccezioni non gestite (metodo, path, traceback), file non eliminati. |

Livelli: `INFO` per cambi di stato, `WARNING` per rifiuti o fallimenti rilevanti, `ERROR` per bug o dipendenze non disponibili.

Esempi di query LogQL:

```logql
{service=~"api|ingest"} | json | video_id="<id>"
{service="api"} | json | logger="audit" | user_id="<id>"
{service=~"forensic|api"} | json | case_id="<id>"
```

---

## 9. Object storage su VPS

Modal opera in cloud, quindi il bucket deve essere esposto su Internet. Sul VPS SeaweedFS è eseguito accanto al reverse proxy Caddy condiviso, che lo pubblica su `https://s3.vantaseal.it` tramite la rete Docker `edge`. La porta S3 non è pubblicata direttamente; la UI del filer è raggiungibile solo via tunnel SSH (`ssh -L 8888:127.0.0.1:8888 debian@<vps>`). File: [infra/vps/](../infra/vps/).

1. **DNS**: record `A` `s3` verso il VPS (senza proxy Cloudflare, per l'emissione del certificato).
2. **Configurazione**: copiare `infra/vps/` in `~/vanta-storage` e sostituire `CHANGE_ME_KEY` / `CHANGE_ME_SECRET` in `s3.json` (`openssl rand -hex 20`). I valori reali restano solo sul VPS.
3. **Avvio**: `docker compose up -d`, quindi creazione del bucket come sopra.
4. **Edge**: `cp vantaseal.caddy ~/edge/sites/`, validazione (`caddy validate`) e reload (`caddy reload`). Una configurazione non valida viene rifiutata senza impatto sugli altri siti.
