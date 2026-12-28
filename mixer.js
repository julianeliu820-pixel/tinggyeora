// 音频线程上的混音器：和 App 的 Play/Sound.swift 里的 Mixer 逐行对应
class Mixer extends AudioWorkletProcessor {
  constructor() {
    super(); this.live = []; this.volume = 0.5; this.banks = []
    this.port.onmessage = ({ data: v }) => {
      if (typeof v === 'number') this.volume = v
      else if (v.banks) this.banks = v.banks
      else if (v[0] === -1) { for (const o of this.live) if (o.bank === v[1]) o.drop = Math.max(o.drop, 1 / Math.max(1, v[2] * sampleRate)) }
      else { this.thin(v[1]); if (this.live.length < 64) this.live.push({ bank: v[0], group: v[1], start: v[2], gain: v[3], rate: v[4], loops: v[5] === 1, left: v[6], env: v[7], phase: 0, drop: 0, done: false }) }
    }
  }
  process(_, outs) {
    const out = outs[0][0], n = out.length, base = currentFrame
    for (const v of this.live) if (v.start < base + n) this.mix(v, base, n, out)
    if (this.live.some(v => v.done)) this.live = this.live.filter(v => !v.done)
    const vol = this.volume * 1.5
    for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * vol) * 0.8
    for (let c = 1; c < outs[0].length; c++) outs[0][c].set(out)
    return true
  }
  /** 同类已经有 4 个：让最早的那个很快淡掉 */
  thin(group) { const l = this.live.filter(v => v.group === group && !v.drop); if (l.length >= 4) l.reduce((a, b) => b.start < a.start ? b : a).drop = 1 / (0.012 * sampleRate) }
  mix(v, base, count, out) {
    const s = this.banks[v.bank], step = 48000 / sampleRate * v.rate
    if (!s) { v.done = true; return }
    for (let i = Math.max(0, v.start - base); i < count; i++) {
      if (v.loops && v.phase >= s.length) v.phase -= s.length
      const k = Math.floor(v.phase); if (k >= s.length || v.left <= 0) { v.done = true; return }
      const f = v.phase - k, next = k + 1 < s.length ? s[k + 1] : v.loops ? s[0] : 0
      out[i] += (s[k] * (1 - f) + next * f) * v.gain * v.env; v.phase += step
      if (v.drop) { v.env -= v.drop; if (v.env <= 0) { v.done = true; return } } else if (v.env < 1) v.env = Math.min(1, v.env + 1 / 240)
      if (v.loops && --v.left === 2400) v.drop = 1 / 2400
    }
  }
}
registerProcessor('mixer', Mixer)
