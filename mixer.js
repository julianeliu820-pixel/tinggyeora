// 音频线程上的混音器：和 App 的 Play/Sound.swift 里的 Mixer 逐行对应
class Mixer extends AudioWorkletProcessor {
  constructor() { super(); this.live = []; this.volume = 0.5; this.seed = 1; this.port.onmessage = e => { const v = e.data; if (typeof v === 'number') { this.volume = v; return } if (this.live.length < 90) this.live.push({ wave: v[0], start: v[1], length: v[2], freq: v[3], freqK: v[4], freqEnd: v[5], gain: v[6], s: [[v[7], v[8], v[9]], [v[10], v[11], v[12]], [v[13], v[14], v[15]]], filter: v[16], cut: v[17], cutK: v[18], damp: v[19], phase: 0, z1: 0, z2: 0, n: 0 }) } }
  process(_, outs) {
    const out = outs[0][0], n = out.length, base = currentFrame
    for (let k = 0; k < this.live.length;) { const v = this.live[k]; if (v.start < base + n) this.mix(v, base, n, out); if (v.n >= v.length) { this.live[k] = this.live[this.live.length - 1]; this.live.pop() } else k++ }
    const vol = this.volume * 1.5
    for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * vol) * 0.8
    for (let c = 1; c < outs[0].length; c++) outs[0][c].set(out)
    return true
  }
  mix(v, base, count, out) {
    const rate = sampleRate
    for (let i = Math.max(0, v.start + v.n - base); i < count; i++) {
      if (v.n >= v.length) return
      let x = 0
      if (v.wave === 4) { let s = this.seed; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.seed = s >>> 0; x = this.seed / 2147483648 - 1 }
      else {
        const d = v.freq / rate; v.phase += d; if (v.phase >= 1) v.phase -= Math.floor(v.phase)
        const p = v.phase
        x = v.wave === 0 ? Math.sin(p * 2 * Math.PI) : v.wave === 1 ? (p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4) : v.wave === 3 ? 2 * p - 1 - blep(p, d) : (p < 0.5 ? 1 : -1) + blep(p, d) - blep(p < 0.5 ? p + 0.5 : p - 0.5, d)
        if (v.n < v.freqEnd) v.freq *= v.freqK
      }
      if (v.filter) {
        const g = Math.tan(Math.PI * Math.min(v.cut, rate * 0.45) / rate), a1 = 1 / (1 + g * (g + v.damp)), a2 = g * a1, a3 = g * a2
        const v3 = x - v.z2, b = a1 * v.z1 + a2 * v3, l = v.z2 + a2 * v.z1 + a3 * v3
        v.z1 = 2 * b - v.z1; v.z2 = 2 * l - v.z2; x = v.filter === 1 ? l : b * v.damp; v.cut *= v.cutK
      }
      out[i] += x * v.gain
      const s = v.n < v.s[0][0] ? v.s[0] : v.n < v.s[1][0] ? v.s[1] : v.s[2]
      v.gain = v.gain * s[1] + s[2]; v.n++
    }
  }
}
function blep(p, d) { if (p < d) { const t = p / d; return t + t - t * t - 1 } if (p > 1 - d) { const t = (p - 1) / d; return t * t + t + t + 1 } return 0 }
registerProcessor('mixer', Mixer)
