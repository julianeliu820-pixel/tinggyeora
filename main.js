import { ART, SFX, BGM } from './art.js'
const $ = id => document.getElementById(id), canvas = $('c'), pad = $('pad')
const TAU = Math.PI * 2, FACE = 'ui-rounded,"SF Pro Rounded","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif'
let wasm, mem = () => new Uint8Array(wasm.memory.buffer), dpr = 2, view = { x: 0, y: 0, w: 0, h: 0 }

// ───────── 图片 ─────────
/** 编号 → 图或离屏画布 */
const pics = [], names = new Map(), free = []
const keep = p => { const i = free.length ? free.pop() : pics.length; pics[i] = p; return i }
const make = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }
async function picture(name) {
  const i = new Image(); i.src = 'art/' + ART[name][0]; await i.decode()
  names.set(name, keep(i))
}

// ───────── 图标：24×24 ─────────
const wave = 'M15.2 8.2a5.4 5.4 0 0 1 0 7.6M17.8 5.6a9 9 0 0 1 0 12.8', horn = 'M3 9.2h3.6L11.4 5v14l-4.8-4.2H3z'
/** [填充, 描边, 线宽] */
const ICONS = {
  'pause.fill': ['M6.2 4.2h3.6a1 1 0 0 1 1 1v13.6a1 1 0 0 1-1 1H6.2a1 1 0 0 1-1-1V5.200a1 1 0 0 1 1-1zM14.2 4.200h3.600a1 1 0 0 1 1 1v13.600a1 1 0 0 1-1 1h-3.600a1 1 0 0 1-1-1V5.200a1 1 0 0 1 1-1z'],
  'play.fill': ['M6.500 4.900c0-1.100 1.100-1.700 2-1.200l11.200 6.900c.9.600.9 1.900 0 2.400L8.500 20.100c-.9.500-2-.1-2-1.200z'],
  'house.fill': ['M12 3 2.300 11.500l1.300 1.500L5 11.800V19a1.500 1.500 0 0 0 1.500 1.500H10V15h4v5.500h3.500A1.500 1.500 0 0 0 19 19v-7.200l1.400 1.200 1.300-1.500-3.200-2.800V5h-2.400v1.600z'],
  'speaker.wave.2.fill': [horn, wave, 2.1], 'speaker.slash.fill': [horn, 'M4 3.500 20.500 20.500', 2.1],
  'arrow.counterclockwise': [ 'M3 3.600v6.600h6.600z', 'M5.600 8.600a7.600 7.600 0 1 1-1.100 5.200', 2.6],
  'bolt.fill': ['M13.800 2 5 13.400h5.800L9.600 22l9.200-12h-6z'],
  'chevron.left': ['', 'M15 4.500 7.500 12l7.500 7.500', 3], 'chevron.right': ['', 'M9 4.500 16.500 12 9 19.500', 3], 'chevron.right.2': ['', 'M5 4.500 12.500 12 5 19.500M12 4.500 19.500 12 12 19.500', 2.8],
  'lock.fill': ['M6.500 10.500h11A1.500 1.500 0 0 1 19 12v7.500a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 19.500V12a1.500 1.500 0 0 1 1.500-1.500z', 'M8 11V7.500a4 4 0 0 1 8 0V11', 2.3],
  'photo.fill': ['M4.500 4.500h15A2 2 0 0 1 21.500 6.500v11a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM8 7.500a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM4.500 17h15v-2.500l-4.500-4.500-5 5-2-2-3.500 3.500z'],
  'xmark': ['', 'M5 5l14 14M19 5 5 19', 3],
  'iphone.radiowaves.left.and.right': ['M8.700 3h6.600A1.700 1.700 0 0 1 17 4.700v14.600a1.700 1.700 0 0 1-1.700 1.700H8.700A1.700 1.700 0 0 1 7 19.300V4.700A1.700 1.700 0 0 1 8.700 3zM9 5.500v11h6v-11z', 'M4.300 8.500a7 7 0 0 0 0 7M1.700 6.500a11 11 0 0 0 0 11M19.700 8.500a7 7 0 0 1 0 7M22.300 6.500a11 11 0 0 1 0 11', 1.7],
  'iphone.slash': ['M8.700 3h6.600A1.700 1.700 0 0 1 17 4.700v14.600a1.700 1.700 0 0 1-1.700 1.700H8.700A1.700 1.700 0 0 1 7 19.300V4.700A1.700 1.700 0 0 1 8.700 3zM9 5.500v11h6v-11z', 'M3 4l18 16', 2],
}
for (const k in ICONS) { const i = ICONS[k]; ICONS[k] = { fill: i[0] ? new Path2D(i[0]) : null, line: i[1] ? new Path2D(i[1]) : null, w: i[2] } }

