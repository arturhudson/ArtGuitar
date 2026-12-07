// ArtGuitar v5 — Multi-Channel Low-Latency AudioWorklet PCM Capture Processor
// Supports USB audio interfaces with Guitar on Ch1 (L), Ch2 (R / Hi-Z), Mono Sum, or Auto-Detect!
// Buffers 128-sample WebAudio quanta into deterministic 1024-sample blocks.

class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._mode = 'auto'; // 'auto' | 'ch0' | 'ch1' | 'mono'
    this._activeChannel = 0;
    this._switchVotes = 0;
    this._buf0 = new Float32Array(1024);
    this._buf1 = new Float32Array(1024);
    this._pos = 0;
    this.port.onmessage = (ev) => {
      const msg = ev && ev.data;
      if (msg && msg.type === 'setChannelMode') {
        const next = msg.mode;
        if (next === 'auto' || next === 'ch0' || next === 'ch1' || next === 'mono') {
          this._mode = next;
          this._switchVotes = 0;
          if (next === 'ch0') this._activeChannel = 0;
          else if (next === 'ch1') this._activeChannel = 1;
        }
      }
    };
  }

  process(inputs) {
    const channels = inputs && inputs[0];
    const ch0 = channels && channels[0];
    const ch1 = channels && channels[1];
    if (!ch0 || ch0.length === 0) {
      return true;
    }

    let offset = 0;
    while (offset < ch0.length) {
      const space = 1024 - this._pos;
      const take = Math.min(space, ch0.length - offset);
      this._buf0.set(ch0.subarray(offset, offset + take), this._pos);
      if (ch1 && ch1.length >= offset + take) {
        this._buf1.set(ch1.subarray(offset, offset + take), this._pos);
      } else {
        this._buf1.fill(0, this._pos, this._pos + take);
      }
      this._pos += take;
      offset += take;

      if (this._pos >= 1024) {
        let s0 = 0;
        let s1 = 0;
        for (let i = 0; i < 1024; i++) {
          const a = this._buf0[i];
          const b = this._buf1[i];
          s0 += a * a;
          s1 += b * b;
        }
        const rms0 = Math.sqrt(s0 / 1024);
        const rms1 = Math.sqrt(s1 / 1024);

        if (this._mode === 'auto') {
          const wantCh =
            rms1 > 0.002 && rms1 > rms0 * 2.2
              ? 1
              : rms0 > 0.002 && rms0 > rms1 * 2.2
              ? 0
              : this._activeChannel;
          if (wantCh !== this._activeChannel) {
            this._switchVotes += 1;
            if (this._switchVotes >= 3) {
              this._activeChannel = wantCh;
              this._switchVotes = 0;
            }
          } else {
            this._switchVotes = 0;
          }
        } else if (this._mode === 'ch0') {
          this._activeChannel = 0;
        } else if (this._mode === 'ch1') {
          this._activeChannel = 1;
        }

        const out = new Float32Array(1024);
        if (this._mode === 'mono') {
          for (let i = 0; i < 1024; i++) {
            out[i] = 0.5 * (this._buf0[i] + this._buf1[i]);
          }
        } else if (this._activeChannel === 1 && ch1) {
          out.set(this._buf1);
        } else {
          out.set(this._buf0);
        }

        this.port.postMessage(
          {
            samples: out,
            rms0,
            rms1,
            activeChannel: this._mode === 'mono' ? -1 : this._activeChannel,
          },
          [out.buffer]
        );
        this._pos = 0;
      }
    }
    return true;
  }
}

registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
