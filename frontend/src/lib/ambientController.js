// Keep the user's latest choice authoritative while audio.play() is still pending.
export function createAmbientController(createPlayer) {
  let player;
  let requested = false;
  let revision = 0;
  let status = 'off';
  const listeners = new Set();
  const publish = (value) => {
    if (status === value) return;
    status = value;
    listeners.forEach((listener) => listener(value));
  };
  const getPlayer = () => {
    if (player) return player;
    player = createPlayer();
    player.addEventListener('playing', () => {
      if (requested) publish('playing');
      else player.pause();
    });
    player.addEventListener('pause', () => {
      if (requested) { requested = false; revision += 1; }
      if (status !== 'error') publish('off');
    });
    player.addEventListener('error', () => {
      if (!requested) return;
      requested = false;
      revision += 1;
      publish('error');
    });
    return player;
  };
  const setPlaying = async (value) => {
    const current = ++revision;
    requested = value;
    if (!value) {
      // pause() cancels a pending play request too; don't wait for its promise.
      player?.pause();
      publish('off');
      return false;
    }
    publish('loading');
    try {
      const audio = getPlayer();
      await audio.play();
      if (current !== revision || !requested) {
        if (!requested) audio.pause();
        return false;
      }
      publish('playing');
      return true;
    } catch {
      if (current === revision && requested) {
        requested = false;
        publish('error');
      }
      return false;
    }
  };
  return {
    status: () => status,
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    toggle: () => setPlaying(!requested),
    stop: () => setPlaying(false),
  };
}
