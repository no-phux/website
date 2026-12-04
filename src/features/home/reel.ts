/** Use native playback once the visitor presses play, with no site media player dependency. */
export function wireReel(root: HTMLElement) {
  const choices = root.querySelectorAll<HTMLButtonElement>("[data-reel-choice]");
  const clips = Array.from(root.querySelectorAll<HTMLElement>(".clip"), (panel) => ({
    panel,
    video: panel.querySelector("video")!,
    play: panel.querySelector("button")!,
    error: panel.querySelector<HTMLElement>(".clip-error")!,
  }));

  const choose = (id: string) => {
    for (const { panel, video } of clips) {
      panel.hidden = panel.id !== id;
      if (panel.hidden) video.pause();
    }
    for (const choice of choices) {
      choice.setAttribute("aria-pressed", String(choice.dataset.reelChoice === id));
    }
  };

  const followHash = () => {
    const id = location.hash.slice(1);
    if (clips.some(({ panel }) => panel.id === id)) choose(id);
  };

  for (const { video, play, error } of clips) {
    video.controls = false;
    play.hidden = false;
    video.addEventListener("error", () => { error.hidden = false; });
    play.addEventListener("click", () => {
      play.hidden = true;
      video.controls = true;
      video.focus({ preventScroll: true });
      void video.play().catch(() => {
        if (!video.error) return;
        error.hidden = false;
      });
    });
  }

  for (const choice of choices) {
    choice.addEventListener("click", () => choose(choice.dataset.reelChoice!));
  }
  choose(clips[0]!.panel.id);
  followHash();
  addEventListener("hashchange", followHash);
  document.querySelector(".stage-reel")?.addEventListener("click", () => choose(clips[0]!.panel.id));
  root.querySelector<HTMLElement>(".reel-choices")!.hidden = false;
  root.dataset.ready = "";
}
