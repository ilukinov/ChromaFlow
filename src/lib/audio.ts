let audioContext: AudioContext | null = null;

export const playBeep = async (count: number = 1) => {
  if (!audioContext) {
    audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  }

  if (audioContext.state === 'suspended') {
    await audioContext.resume();
  }

  const playSingleBeep = (startTime: number) => {
    if (!audioContext) return;
    const oscillator = audioContext!.createOscillator();
    const gainNode = audioContext!.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext!.destination);

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, startTime); // A5

    gainNode.gain.setValueAtTime(0, startTime);
    gainNode.gain.linearRampToValueAtTime(0.1, startTime + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.01, startTime + 0.1);

    oscillator.start(startTime);
    oscillator.stop(startTime + 0.1);
  };

  const now = audioContext.currentTime;
  for (let i = 0; i < count; i++) {
    playSingleBeep(now + i * 0.2);
  }
};
