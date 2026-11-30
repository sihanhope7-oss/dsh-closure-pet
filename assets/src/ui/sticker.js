// dsh-closure-pet — 谷价贴画（工厂）
//
// 只在谷价时段、点击桌宠时弹一下：像素风绿底 + 横向扫描线 + 像素字体。
// 依赖注入：getState() 读 /state、settings、size()、pet。

export function createSticker(deps) {
  var getState = deps.getState
  var settings = deps.settings
  var size = deps.size
  var pet = deps.pet

  // ————————————————————— 谷价贴画（−50% 扫描线）—————————————————————
  // 只在谷价时段、点击桌宠时弹一下：像素风绿底 + 横向扫描线 + 像素字体。
  // 画布按 6× 绘制（40×24 逻辑像素 → 240×144 设备像素），保证像素边缘锐利。
  var STICKER_BASE_W = 40
  var STICKER_H = 24           // 逻辑像素高
  var STICKER_SCALE = 3        // 逻辑 → CSS（3×），设备像素再 ×DPR
  // 折扣池与权重：对照游戏家具商店（-50/-75 常见，-95/-99 稀有）
  var STICKER_TEXTS = ['-50%', '-75%', '-95%', '-99%']
  var STICKER_WEIGHTS = { '-50%': 40, '-75%': 40, '-95%': 10, '-99%': 10 }
  var CONFETTI_TEXT = '-99%'
  var stickerEl = null
  var stickerCanvas = null
  var stickerReady = false
  var stickerW = 120           // 动态计算后的 CSS 尺寸
  var stickerH = 72

  function drawSticker(text) {
    var label = String(text === undefined || text === null || text === '' ? STICKER_TEXTS[0] : text)
    var LOG_H = STICKER_H
    var S = STICKER_SCALE * 2 // 设备像素 / 逻辑像素
    var cv = stickerCanvas
    var ctx = cv.getContext('2d')

    // 先按 12px 量一次文字宽度，再决定逻辑宽度（左右各留 7px）
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.font = '12px ArkPixel12, monospace'
    var tw = 0
    try { tw = ctx.measureText(label).width } catch (err) { tw = 30 }
    var LOG_W = Math.max(STICKER_BASE_W, Math.ceil(tw) + 14)

    stickerW = LOG_W * STICKER_SCALE
    stickerH = LOG_H * STICKER_SCALE
    cv.width = LOG_W * S
    cv.height = LOG_H * S
    cv.style.width = stickerW + 'px'
    cv.style.height = stickerH + 'px'
    if (stickerEl) {
      stickerEl.style.width = stickerW + 'px'
      stickerEl.style.height = stickerH + 'px'
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cv.width, cv.height)
    ctx.scale(S, S)
    ctx.imageSmoothingEnabled = false

    // 底：橄榄绿
    ctx.fillStyle = '#3f6a12'
    ctx.fillRect(0, 0, LOG_W, LOG_H)
    // 横向扫描线（每 2 个逻辑像素一条）
    ctx.fillStyle = 'rgba(0,0,0,.22)'
    for (var y = 0; y < LOG_H; y += 2) ctx.fillRect(0, y, LOG_W, 1)
    // 顶部一道高光
    ctx.fillStyle = 'rgba(255,255,255,.10)'
    ctx.fillRect(0, 0, LOG_W, 1)
    // 双层描边
    ctx.strokeStyle = '#2a4506'
    ctx.lineWidth = 1
    ctx.strokeRect(0.5, 0.5, LOG_W - 1, LOG_H - 1)
    ctx.strokeStyle = 'rgba(182,242,74,.28)'
    ctx.strokeRect(1.5, 1.5, LOG_W - 3, LOG_H - 3)

    // 文字 −99%
    ctx.fillStyle = '#b6f24a'
    ctx.font = '12px ArkPixel12, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, LOG_W / 2, LOG_H / 2 + 0.5)

    // 底部一条亮线（扫描线残留感）
    ctx.fillStyle = 'rgba(182,242,74,.5)'
    ctx.fillRect(6, LOG_H - 4, LOG_W - 12, 1)
  }

  function ensureSticker() {
    if (stickerEl) return
    stickerCanvas = document.createElement('canvas')
    stickerEl = document.createElement('div')
    stickerEl.id = 'dsh-closure-pet-sticker'
    // z-index 与桌宠同级但后插入 → 盖在桌宠身上（"贴"上去）
    stickerEl.style.cssText = [
      'position:fixed', 'z-index:2147482000', 'pointer-events:none',
      'display:none', 'will-change:transform,opacity',
      'image-rendering:pixelated',
    ].join(';')
    stickerCanvas.style.cssText = 'display:block;image-rendering:pixelated'
    stickerEl.appendChild(stickerCanvas)
    document.body.appendChild(stickerEl)
  }

  function nowMs() {
    return window.performance && window.performance.now ? window.performance.now() : Date.now()
  }

  function raf(fn) {
    if (window.requestAnimationFrame) return window.requestAnimationFrame(fn)
    return window.setTimeout(fn, 16)
  }

  function pickStickerText() {
    var total = 0
    for (var i = 0; i < STICKER_TEXTS.length; i++) total += STICKER_WEIGHTS[STICKER_TEXTS[i]] || 1
    var r = Math.random() * total
    for (var j = 0; j < STICKER_TEXTS.length; j++) {
      r -= STICKER_WEIGHTS[STICKER_TEXTS[j]] || 1
      if (r < 0) return STICKER_TEXTS[j]
    }
    return STICKER_TEXTS[0]
  }

  var confettiEl = null
  var confettiFrame = 0

  function ensureConfetti() {
    if (confettiEl) return true
    try {
      confettiEl = document.createElement('canvas')
      confettiEl.id = 'dsh-closure-pet-confetti'
      confettiEl.style.cssText = [
        'position:fixed', 'z-index:2147482001', 'pointer-events:none', 'display:none',
      ].join(';')
      document.body.appendChild(confettiEl)
    } catch (err) {
      confettiEl = null
      return false
    }
    return true
  }

  // 纸屑从贴画位置迸出后自由下落到窗口底部，画布一直铺到视口底边，避免半路被裁掉
  function burstConfetti(left, top, w, h) {
    if (!ensureConfetti()) return
    var cv = confettiEl
    var vw = window.innerWidth || 1440
    var vh = window.innerHeight || 900
    var padX = 120
    var padTop = 180
    var cssLeft = Math.max(0, Math.round(left - padX))
    var cssTop = Math.max(0, Math.round(top - padTop))
    var cw = Math.max(80, Math.min(vw - cssLeft, Math.round(w + padX * 2)))
    var ch = Math.max(160, vh - cssTop)
    var dpr = Math.min(window.devicePixelRatio || 1, 2)
    cv.style.left = cssLeft + 'px'
    cv.style.top = cssTop + 'px'
    cv.style.width = cw + 'px'
    cv.style.height = ch + 'px'
    cv.width = Math.round(cw * dpr)
    cv.height = Math.round(ch * dpr)
    var ctx = cv.getContext('2d')
    if (!ctx) return
    var colors = ['#b6f24a', '#3f6a12', '#ffffff', '#4d6bfe', '#ffd166', '#ff7a7a']
    var parts = []
    var originX = Math.round(left - cssLeft) + w * 0.5
    var originY = Math.round(top - cssTop) + h * 0.5
    for (var i = 0; i < 44; i++) {
      var ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.0
      var spd = 2.6 + Math.random() * 3.2
      parts.push({
        x: originX + (Math.random() - 0.5) * w * 0.9,
        y: originY + (Math.random() - 0.5) * h * 0.5,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.4,
        sz: 2 + Math.random() * 3,
        color: colors[(Math.random() * colors.length) | 0],
      })
    }
    var dur = 1900
    var start = nowMs()
    var last = start
    cv.style.display = 'block'
    if (confettiFrame) {
      if (window.cancelAnimationFrame) window.cancelAnimationFrame(confettiFrame)
      else clearTimeout(confettiFrame)
      confettiFrame = 0
    }
    function finish() {
      confettiFrame = 0
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, cv.width, cv.height)
      cv.style.display = 'none'
    }
    var frame = function () {
      var t = nowMs() - start
      var dt = Math.min(64, t - (last - start))
      last = nowMs()
      var step = dt / 16.667
      if (!(step > 0)) step = 1
      var k = t / dur
      if (k > 1) k = 1
      var alpha = k < 0.72 ? 1 : 1 - (k - 0.72) / 0.28
      var alive = 0
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, cv.width, cv.height)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.imageSmoothingEnabled = false
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j]
        p.vy += 0.13 * step
        p.vx *= Math.pow(0.99, step)
        p.x += p.vx * step
        p.y += p.vy * step
        p.rot += p.vr * step
        if (p.y - 24 < ch && p.x > -40 && p.x < cw + 40) {
          alive++
          ctx.save()
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha))
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.fillStyle = p.color
          ctx.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz * 1.6)
          ctx.restore()
        }
      }
      if (t < dur && alive > 0) {
        confettiFrame = raf(frame)
      } else {
        finish()
      }
    }
    confettiFrame = raf(frame)
  }

  function showValleySticker() {
    var s = getState()
    if (!s || s.period !== 'valley') return // 只在谷价弹
    if (!settings.bubble) return             // 跟气泡同一个"减少干扰"开关
    ensureSticker()
    var label = pickStickerText()
    if (!stickerReady) {
      // 字体首次加载完成后按当前文案重绘一次：宽度依赖文案，必须在算位置之前定下来
      try {
        document.fonts.load('12px ArkPixel12').then(function () {
          drawSticker(label); stickerReady = true
        }).catch(function () { drawSticker(label); stickerReady = true })
      } catch (err) { drawSticker(label); stickerReady = true }
    }
    drawSticker(label)
    stickerReady = true

    var petSize = size()
    var cx = pet.pos.x + petSize.w / 2
    // 贴着角色本体（而不是画布边缘）：右侧时贴左半身，左侧时贴右半身
    var leftOfPet = cx > window.innerWidth / 2
    var left = leftOfPet ? Math.round(cx - stickerW - 8) : Math.round(cx + 8)
    left = Math.min(Math.max(8, left), window.innerWidth - stickerW - 8)
    var top = Math.round(pet.pos.y + petSize.h * 0.18)
    top = Math.min(Math.max(8, top), window.innerHeight - stickerH - 8)
    stickerEl.style.left = left + 'px'
    stickerEl.style.top = top + 'px'
    stickerEl.style.display = 'block'
    if (label === CONFETTI_TEXT) burstConfetti(left, top, stickerW, stickerH)

    try {
      stickerEl.getAnimations().forEach(function (a) { a.cancel() })
      // 从下往上"飘"出来：一条连续的贝塞尔上升曲线，没有中途停顿
      //   · transform 全程单调上浮（26px → -40px），用 ease-out 贝塞尔收尾
      //   · 透明度只在前 18% 淡入，后 45% 开始随上浮一起淡出
      stickerEl.animate([
        { opacity: 0, transform: 'translateY(26px) scale(.94)', easing: 'cubic-bezier(.18,.89,.32,1)' },
        { opacity: 1, transform: 'translateY(6px) scale(1)', offset: 0.18, easing: 'cubic-bezier(.25,.8,.35,1)' },
        { opacity: 1, transform: 'translateY(-14px) scale(1.02)', offset: 0.52, easing: 'cubic-bezier(.4,0,.7,.5)' },
        { opacity: 0, transform: 'translateY(-42px) scale(1.04)', offset: 1 },
      ], { duration: 1000, easing: 'linear', fill: 'forwards' }).onfinish = function () {
        if (stickerEl) stickerEl.style.display = 'none'
      }
    } catch (err) {
      // 老内核没有 WAAPI：退化成直接显示 1s
      stickerEl.style.opacity = '1'
      setTimeout(function () { if (stickerEl) stickerEl.style.display = 'none' }, 1000)
    }
  }

  function dispose() {
    if (stickerEl && stickerEl.parentNode) stickerEl.parentNode.removeChild(stickerEl)
    stickerEl = null
    stickerCanvas = null
    stickerReady = false
    if (confettiFrame) {
      if (window.cancelAnimationFrame) window.cancelAnimationFrame(confettiFrame)
      else clearTimeout(confettiFrame)
      confettiFrame = 0
    }
    if (confettiEl && confettiEl.parentNode) confettiEl.parentNode.removeChild(confettiEl)
    confettiEl = null
  }

  return { show: showValleySticker, dispose: dispose }
}