// ───────── 画布指令 ─────────
let strings = [], page = canvas.getContext('2d', { alpha: false })
let c = page, base = [2, 0, 0], cur = [1, 0, 0, 1, 0, 0]
const stack = [], pool = [], BLEND = ['source-over', 'lighter', 'multiply', 'screen', 'overlay', 'source-atop', 'destination-in', 'destination-out', 'soft-light', 'lighten', 'darken'], CAPS = ['butt', 'round', 'square'], JOINS = ['miter', 'round', 'bevel']
const css = (r, g, b, a) => a >= 1 ? `rgb(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0})` : `rgba(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0},${a})`
const tint = new Map()
/** 只要形状，换个颜色 */
function tinted(id, color) {
  const key = id + color; let t = tint.get(key)
  if (!t) { const p = pics[id]; t = make(p.width, p.height); const x = t.getContext('2d'); x.drawImage(p, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, t.width, t.height); if (tint.size > 40) tint.clear(); tint.set(key, t) }
  return t
}
function begin(x) { c = x; c.save(); font = '' }
const setM = () => c.setTransform(cur[0] * base[0], cur[1] * base[0], cur[2] * base[0], cur[3] * base[0], cur[4] * base[0] + base[1], cur[5] * base[0] + base[2])
let font = ''
function flush(p, n) {
  const d = new Float64Array(wasm.memory.buffer, p, n); let i = 0
  const ink = () => {
    const k = d[i++]
    if (k === 0) { i += 4; return css(d[i - 4], d[i - 3], d[i - 2], d[i - 1]) }
    let g
    if (k === 1) { g = c.createLinearGradient(d[i], d[i + 1], d[i + 2], d[i + 3]); i += 4 } else { g = c.createRadialGradient(d[i], d[i + 1], Math.max(0, d[i + 2]), d[i + 3], d[i + 4], Math.max(0, d[i + 5])); i += 6 }
    for (let m = d[i++]; m > 0; m--) { g.addColorStop(Math.min(1, Math.max(0, d[i])), css(d[i + 1], d[i + 2], d[i + 3], d[i + 4])); i += 5 }
    return g
  }
  const pen = () => { c.lineWidth = d[i]; c.lineCap = CAPS[d[i + 1]]; c.lineJoin = JOINS[d[i + 2]]; c.miterLimit = d[i + 3]; c.lineDashOffset = d[i + 4]; const m = d[i + 5]; i += 6; c.setLineDash(m ? Array.from(d.subarray(i, i + m)) : []); i += m }
  while (i < n) switch (d[i++]) {
    case 2: i++; c.restore(); c.save(); font = ''; break
    case 3: for (let k = 0; k < 6; k++) cur[k] = d[i++]; setM(); break
    case 4: {
      const end = i + 1 + d[i]; i++; c.beginPath()
      while (i < end) switch (d[i++]) {
        case 0: c.moveTo(d[i], d[i + 1]); i += 2; break
        case 1: c.lineTo(d[i], d[i + 1]); i += 2; break
        case 2: c.quadraticCurveTo(d[i], d[i + 1], d[i + 2], d[i + 3]); i += 4; break
        case 3: c.bezierCurveTo(d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5]); i += 6; break
        case 4: c.closePath(); break
        case 5: c.rect(d[i], d[i + 1], d[i + 2], d[i + 3]); i += 4; break
        case 6: round(d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4]); i += 5; break
        case 7: c.arc(d[i], d[i + 1], Math.max(0, d[i + 2]), d[i + 3], d[i + 4], d[i + 5] === 1); i += 6; break
        case 8: { const x = d[i], y = d[i + 1], rx = Math.max(0, d[i + 2]), ry = Math.max(0, d[i + 3]), t = d[i + 4]; i += 5; c.moveTo(x + rx * Math.cos(t), y + rx * Math.sin(t)); c.ellipse(x, y, rx, ry, t, 0, TAU); c.closePath() }
      }
      break
    }
    case 5: { const eo = d[i++]; c.globalAlpha = d[i++]; c.fillStyle = ink(); c.fill(eo ? 'evenodd' : 'nonzero'); break }
    case 6: c.globalAlpha = d[i++]; pen(); c.strokeStyle = ink(); c.stroke(); break
    case 7: c.clip(d[i++] ? 'evenodd' : 'nonzero'); break
    case 8: {
      const id = d[i]; let p = pics[id]; c.globalAlpha = d[i + 5]
      if (d[i + 6]) p = tinted(id, css(d[i + 7], d[i + 8], d[i + 9], d[i + 10]))
      if (p) c.drawImage(p, d[i + 1], d[i + 2], d[i + 3], d[i + 4]); i += 11; break
    }
    case 9: {
      const t = strings[d[i]], f = `${d[i + 1]} ${d[i + 2]}px ${FACE}`, x = d[i + 3], y = d[i + 4], most = d[i + 5]; c.globalAlpha = d[i + 6]; const line = d[i + 7]; i += 8
      if (f !== font) c.font = font = f
      if (line) { pen(); c.strokeStyle = ink(); most ? c.strokeText(t, x, y, most) : c.strokeText(t, x, y) } else { c.fillStyle = ink(); most ? c.fillText(t, x, y, most) : c.fillText(t, x, y) }
      break
    }
    case 11: push(d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5]); i += 6; break
    case 12: pop(d[i], css(d[i + 1], d[i + 2], d[i + 3], d[i + 4]), d[i + 5], d[i + 6]); i += 7; break
    case 13: { const s = pics[d[i]], k = d[i + 1]; i += 2; stack.push({ c, base, cur }); base = [k, 0, 0]; cur = [1, 0, 0, 1, 0, 0]; begin(s.getContext('2d')); setM(); break }
    case 14: c.restore(); ({ c, base, cur } = stack.pop()); font = ''; break
    case 15: {
      const g = ICONS[strings[d[i]]], x = d[i + 1], y = d[i + 2], w = d[i + 3], h = d[i + 4]; c.globalAlpha = d[i + 5]; i += 6; const color = ink()
      if (g) { const k = Math.min(w, h) / 24; c.save(); c.translate(x + (w - 24 * k) / 2, y + (h - 24 * k) / 2); c.scale(k, k); if (g.fill) { c.fillStyle = color; c.fill(g.fill, 'evenodd') } if (g.line) { c.strokeStyle = color; c.lineWidth = g.w; c.lineCap = c.lineJoin = 'round'; c.setLineDash([]); c.stroke(g.line) } c.restore() }
      break
    }
    case 16: c.globalCompositeOperation = BLEND[d[i++]]; break
    case 17: c.restore(); c.save(); font = ''; break
    case 18: { const k = d[i++]; pics[k].width = 0; pics[k] = null; free.push(k); break }
    default: throw Error('画布指令错位')
  }
}
function round(x, y, w, h, r) {
  if (c.roundRect) return c.roundRect(x, y, w, h, r)
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath()
}
/** 把一块内容先画到离屏画布上 */
function push(kind, v, x, y, w, h) {
  const k = base[0], px = [], py = []
  for (const [a, b] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { px.push((cur[0] * a + cur[2] * b + cur[4]) * k + base[1]); py.push((cur[1] * a + cur[3] * b + cur[5]) * k + base[2]) }
  const X = Math.max(0, Math.floor(Math.min(...px))), Y = Math.max(0, Math.floor(Math.min(...py))), W = Math.max(1, Math.min(c.canvas.width, Math.ceil(Math.max(...px))) - X), H = Math.max(1, Math.min(c.canvas.height, Math.ceil(Math.max(...py))) - Y)
  const s = pool.pop() || make(1, 1), size = Math.hypot(cur[0], cur[1]) * k
  if (s.width < W || s.height < H) { s.width = Math.max(s.width, W); s.height = Math.max(s.height, H) }
  stack.push({ c, base, cur, kind, v: v * size, k: size, X, Y, W, H, s })
  base = [k, base[1] - X, base[2] - Y]; cur = cur.slice()
  const x2 = s.getContext('2d'); x2.setTransform(1, 0, 0, 1, 0, 0); x2.globalAlpha = 1; x2.globalCompositeOperation = 'source-over'; x2.clearRect(0, 0, s.width, s.height); begin(x2); setM()
}
const small = [make(1, 1)]
function pop(alpha, color, sx, sy) {
  c.restore(); const e = stack.pop(), { kind, v, X, Y, W, H, s } = e, x = s.getContext('2d'); ({ c, base, cur } = e); font = ''
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = alpha; c.globalCompositeOperation = 'source-over'
  if (kind === 1 && v > 0.5) {
    // 一半一半地缩小、再一倍一倍地放大 = 虚化。Safari 的画布没有 filter
    const n = Math.max(1, Math.min(6, Math.round(Math.log2(v * 1.1)))); let from = s, w = W, h = H
    for (let j = 1; j <= n * 2 - 1; j++) {
      const e = j <= n ? j : n * 2 - j, tw = Math.max(1, Math.ceil(W / 2 ** e)), th = Math.max(1, Math.ceil(H / 2 ** e)), t = small[j] ||= make(1, 1), y = t.getContext('2d')
      if (t.width < tw || t.height < th) { t.width = tw; t.height = th }
      y.globalCompositeOperation = 'copy'; y.drawImage(from, 0, 0, w, h, 0, 0, tw, th); from = t; w = tw; h = th
    }
    c.drawImage(from, 0, 0, w, h, X, Y, W, H)
  } else {
    if (kind === 2) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(0,0,0,${e.v / e.k})`; x.fillRect(0, 0, W, H) }
    if (kind === 3) { const t = small[0]; t.width = W; t.height = H; t.getContext('2d').drawImage(s, 0, 0); x.globalCompositeOperation = 'saturation'; x.fillStyle = `rgba(128,128,128,${e.v / e.k})`; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'destination-in'; x.drawImage(t, 0, 0) }
    if (kind === 4) { c.shadowColor = color; c.shadowBlur = v * 2; c.shadowOffsetX = sx * e.k; c.shadowOffsetY = sy * e.k }
    c.drawImage(s, 0, 0, W, H, X, Y, W, H)
  }
  c.restore(); pool.push(s)
}

// ───────── 声音 ─────────
let audio, node, wanted = false, queue = [], sfxReady
async function sound() {
  if (audio) return
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient' } catch {}
  audio = new A({ latencyHint: 'interactive' })
  try { await audio.audioWorklet.addModule('mixer.js'); node = new AudioWorkletNode(audio, 'mixer', { numberOfInputs: 0, outputChannelCount: [2] }); node.connect(audio.destination); for (const m of queue) node.port.postMessage(m); queue = [] } catch (e) { console.warn('소리를 켤 수 없어요', e) }
  settle(); sfxReady = loadSfx(); TUNES.forEach(playTune)
}
/** 效果音都在一个文件里：art.js 的 SFX 是每一个的长度，48 kHz 单声道 16 位 */
async function loadSfx() {
  try {
    const all = new Int16Array(await (await fetch('효과음.bin')).arrayBuffer()); let at = 0
    node.port.postMessage({ banks: SFX.map(n => Float32Array.from(all.subarray(at, at += n), x => x / 32768)) })
  } catch (e) { console.warn(e) }
}
/** 背景音乐：要放时才读，整首循环；점수 모드 那首不循环，从指定的秒数开始 */
const TUNES = BGM.map(([name, secs, loop]) => ({ file: name + '.m4a', secs, loop, want: { on: -1, vol: 0, from: 0 }, src: null, gain: null, rest: 0, busy: false, at: 0 }))
const drop = t => { t.src.stop(); t.gain.disconnect(); t.src = null }
async function playTune(t) {
  if (!audio) return
  if (!t.src) {
    if (t.want.on !== 1 || t.busy) return
    t.busy = true; const asked = performance.now(); let b
    try { b = await audio.decodeAudioData(await (await fetch(t.file)).arrayBuffer()) } catch (e) { console.warn(e) }
    t.busy = false; if (!b || t.want.on !== 1) return
    t.gain = audio.createGain(); t.gain.gain.value = 0; t.gain.connect(audio.destination)
    const n = audio.createBufferSource(); n.buffer = b; n.loop = !!t.loop; n.loopEnd = t.secs; n.connect(t.gain); n.start(0, t.loop ? 0 : Math.max(0, t.want.from + (performance.now() - asked) / 1000)); t.src = n
  }
  const { on, vol } = t.want, now = audio.currentTime, g = t.gain.gain; clearTimeout(t.rest)
  g.cancelScheduledValues(now); g.setTargetAtTime(on === 1 ? vol : 0, now, 0.1)
  if (on === 1) t.src.playbackRate.value = 1
  else if (on < 0 && !vol) drop(t)
  else t.rest = setTimeout(() => { if (on === 0) t.src.playbackRate.value = 0; else drop(t) }, 600)
}
/** 浏览器只允许在点按之后出声 */
let tapped = false
function settle() { if (!audio) return; if (wanted && tapped && !document.hidden) { if (audio.state !== 'running') audio.resume().catch(() => {}) } else if (audio.state === 'running') audio.suspend().catch(() => {}) }

// ───────── 存档 ─────────
const SAVE = 'tinggyeora.'; let loaded
const put = (k, v) => { try { localStorage.setItem(SAVE + k, v) } catch (e) { console.warn(e) } }
const text = (p, n) => new TextDecoder().decode(mem().slice(p, p + n))

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const meter = make(1, 1).getContext('2d'); let meterFont = ''
const web = {
  flush, str: (p, n) => strings.push(text(p, n)) - 1, forget: () => { strings = [] },
  measure: (s, w) => { const f = `${w} 100px ${FACE}`; if (f !== meterFont) meter.font = meterFont = f; return meter.measureText(strings[s]).width / 100 },
  asset: s => names.get(strings[s]) ?? -1, width: i => pics[i].width, height: i => pics[i].height,
  cut: (i, x, y, w, h, size, gray) => { const t = make(size, size * h / w), g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(pics[i], x, y, w, h, 0, 0, t.width, t.height); if (gray) { const d = g.getImageData(0, 0, t.width, t.height), a = d.data; for (let k = 0; k < a.length; k += 4) { const l = a[k] * .3 + a[k + 1] * .59 + a[k + 2] * .11; for (let j = 0; j < 3; j++) a[k + j] = l * .72 + a[k + j] * .12 } g.putImageData(d, 0, 0) } return keep(t) },
  surface: (w, h) => keep(make(w, h)),
  load: k => { let v = null; try { v = localStorage.getItem(SAVE + strings[k]) } catch {} if (v == null) return -1; loaded = new TextEncoder().encode(v); return loaded.length }, loaded: p => mem().set(loaded, p),
  save: (k, p, n) => put(strings[k], text(p, n)), erase: k => { try { localStorage.removeItem(SAVE + strings[k]) } catch {} },
  gate: on => { if (on) gated = true; else dropTrain() },
  rate: () => dpr, zone: () => -new Date().getTimezoneOffset(), calm: () => calm.matches ? 1 : 0,
  audio: on => { wanted = !!on; settle() }, sounding: () => audio && node && audio.state === 'running' ? 1 : 0, audioRate: () => audio ? audio.sampleRate : 48000, clock: () => audio ? audio.currentTime * audio.sampleRate : 0,
  music: (i, on, vol, from) => { TUNES[i].want = { on, vol, from }; playTune(TUNES[i]) },
  volume: v => node ? node.port.postMessage(v) : queue.push(v), voice: (p, n) => node && node.port.postMessage(new Float64Array(wasm.memory.buffer, p, n).slice()),
  // 不支持的浏览器（iOS Safari、多数桌面）静默跳过；-1 = 失败的双短震
  vibrate: ms => { try { if (canBuzz() && navigator.userActivation?.hasBeenActive !== false && tapped) navigator.vibrate(ms < 0 ? [40, 40, 40] : ms) } catch {} }, buzzes: () => canBuzz() ? 1 : 0,
}
function canBuzz() { return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' }
// Swift 运行库要的系统调用：时钟、随机数、报错输出
const wasi = {
  clock_time_get: (id, _, p) => { new DataView(wasm.memory.buffer).setBigUint64(p, BigInt(Math.round((id === 0 ? Date.now() : performance.now()) * 1e6)), true); return 0 },
  clock_res_get: (_, p) => { new DataView(wasm.memory.buffer).setBigUint64(p, 1000000n, true); return 0 },
  random_get: (p, n) => { for (let i = 0; i < n; i += 65536) crypto.getRandomValues(mem().subarray(p + i, p + Math.min(n, i + 65536))); return 0 },
  fd_write: (fd, iov, n, out) => { const v = new DataView(wasm.memory.buffer); let s = '', t = 0; for (let i = 0; i < n; i++) { const p = v.getUint32(iov + i * 8, true), l = v.getUint32(iov + i * 8 + 4, true); s += text(p, l); t += l } if (s.trim()) console.error(s); v.setUint32(out, t, true); return 0 },
  environ_sizes_get: (a, b) => { const v = new DataView(wasm.memory.buffer); v.setUint32(a, 0, true); v.setUint32(b, 0, true); return 0 }, environ_get: () => 0,
  args_sizes_get: (a, b) => { const v = new DataView(wasm.memory.buffer); v.setUint32(a, 0, true); v.setUint32(b, 0, true); return 0 }, args_get: () => 0,
  fd_prestat_get: () => 8, sched_yield: () => 0, proc_exit: k => { throw Error('exit ' + k) },
}

// ───────── 大小：电脑和平板上按手机比例居中 ─────────
function resize() {
  const W = innerWidth, H = innerHeight, w = W > H * 0.72 ? Math.round(H * 0.5) : W, s = getComputedStyle(pad), px = k => parseFloat(s[k]) || 0
  view = { x: Math.round((W - w) / 2), y: 0, w, h: H }; dpr = Math.min(3, devicePixelRatio || 1)
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(H * dpr); canvas.style.cssText = `left:${view.x}px;top:0;width:${w}px;height:${H}px`
  base = [dpr, 0, 0]; c = page; c.setTransform(1, 0, 0, 1, 0, 0); c.save(); font = ''
  const side = w === W; wasm.resize(w, H, px('paddingTop'), side ? px('paddingRight') : 0, px('paddingBottom'), side ? px('paddingLeft') : 0)
}

let last = -1e9, dead = false
function frame(t) {
  if (dead) return
  requestAnimationFrame(frame)
  // 120 Hz 的屏幕也只跑 60 帧
  if (t - last < 10) return
  last = t; guard(() => wasm.frame(t / 1000))
}
function guard(f) { try { return f() } catch (e) { dead = true; console.error(e); $('load').className = ''; $('load').style.opacity = ''; $('load').style.display = 'flex'; $('bar').style.display = 'none'; $('say').innerHTML = '잠깐 멈췄어요<br>여기를 누르면 다시 시작해요'; $('load').onclick = () => location.reload() } }

async function boot() {
  const list = Object.keys(ART).filter(n => !ART[n][2]), total = list.reduce((s, n) => s + ART[n][1], ART['#wasm']); let got = 0
  const step = n => { got += n; $('bar').firstChild.style.width = Math.min(100, 4 + got / total * 96) + '%' }
  const code = (async () => {
    const r = await fetch('game.wasm'), parts = [], reader = r.body.getReader(); let n = 0
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; if (n <= ART['#wasm']) step(value.length) }
    const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length }
    return (await WebAssembly.instantiate(all, { web, wasi_snapshot_preview1: new Proxy(wasi, { get: (o, k) => o[k] || (() => 52) }) })).instance.exports
  })()
  const first = list.filter(n => n !== '#wasm')
  await Promise.all([code.then(x => { wasm = x }), ...first.map(n => picture(n).then(() => step(ART[n][1])))])
  wasm._initialize?.(); await sound(); resize(); wasm.start(performance.now() / 1000)
  if (gated) await openGate()
  else requestAnimationFrame(t => { frame(t); $('load').style.display = 'none' })
  addEventListener('resize', () => guard(resize)); visualViewport?.addEventListener('resize', () => guard(resize))
  // 主题背景后面慢慢下，不耽误开始
  for (const n in ART) if (ART[n][2] && n !== '#wasm') { await picture(n).catch(() => {}); guard(() => wasm.refresh()) }
}

// ───────── 开场 ─────────
let gated = false
const wait = ms => new Promise(r => setTimeout(r, ms))
/** 点按之前浏览器不让出声：停在加载页，等玩家点一下，声音开了再让列车进站 */
async function openGate() {
  await Promise.race([sfxReady, wait(5000)])
  requestAnimationFrame(frame)
  const box = $('load'); box.className = 'gate'
  box.onclick = async () => {
    box.onclick = null; wake()
    if (audio && wanted) await Promise.race([audio.resume().catch(() => {}), wait(500)])
    guard(() => wasm.go()); if (dead) return
    box.style.opacity = 0; await wait(170); if (!dead) { box.style.display = 'none'; box.className = ''; box.style.opacity = '' }
  }
}
/** 播完了：列车的大图不再用，把内存还回去 */
function dropTrain() { for (const [n, i] of names) if (n.startsWith('opening-')) pics[i] = make(1, 1) }

// ───────── 触摸 ─────────
const at = (k, id, e) => { if (wasm && !dead) guard(() => wasm.touch(k, id, e.clientX - view.x, e.clientY - view.y, performance.now() / 1000)) }
const wake = () => { tapped = true; settle() }
for (const [name, k] of [['touchstart', 0], ['touchmove', 1], ['touchend', 2], ['touchcancel', 3]]) canvas.addEventListener(name, e => { e.preventDefault(); if (k !== 1) wake(); for (const t of e.changedTouches) at(k, t.identifier & 0x7fffffff, t) }, { passive: false })
if (!('ontouchstart' in window)) {
  let held = false
  canvas.addEventListener('pointerdown', e => { if (e.button) return; held = true; canvas.setPointerCapture(e.pointerId); wake(); at(0, 1, e) }); canvas.addEventListener('pointermove', e => held && at(1, 1, e))
  canvas.addEventListener('pointerup', e => { if (held) { held = false; wake(); at(2, 1, e) } }); canvas.addEventListener('pointercancel', e => { if (held) { held = false; at(3, 1, e) } })
  canvas.addEventListener('wheel', e => { const h = held; at(0, 9, e); at(1, 9, { clientX: e.clientX, clientY: e.clientY - e.deltaY }); at(3, 9, e); held = h }, { passive: true })
}
for (const n of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart', 'dblclick']) document.addEventListener(n, e => e.preventDefault())
const phase = k => { if (wasm && !dead) guard(() => wasm.phase(k)) }
document.addEventListener('visibilitychange', () => { phase(document.hidden ? 0 : 1); settle() })
addEventListener('pagehide', () => phase(0)); addEventListener('pageshow', e => e.persisted && phase(1))
calm.addEventListener?.('change', () => location.reload())
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {})
boot().catch(e => { console.error(e); $('bar').style.display = 'none'; $('say').innerHTML = '연결이 끊겼어요<br>여기를 누르면 다시 시도해요'; $('load').onclick = () => location.reload() })
