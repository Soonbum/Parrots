import { Listener, call, envelope, parrotize } from './dsp.js';

const WORKLET = `registerProcessor('tap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1024);this.n=0}
process(i){const c=i[0][0];if(c)for(const v of c){this.b[this.n++]=v;if(this.n===1024){this.port.postMessage(this.b.slice());this.n=0}}return true}})`;

export class MicError extends Error { constructor(kind) { super(kind); this.kind = kind; } }

export class ParrotAudio {
  constructor() { this.now = new Map(); this.level = 0; this.on = false; this.busy = false; this.last = null; this.run = 0; this.onState = () => {}; this.getBirds = () => []; this.together = false; }

  async ctx() {
    if (!this.ac) {
      this.ac = new (window.AudioContext || window.webkitAudioContext)();
      const comp = this.ac.createDynamicsCompressor(); this.out = this.ac.createGain(); this.out.gain.value = 0.95; this.out.connect(comp); comp.connect(this.ac.destination);
    }
    if (this.ac.state !== 'running') await this.ac.resume();
    return this.ac;
  }

  async listen() {
    const media = navigator.mediaDevices?.getUserMedia; if (!media) throw new MicError('unsupported');
    const ac = await this.ctx();
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch { /* 지원하지 않는 브라우저 */ }
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { throw new MicError(e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'denied' : e.name === 'NotFoundError' ? 'missing' : 'failed'); }
    if (!this.loaded) { const u = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })); await ac.audioWorklet.addModule(u); URL.revokeObjectURL(u); this.loaded = true; }
    this.src = ac.createMediaStreamSource(this.stream); this.tap = new AudioWorkletNode(ac, 'tap', { numberOfOutputs: 0 }); this.src.connect(this.tap);
    this.vad = new Listener(ac.sampleRate, (x) => { this.last = x; this.repeat(); });
    this.tap.port.onmessage = (e) => { if (this.busy || !this.on) { this.level = 0; return; } this.level = this.vad.push(e.data); };
    this.on = true; this.onState();
    this.stream.getAudioTracks()[0].onended = () => this.stop();
  }
  stop() { this.on = false; this.level = 0; this.src?.disconnect(); this.tap?.port.close(); this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.vad?.reset(); this.onState(); }

  play(id, x, sr, when = 0) {
    const ac = this.ac, b = ac.createBuffer(1, x.length, sr); b.copyToChannel(x, 0);
    const n = ac.createBufferSource(); n.buffer = b; n.connect(this.out); const t0 = ac.currentTime + 0.03 + when; n.start(t0);
    const rec = { t0, env: envelope(x, sr), n }; 
    return new Promise((done) => { n.onended = () => { if (this.now.get(id) === rec) this.now.delete(id); done(); }; this.now.set(id, rec); });
  }
  hush() { this.run++; for (const r of this.now.values()) { try { r.n.stop(); } catch { /* 이미 끝남 */ } } this.now.clear(); this.busy = false; }

  // 마지막으로 들은 말을 새들이 따라 한다
  async repeat(only) {
    if (!this.last) return; this.hush(); const run = this.run, ac = await this.ctx(), sr = ac.sampleRate; this.busy = true; this.onState();
    const birds = this.getBirds().filter((b) => !only || b.id === only);
    const make = (b) => parrotize(this.last, sr, b.look.voice);
    await new Promise((r) => setTimeout(r, 180));
    if (this.together) await Promise.all(birds.map((b) => [b.id, make(b)]).map(([id, x], i) => this.play(id, x, sr, i * 0.09)));
    else for (const b of birds) { if (run !== this.run) return; const x = make(b); await this.play(b.id, x, sr); await new Promise((r) => setTimeout(r, 160)); }
    if (run !== this.run) return; await new Promise((r) => setTimeout(r, 250));
    if (run !== this.run) return; this.busy = false; this.vad?.reset(); this.onState();
  }
  async chirp(b) {
    if (this.busy) return; const ac = await this.ctx(), run = this.run; this.busy = true; this.onState(); await this.play(b.id, call(ac.sampleRate, b.look.voice), ac.sampleRate);
    if (run === this.run) { this.busy = false; this.vad?.reset(); this.onState(); }
  }
  mouth(id) { const r = this.now.get(id); if (!r) return 0; const t = this.ac.currentTime - r.t0; return t < 0 ? 0 : r.env[Math.floor(t / 0.02)] ?? 0; }
}
