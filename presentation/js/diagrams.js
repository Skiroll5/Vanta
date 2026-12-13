/* ==========================================================================
   Vanta Learn · Diagrammi vettoriali SVG (Italiano)
   ========================================================================== */

(() => {
  const C = {
    ink: '#111322',
    ink2: '#2d324c',
    muted: '#5a617a',
    faint: '#848ca6',
    surface: '#ffffff',
    subtle: '#f1f3f9',
    line: '#cbd2e3',
    lineDark: '#64748b',
    indigo: '#4f46e5',
    indigoSoft: '#eef0ff',
    indigoBorder: '#a5b4fc',
    teal: '#0d8a7e',
    tealSoft: '#e6f7f5',
    tealBorder: '#7dd3ca',
    amber: '#c26d0a',
    amberSoft: '#fff8eb',
    amberBorder: '#f6c978',
  }

  const SANS = 'Inter, Segoe UI, system-ui, sans-serif'
  const MONO = 'JetBrains Mono, Consolas, monospace'

  // Render A/B cell strips anywhere [data-ab-code] is used
  document.querySelectorAll('[data-ab-code]').forEach((el) => {
    const code = el.dataset.abCode || ''
    el.innerHTML = [...code]
      .map((ch) => `<span class="${ch === 'B' ? 'b' : 'a'}">${ch}</span>`)
      .join('')
  })

  // ========================================================================
  // 1. DIAGRAMMA DEI CASI D'USO UML (Slide 04)
  // ========================================================================
  ;(function renderUML() {
    const el = document.getElementById('svg-uml')
    if (!el) return

    const useCase = (cx, cy, rx, ry, label, accent) => {
      const fill =
        accent === 'indigo'
          ? C.indigoSoft
          : accent === 'teal'
            ? C.tealSoft
            : C.surface
      const stroke =
        accent === 'indigo'
          ? C.indigo
          : accent === 'teal'
            ? C.teal
            : C.lineDark
      const textFill =
        accent === 'indigo'
          ? '#312e81'
          : accent === 'teal'
            ? '#0a5c55'
            : C.ink
      return `
        <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="1.7"/>
        <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="${SANS}" font-size="16" font-weight="600" fill="${textFill}">${label}</text>
      `
    }

    let s = `
      <defs>
        <marker id="uml-gen" viewBox="0 0 14 14" refX="12" refY="7" markerWidth="14" markerHeight="14" orient="auto">
          <path d="M1 1 L13 7 L1 13 Z" fill="${C.surface}" stroke="${C.ink2}" stroke-width="1.7"/>
        </marker>
        <marker id="uml-inc" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" orient="auto">
          <path d="M1 1.5 L9 5 L1 8.5" fill="none" stroke="${C.indigo}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        </marker>
        <g id="uml-actor">
          <circle cx="0" cy="-28" r="12" fill="${C.surface}" stroke="${C.ink}" stroke-width="2.2"/>
          <path d="M0 -16 V13 M-20 -5 H20 M0 13 L-15 36 M0 13 L15 36" stroke="${C.ink}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        </g>
        <g id="uml-sys-actor">
          <rect x="-42" y="-28" width="84" height="50" rx="11" fill="${C.tealSoft}" stroke="${C.teal}" stroke-width="1.9"/>
          <path d="M-16 -10 H16 M-16 -2 H16 M-16 6 H6" stroke="${C.teal}" stroke-width="2.4" stroke-linecap="round"/>
        </g>
      </defs>

      <!-- Confine del sistema -->
      <rect x="220" y="12" width="876" height="526" rx="18" fill="#fbfcff" stroke="${C.line}" stroke-width="1.8"/>
      <rect x="242" y="26" width="144" height="28" rx="6" fill="${C.indigoSoft}" stroke="${C.indigoBorder}" stroke-width="1"/>
      <text x="314" y="45" text-anchor="middle" font-family="${MONO}" font-size="12" font-weight="700" fill="${C.indigo}" letter-spacing="0.08em">VANTA LEARN</text>

      <!-- Attori umani (sinistra) -->
      <use href="#uml-actor" x="104" y="106"/>
      <text x="104" y="164" text-anchor="middle" font-family="${SANS}" font-size="18" font-weight="700" fill="${C.ink}">Studente</text>

      <use href="#uml-actor" x="104" y="294"/>
      <text x="104" y="352" text-anchor="middle" font-family="${SANS}" font-size="18" font-weight="700" fill="${C.ink}">Docente</text>

      <use href="#uml-actor" x="104" y="468"/>
      <text x="104" y="526" text-anchor="middle" font-family="${SANS}" font-size="18" font-weight="700" fill="${C.ink}">Admin</text>

      <!-- Generalizzazione: Admin è un Docente -->
      <path d="M104 422 V366" stroke="${C.ink2}" stroke-width="1.9" marker-end="url(#uml-gen)"/>
      <text x="90" y="399" text-anchor="end" font-family="${MONO}" font-size="12" font-weight="600" fill="${C.muted}">eredita</text>

      <!-- Attore di sistema (destra) -->
      <use href="#uml-sys-actor" x="1210" y="294"/>
      <text x="1210" y="344" text-anchor="middle" font-family="${SANS}" font-size="18" font-weight="700" fill="${C.ink}">Modal GPU</text>
      <text x="1210" y="364" text-anchor="middle" font-family="${MONO}" font-size="12" fill="${C.teal}">«sistema esterno»</text>

      <!-- Associazioni -->
      <g stroke="${C.lineDark}" stroke-width="1.6" fill="none">
        <!-- Studente -->
        <path d="M134 94 L286 84"/>
        <path d="M134 106 L286 154"/>
        <!-- Docente -->
        <path d="M134 282 L286 232"/>
        <path d="M134 292 L286 300"/>
        <path d="M134 302 L286 370"/>
        <path d="M134 312 L286 438"/>
        <!-- Admin -->
        <path d="M134 476 L286 502"/>
        <!-- Modal GPU -->
        <path d="M1166 286 L1056 300"/>
        <path d="M1166 306 L1056 370"/>
      </g>

      <!-- Relazioni «include» -->
      <g stroke="${C.indigo}" stroke-width="1.6" stroke-dasharray="6 4" fill="none" marker-end="url(#uml-inc)">
        <path d="M626 154 H742"/>
        <path d="M626 300 H742"/>
        <path d="M626 370 H742"/>
        <path d="M898 400 V438"/>
      </g>
      <g font-family="${MONO}" font-size="12" font-weight="600" fill="${C.indigo}" text-anchor="middle">
        <text x="684" y="145">«include»</text>
        <text x="684" y="291">«include»</text>
        <text x="684" y="361">«include»</text>
        <text x="944" y="424">«include»</text>
      </g>

      <!-- Casi d'uso principali -->
      ${useCase(456, 84, 168, 27, 'Iscriversi con codice invito')}
      ${useCase(456, 154, 168, 27, 'Guardare lezione protetta')}
      ${useCase(456, 232, 168, 27, 'Gestire corsi e iscritti')}
      ${useCase(456, 300, 168, 27, 'Caricare una lezione')}
      ${useCase(456, 370, 168, 27, "Aprire un'indagine forense")}
      ${useCase(456, 438, 168, 27, 'Cercare codice a schermo')}
      ${useCase(456, 502, 168, 26, 'Gestire utenti e ruoli', 'indigo')}

      <!-- Casi d'uso interni inclusi -->
      ${useCase(898, 154, 154, 29, 'Servire lo stream HLS A/B', 'indigo')}
      ${useCase(898, 300, 154, 29, 'Marcare A/B su 4× T4', 'teal')}
      ${useCase(898, 370, 154, 29, 'Estrarre il watermark su GPU', 'teal')}
      ${useCase(898, 468, 154, 29, 'Calcolare verdetto sicuro', 'indigo')}
    `
    el.innerHTML = s
  })()

  // ========================================================================
  // 2. DIAGRAMMA DI SEQUENZA ASINCRONA (Slide 08 · Upload e Ingestione)
  // ========================================================================
  ;(function renderSequence() {
    const el = document.getElementById('svg-seq')
    if (!el) return

    const lanes = [
      ['Browser', 110, C.ink],
      ['FastAPI', 360, C.indigo],
      ['Postgres · S3', 630, C.ink],
      ['RabbitMQ', 890, C.amber],
      ['Worker', 1130, C.ink],
      ['Modal (4× T4)', 1380, C.teal],
    ]
    const X = Object.fromEntries(lanes.map(([n, x]) => [n, x]))

    let s = `
      <defs>
        <marker id="sq-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto">
          <path d="M0 1 L10 5 L0 9 Z" fill="${C.ink2}"/>
        </marker>
        <marker id="sq-ind" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto">
          <path d="M0 1 L10 5 L0 9 Z" fill="${C.indigo}"/>
        </marker>
        <marker id="sq-teal" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto">
          <path d="M0 1 L10 5 L0 9 Z" fill="${C.teal}"/>
        </marker>
      </defs>

      <!-- Fascia asincrona -->
      <rect x="760" y="218" width="712" height="236" rx="14" fill="#f3f6ff" stroke="${C.indigoBorder}" stroke-dasharray="5 4"/>
      <text x="1454" y="242" text-anchor="end" font-family="${MONO}" font-size="12" font-weight="700" fill="${C.indigo}" letter-spacing="0.08em">ELABORAZIONE ASINCRONA IN BACKGROUND</text>
    `

    lanes.forEach(([name, x, col]) => {
      s += `
        <rect x="${x - 82}" y="8" width="164" height="42" rx="9" fill="${C.surface}" stroke="${col === C.ink ? C.line : col}" stroke-width="1.8"/>
        <text x="${x}" y="35" text-anchor="middle" font-family="${SANS}" font-size="16" font-weight="700" fill="${col}">${name}</text>
        <line x1="${x}" y1="50" x2="${x}" y2="524" stroke="${C.line}" stroke-width="1.6" stroke-dasharray="4 5"/>
      `
    })

    let step = 0
    const arrow = (from, to, y, text, style = 'base') => {
      step++
      const x1 = X[from]
      const x2 = X[to]
      const dir = x2 > x1 ? 1 : -1
      const stroke =
        style === 'indigo'
          ? C.indigo
          : style === 'teal'
            ? C.teal
            : C.ink2
      const marker =
        style === 'indigo'
          ? 'sq-ind'
          : style === 'teal'
            ? 'sq-teal'
            : 'sq-arr'
      const dash = style === 'dash' || style === 'teal-dash' ? 'stroke-dasharray="6 4"' : ''
      const tx = (x1 + x2) / 2
      return `
        <path d="M${x1 + dir * 4} ${y} H${x2 - dir * 6}" stroke="${stroke}" stroke-width="2" ${dash} marker-end="url(#${marker})"/>
        <rect x="${tx - 128}" y="${y - 25}" width="256" height="20" rx="5" fill="${C.surface}" opacity="0.94"/>
        <text x="${tx}" y="${y - 10}" text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="600" fill="${C.ink}">
          <tspan font-family="${MONO}" font-size="12" fill="${C.faint}">${String(step).padStart(2, '0')} </tspan>${text}
        </text>
      `
    }

    s += arrow('Browser', 'FastAPI', 96, 'POST /videos (MP4)')
    s += arrow('FastAPI', 'Postgres · S3', 136, 'Salva originale su S3 e riga DB')
    s += arrow('FastAPI', 'RabbitMQ', 176, 'Pubblica ingest.video', 'indigo')
    s += arrow('FastAPI', 'Browser', 216, '201 Created (immediata)', 'dash')
    s += arrow('RabbitMQ', 'Worker', 274, 'Consegna job dalla coda', 'indigo')
    s += arrow('Worker', 'Modal (4× T4)', 316, 'Avvia marcatura su GPU', 'teal')
    s += `
      <rect x="${X['Modal (4× T4)'] - 8}" y="328" width="16" height="54" rx="4" fill="${C.teal}"/>
      <rect x="${X['Modal (4× T4)'] - 278}" y="336" width="258" height="38" rx="8" fill="${C.tealSoft}" stroke="${C.tealBorder}" stroke-width="1.4"/>
      <text x="${X['Modal (4× T4)'] - 149}" y="360" text-anchor="middle" font-family="${MONO}" font-size="12.5" font-weight="600" fill="#0a5c55">Marca A e B → scrive HLS su S3</text>
    `
    s += arrow('Modal (4× T4)', 'Worker', 406, 'Avanzamento + manifest', 'teal-dash')
    s += arrow('Worker', 'RabbitMQ', 440, 'Emette video.progress / ready', 'indigo')
    s += arrow('RabbitMQ', 'FastAPI', 478, 'Aggiorna stato video → Pronto', 'dash')
    s += arrow('Browser', 'FastAPI', 514, 'Polling stato → Pronto')

    el.innerHTML = s
  })()

  // ========================================================================
  // 3. DIAGRAMMA DI ARCHITETTURA DI SISTEMA (Slide 07 · Pulito ed essenziale)
  // ========================================================================
  ;(function renderArch() {
    const el = document.getElementById('svg-arch')
    if (!el) return

    const node = (x, y, w, h, title, theme = 'base') => {
      const fills = {
        base: [C.surface, C.lineDark, C.ink],
        indigo: [C.indigoSoft, C.indigo, '#2e2788'],
        teal: [C.tealSoft, C.teal, '#0a5c55'],
        amber: [C.amberSoft, C.amber, '#854605'],
      }
      const [bg, bd, titleCol] = fills[theme]
      return `
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${bg}" stroke="${bd}" stroke-width="1.8"/>
        <text x="${x + w / 2}" y="${y + h / 2 + 6}" text-anchor="middle" font-family="${SANS}" font-size="18" font-weight="700" fill="${titleCol}">${title}</text>
      `
    }

    let s = `
      <defs>
        <marker id="a-gray" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 1 L10 5 L0 9 Z" fill="${C.lineDark}"/>
        </marker>
        <marker id="a-ind" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 1 L10 5 L0 9 Z" fill="${C.indigo}"/>
        </marker>
        <marker id="a-teal" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 1 L10 5 L0 9 Z" fill="${C.teal}"/>
        </marker>
      </defs>

      <!-- Zone -->
      <rect x="430" y="26" width="760" height="314" rx="16" fill="#fbfcff" stroke="${C.line}" stroke-width="1.5" stroke-dasharray="5 5"/>
      <text x="450" y="50" font-family="${MONO}" font-size="12" font-weight="700" fill="${C.faint}" letter-spacing="0.09em">DOCKER COMPOSE</text>

      <rect x="1218" y="26" width="250" height="314" rx="16" fill="#f3fbfa" stroke="${C.tealBorder}" stroke-width="1.5" stroke-dasharray="5 5"/>
      <text x="1238" y="50" font-family="${MONO}" font-size="12" font-weight="700" fill="${C.teal}" letter-spacing="0.09em">MODAL · GPU</text>

      <text x="18" y="50" font-family="${MONO}" font-size="12" font-weight="700" fill="${C.faint}" letter-spacing="0.09em">CLIENT &amp; EDGE</text>

      <!-- Nodi: solo nome del servizio, centrato e nitido -->
      ${node(16, 92, 174, 76, 'Browser')}
      ${node(232, 92, 168, 76, 'nginx')}

      ${node(454, 88, 210, 84, 'FastAPI', 'indigo')}
      ${node(454, 236, 206, 76, 'PostgreSQL')}
      ${node(692, 236, 224, 76, 'SeaweedFS (S3)')}

      ${node(740, 88, 186, 84, 'RabbitMQ', 'amber')}
      ${node(984, 82, 184, 74, 'Worker ingest')}
      ${node(984, 188, 184, 74, 'Worker forense')}

      ${node(1238, 82, 210, 74, 'Embedding GPU', 'teal')}
      ${node(1238, 188, 210, 74, 'Rilevamento GPU', 'teal')}

      <!-- Connessioni -->
      <g stroke="${C.lineDark}" stroke-width="1.9" fill="none">
        <path d="M190 130 H232" marker-start="url(#a-gray)" marker-end="url(#a-gray)"/>
        <path d="M400 130 H454" marker-start="url(#a-gray)" marker-end="url(#a-gray)"/>
        <path d="M554 172 V236" marker-start="url(#a-gray)" marker-end="url(#a-gray)"/>
        <path d="M636 172 L746 236" marker-start="url(#a-gray)" marker-end="url(#a-gray)"/>
      </g>

      <!-- Comandi (Indigo) -->
      <g stroke="${C.indigo}" stroke-width="2" fill="none">
        <path d="M664 114 H740" marker-end="url(#a-ind)"/>
        <path d="M926 114 H984" marker-end="url(#a-ind)"/>
        <path d="M926 114 H956 V218 H984" marker-end="url(#a-ind)"/>
      </g>

      <!-- Eventi di ritorno -->
      <g stroke="${C.lineDark}" stroke-width="1.8" stroke-dasharray="5 4" fill="none">
        <path d="M740 148 H664" marker-end="url(#a-gray)"/>
        <path d="M984 140 H926" marker-end="url(#a-gray)"/>
        <path d="M984 244 H948 V158 H926" marker-end="url(#a-gray)"/>
      </g>

      <!-- Worker -> Modal remote_gen (Teal) -->
      <g stroke="${C.teal}" stroke-width="2" fill="none">
        <path d="M1168 119 H1238" marker-end="url(#a-teal)"/>
        <path d="M1168 225 H1238" marker-end="url(#a-teal)"/>
      </g>

      <!-- Piano dati diretto Modal <-> S3 (vale per entrambi i servizi GPU) -->
      <path d="M1343 340 V372 H804 V312" stroke="${C.teal}" stroke-width="2.1" stroke-dasharray="3 5" stroke-linecap="round" fill="none" marker-start="url(#a-teal)" marker-end="url(#a-teal)"/>

      <!-- Etichette archi -->
      <g font-family="${MONO}" font-size="11.5" font-weight="600" text-anchor="middle">
        <text x="211" y="119" fill="${C.muted}">HTTPS</text>
        <text x="427" y="119" fill="${C.muted}">/api</text>
        <text x="702" y="104" fill="${C.indigo}">comandi</text>
        <text x="702" y="166" fill="${C.muted}">eventi</text>
      </g>

      <!-- Fascia osservabilità essenziale -->
      <rect x="16" y="236" width="384" height="76" rx="12" fill="${C.subtle}" stroke="${C.line}" stroke-width="1.5"/>
      <text x="208" y="264" text-anchor="middle" font-family="${MONO}" font-size="11" font-weight="700" fill="${C.faint}" letter-spacing="0.09em">OSSERVABILITÀ</text>
      <text x="208" y="290" text-anchor="middle" font-family="${SANS}" font-size="16" font-weight="700" fill="${C.ink}">Alloy → Loki → Grafana</text>
    `
    el.innerHTML = s
  })()

  // ========================================================================
  // 4. SCHEMA ER POSTGRESQL (Slide 09 · 7 tabelle reali da models.py)
  // ========================================================================
  ;(function renderER() {
    const el = document.getElementById('svg-er')
    if (!el) return

    const HDR = 36
    const ROW = 24
    const T = {
      users: {
        x: 16,
        y: 36,
        w: 288,
        cols: [
          ['id', 'PK · uuid'],
          ['email', 'UQ'],
          ['name', 'text'],
          ['password_hash', 'bcrypt'],
          ['role', 'enum(3)'],
          ['created_at', 'timestamp'],
        ],
      },
      enrollments: {
        x: 382,
        y: 36,
        w: 304,
        hi: 'indigo',
        cols: [
          ['id', 'PK · uuid'],
          ['course_id', 'FK · UQ₁'],
          ['user_id', 'FK · UQ₁'],
          ['code_index', 'int · UQ₂'],
          ['enrolled_at', 'timestamp'],
          ['removed_at', 'soft-del'],
        ],
      },
      courses: {
        x: 764,
        y: 36,
        w: 300,
        cols: [
          ['id', 'PK · uuid'],
          ['title', 'text'],
          ['teacher_id', 'FK → users'],
          ['invite_code', 'UQ'],
          ['next_code_index', 'int'],
          ['created_at', 'timestamp'],
        ],
      },
      cases: {
        x: 1142,
        y: 36,
        w: 310,
        cols: [
          ['id', 'PK · uuid'],
          ['course_id', 'FK'],
          ['created_by', 'FK → users'],
          ['leak_key', 'chiave S3'],
          ['status', 'enum(4)'],
          ['verdict', 'jsonb'],
          ['timings', 'jsonb'],
        ],
      },
      viewing_sessions: {
        x: 16,
        y: 282,
        w: 288,
        cols: [
          ['code', 'PK · 7-char'],
          ['user_id', 'FK'],
          ['video_id', 'FK'],
          ['started_at', 'timestamp'],
          ['tampering', 'int'],
        ],
      },
      video_views: {
        x: 382,
        y: 306,
        w: 304,
        hi: 'teal',
        cols: [
          ['video_id', 'PK · FK'],
          ['user_id', 'PK · FK'],
          ['first_seen', 'timestamptz'],
        ],
      },
      videos: {
        x: 764,
        y: 256,
        w: 300,
        cols: [
          ['id', 'PK · uuid'],
          ['course_id', 'FK'],
          ['title', 'text'],
          ['status', 'enum(4)'],
          ['raw_key', 'chiave S3'],
          ['segments', 'jsonb'],
          ['report', 'jsonb'],
        ],
      },
    }

    const H = (t) => HDR + t.cols.length * ROW + 8

    let s = `
      <defs>
        <marker id="er-one" viewBox="0 0 12 12" refX="6" refY="6" markerWidth="11" markerHeight="11" orient="auto">
          <path d="M6 1 V11" stroke="${C.lineDark}" stroke-width="1.7"/>
        </marker>
        <marker id="er-many" viewBox="0 0 14 14" refX="13" refY="7" markerWidth="12" markerHeight="12" orient="auto">
          <path d="M13 1.5 L2 7 L13 12.5 M2 7 H13" fill="none" stroke="${C.lineDark}" stroke-width="1.5"/>
        </marker>
      </defs>
    `

    const rel = (d, label, lx, ly) => {
      s += `<path d="${d}" fill="none" stroke="${C.lineDark}" stroke-width="1.5" marker-start="url(#er-one)" marker-end="url(#er-many)"/>`
      if (label) {
        s += `<rect x="${lx - 38}" y="${ly - 12}" width="76" height="16" rx="4" fill="#f8f9fc"/>`
        s += `<text x="${lx}" y="${ly}" text-anchor="middle" font-family="${MONO}" font-size="10.5" font-weight="600" fill="${C.muted}">${label}</text>`
      }
    }

    // Relazioni ortogonali crow's-foot
    rel(`M304 110 H382`)
    rel(`M764 110 H686`)
    rel(`M1064 110 H1142`)
    rel(`M140 36 V16 H914 V36`, 'insegna', 530, 14)
    rel(`M220 36 V6 H1296 V36`, 'apre', 1110, 14)
    rel(`M914 ${36 + H(T.courses)} V256`)
    rel(`M764 348 H686`)
    rel(`M304 178 H342 V348 H382`)
    rel(`M140 ${36 + H(T.users)} V282`)
    rel(`M764 430 H342 V372 H304`)

    // Box invarianti forensi
    s += `
      <rect x="1142" y="256" width="310" height="212" rx="12" fill="${C.indigoSoft}" stroke="${C.indigoBorder}" stroke-width="1.4"/>
      <text x="1162" y="286" font-family="${MONO}" font-size="11.5" font-weight="700" fill="${C.indigo}" letter-spacing="0.07em">INVARIANTI FORENSI</text>
      <text x="1162" y="316" font-family="${SANS}" font-size="13.8" font-weight="700" fill="${C.ink}">1. enrollments.code_index</text>
      <text x="1162" y="336" font-family="${SANS}" font-size="12.5" fill="${C.muted}">Unico per corso, mai riusato.</text>
      <text x="1162" y="354" font-family="${SANS}" font-size="12.5" fill="${C.muted}">removed_at revoca solo l'accesso.</text>
      <text x="1162" y="390" font-family="${SANS}" font-size="13.8" font-weight="700" fill="${C.ink}">2. video_views (PK: video, user)</text>
      <text x="1162" y="410" font-family="${SANS}" font-size="12.5" fill="${C.muted}">Solo chi ha riprodotto la lezione</text>
      <text x="1162" y="428" font-family="${SANS}" font-size="12.5" fill="${C.muted}">entra nella lista dei candidati.</text>
      <text x="1162" y="454" font-family="${MONO}" font-size="11" font-weight="600" fill="${C.indigo}">11 migrazioni Alembic · PostgreSQL 17</text>
    `

    // Tabelle
    for (const [name, t] of Object.entries(T)) {
      const h = H(t)
      const isInd = t.hi === 'indigo'
      const isTeal = t.hi === 'teal'
      const hdrBg = isInd ? C.indigo : isTeal ? C.teal : '#181c30'
      const borderCol = isInd ? C.indigo : isTeal ? C.teal : C.line

      s += `<g>`
      s += `<rect x="${t.x}" y="${t.y}" width="${t.w}" height="${h}" rx="10" fill="${C.surface}" stroke="${borderCol}" stroke-width="${t.hi ? 1.8 : 1.3}"/>`
      s += `<path d="M${t.x} ${t.y + 10} Q${t.x} ${t.y} ${t.x + 10} ${t.y} H${t.x + t.w - 10} Q${t.x + t.w} ${t.y} ${t.x + t.w} ${t.y + 10} V${t.y + HDR} H${t.x} Z" fill="${hdrBg}"/>`
      s += `<text x="${t.x + 14}" y="${t.y + 23}" font-family="${MONO}" font-size="13.5" font-weight="700" fill="#ffffff">${name}</text>`

      t.cols.forEach(([col, meta], i) => {
        const y = t.y + HDR + 19 + i * ROW
        const isPk = meta.startsWith('PK')
        const isFk = meta.includes('FK')
        const metaCol = isPk ? C.indigo : isFk ? C.teal : C.faint
        s += `<text x="${t.x + 14}" y="${y}" font-family="${MONO}" font-size="12.5" font-weight="${isPk ? 700 : 500}" fill="${isPk ? C.ink : C.ink2}">${col}</text>`
        s += `<text x="${t.x + t.w - 14}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="11" font-weight="${isPk || isFk ? 700 : 500}" fill="${metaCol}">${meta}</text>`
      })
      s += `</g>`
    }

    el.innerHTML = s
  })()
})()
