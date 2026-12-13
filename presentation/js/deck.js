/* ==========================================================================
   Vanta Learn · Presentation Engine
   16:9 Stage Scaling · Keyboard/Touch Nav · 16-Bit Watermark Progress · Grid (G)
   ========================================================================== */

(() => {
  const DECK_CODE = 'AAAABBABAABAABBA' // Real 16-bit Vanta code (16 slides = 16 bits)
  const SAM_CODE = 'AAAABBABAABAABBA'
  const STELLA_CODE = 'BAABAABAABABABBB'

  const stage = document.getElementById('stage')
  const slides = [...document.querySelectorAll('.slide')]
  const total = slides.length
  const hudNum = document.getElementById('hud-num')
  const overviewModal = document.getElementById('overview-modal')
  const overviewGrid = document.getElementById('overview-grid')

  let current = 0

  // ---------- 1. Inject 16-bit Watermark Progress Ribbon into every slide footer ----------
  slides.forEach((slide, idx) => {
    const ribbon = slide.querySelector('.wm-ribbon')
    if (!ribbon) return

    const bits = DECK_CODE.length
    const activeBit = Math.min(bits - 1, Math.floor((idx * bits) / Math.max(1, total)))
    let html = ''
    for (let i = 0; i < bits; i++) {
      const bit = DECK_CODE[i]
      const cls = ['wm-bit']
      if (bit === 'B') cls.push('is-b')
      if (i < activeBit) cls.push('past')
      if (i === activeBit) cls.push('now')
      html += `<span class="${cls.join(' ')}" title="Bit ${i} (${bit})">${bit}</span>`
    }
    html += `<span class="wm-counter">${String(idx + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}</span>`
    ribbon.innerHTML = html
  })

  // ---------- 2. Overview Grid Modal (Press G) ----------
  if (overviewGrid) {
    overviewGrid.innerHTML = slides
      .map((s, i) => {
        const tag = s.dataset.tag || `Slide ${i + 1}`
        const title = s.dataset.title || ''
        return `
          <button type="button" class="ov-item" data-jump="${i}">
            <div class="ov-k">${String(i + 1).padStart(2, '0')} · ${tag}</div>
            <div class="ov-t">${title}</div>
          </button>
        `
      })
      .join('')

    overviewGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-jump]')
      if (!btn) return
      go(parseInt(btn.dataset.jump, 10))
      toggleOverview(false)
    })
  }

  function refreshOverviewActive() {
    if (!overviewGrid) return
    overviewGrid.querySelectorAll('.ov-item').forEach((el, i) => {
      el.classList.toggle('current', i === current)
    })
  }

  function toggleOverview(force) {
    if (!overviewModal) return
    const open = typeof force === 'boolean' ? force : !overviewModal.classList.contains('open')
    overviewModal.classList.toggle('open', open)
    if (open) refreshOverviewActive()
  }

  // ---------- 3. Viewport Scaling (1600x900) ----------
  function fitStage() {
    if (!stage) return
    const pad = document.fullscreenElement ? 0 : 28
    const availW = Math.max(320, window.innerWidth - pad)
    const availH = Math.max(180, window.innerHeight - pad)
    const scale = Math.min(availW / 1600, availH / 900)
    stage.style.setProperty('--scale', scale.toFixed(5))
  }

  window.addEventListener('resize', fitStage)
  document.addEventListener('fullscreenchange', fitStage)
  fitStage()

  // ---------- 4. Navigation ----------
  function go(index, updateHash = true) {
    const next = Math.max(0, Math.min(total - 1, index))
    slides.forEach((s, i) => s.classList.toggle('active', i === next))
    current = next

    if (hudNum) {
      hudNum.textContent = `${String(current + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`
    }

    if (updateHash) {
      try {
        history.replaceState(null, '', `#${current + 1}`)
      } catch {
        // Ignore on restricted file:// origins
      }
    }
    refreshOverviewActive()
  }

  // Initial slide from URL hash (#1..#16), then enable smooth transitions
  const hashNum = parseInt(location.hash.replace('#', ''), 10)
  go(!Number.isNaN(hashNum) ? hashNum - 1 : 0, false)
  setTimeout(() => document.body.classList.add('ready'), 80)

  window.addEventListener('hashchange', () => {
    const n = parseInt(location.hash.replace('#', ''), 10)
    if (!Number.isNaN(n)) go(n - 1, false)
  })

  // ---------- 5. Keyboard, HUD Buttons & Touch ----------
  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {})
    } else {
      document.exitFullscreen?.().catch(() => {})
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const tag = e.target && e.target.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA') return

    if (e.key === 'g' || e.key === 'G') {
      e.preventDefault()
      toggleOverview()
      return
    }
    if (e.key === 'Escape') {
      if (overviewModal && overviewModal.classList.contains('open')) {
        e.preventDefault()
        toggleOverview(false)
      }
      return
    }
    if (overviewModal && overviewModal.classList.contains('open')) return

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
      e.preventDefault()
      go(current + 1)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Backspace') {
      e.preventDefault()
      go(current - 1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      go(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      go(total - 1)
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault()
      toggleFullscreen()
    } else if (e.key === 't' || e.key === 'T') {
      e.preventDefault()
      toggleTimer()
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault()
      resetTimer()
    }
  })

  document.getElementById('btn-prev')?.addEventListener('click', (e) => { e.currentTarget.blur(); go(current - 1) })
  document.getElementById('btn-next')?.addEventListener('click', (e) => { e.currentTarget.blur(); go(current + 1) })
  document.getElementById('btn-grid')?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleOverview() })
  document.getElementById('btn-close-ov')?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleOverview(false) })
  document.getElementById('btn-fs')?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleFullscreen() })
  document.getElementById('btn-print')?.addEventListener('click', (e) => { e.currentTarget.blur(); window.print() })

  // Touch swipe
  let touchX = null
  window.addEventListener('touchstart', (e) => {
    touchX = e.touches[0].clientX
  }, { passive: true })
  window.addEventListener('touchend', (e) => {
    if (touchX === null) return
    const dx = e.changedTouches[0].clientX - touchX
    if (Math.abs(dx) > 50) go(current + (dx < 0 ? 1 : -1))
    touchX = null
  }, { passive: true })

  // ---------- 6. Interactive Stealth HLS Segment Inspector (Slide 11) ----------
  const segButtons = [...document.querySelectorAll('.seg-btn[data-seg]')]
  const m3u8Seg = document.getElementById('m3u8-active-seg')
  const samOut = document.getElementById('sam-route-out')
  const stellaOut = document.getElementById('stella-route-out')
  const samCard = document.getElementById('sam-route-card')
  const stellaCard = document.getElementById('stella-route-card')

  function setSegmentDemo(k) {
    const pos = k % 16
    const vSam = SAM_CODE[pos]
    const vStella = STELLA_CODE[pos]

    segButtons.forEach((b) => b.classList.toggle('active', parseInt(b.dataset.seg, 10) === k))
    if (m3u8Seg) m3u8Seg.textContent = `${k}.ts`
    if (samOut) samOut.textContent = `→ ${k}_${vSam}.ts`
    if (stellaOut) stellaOut.textContent = `→ ${k}_${vStella}.ts`
    if (samCard) samCard.classList.toggle('b-var', vSam === 'B')
    if (stellaCard) stellaCard.classList.toggle('b-var', vStella === 'B')
  }

  segButtons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.currentTarget.blur()
      setSegmentDemo(parseInt(btn.dataset.seg, 10))
    })
  })
  if (segButtons.length) setSegmentDemo(7)

  const TIMER_MS_PER_SEC = 1000
  const btnTimer = document.getElementById('btn-timer')
  const btnTimerReset = document.getElementById('btn-timer-reset')
  const timerValEl = document.getElementById('hud-timer-val')

  let timerRunning = false
  let timerStartReal = 0
  let timerAccumReal = 0
  let timerInterval = null

  function renderTimer() {
    const totalRealMs = timerAccumReal + (timerRunning ? performance.now() - timerStartReal : 0)
    const shownSec = Math.floor(totalRealMs / TIMER_MS_PER_SEC)
    const mm = String(Math.floor(shownSec / 60)).padStart(2, '0')
    const ss = String(shownSec % 60).padStart(2, '0')
    if (timerValEl) timerValEl.textContent = `${mm}:${ss}`
    if (btnTimer) btnTimer.classList.toggle('running', timerRunning)
  }

  function toggleTimer() {
    if (timerRunning) {
      timerAccumReal += performance.now() - timerStartReal
      timerRunning = false
      clearInterval(timerInterval)
      timerInterval = null
    } else {
      timerStartReal = performance.now()
      timerRunning = true
      timerInterval = setInterval(renderTimer, 150)
    }
    renderTimer()
  }

  function resetTimer() {
    timerRunning = false
    timerAccumReal = 0
    timerStartReal = 0
    clearInterval(timerInterval)
    timerInterval = null
    renderTimer()
  }

  btnTimer?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleTimer() })
  btnTimerReset?.addEventListener('click', (e) => { e.currentTarget.blur(); resetTimer() })
  renderTimer()
})()
