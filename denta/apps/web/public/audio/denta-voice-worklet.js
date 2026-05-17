class DentaVoiceWorklet extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) {
      return true;
    }
    let sum = 0;
    for (let index = 0; index < channel.length; index += 1) {
      sum += channel[index] * channel[index];
    }
    const level = Math.min(1, Math.sqrt(sum / channel.length) / 0.12);
    const pcm = new Int16Array(channel.length);
    for (let index = 0; index < channel.length; index += 1) {
      const clamped = Math.max(-1, Math.min(1, channel[index]));
      pcm[index] = clamped < 0 ? clamped * 32768 : clamped * 32767;
    }
    this.port.postMessage({ level, pcm }, [pcm.buffer]);
    return true;
  }
}

registerProcessor("denta-voice-worklet", DentaVoiceWorklet);
