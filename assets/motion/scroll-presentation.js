(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!reducedMotion.matches && "IntersectionObserver" in window) {
    const revealTargets = document.querySelectorAll([
      ".section-heading",
      ".project-copy",
      ".project-gallery",
      ".skill-row",
      ".about-copy",
      ".about-artwork",
      ".contact-section h2",
      ".contact-section > div",
    ].join(","));
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-revealed");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -4% 0px" });
    revealTargets.forEach((target) => {
      if (target.closest(".projects-section, .about-section")) return;
      target.classList.add("scroll-reveal");
      observer.observe(target);
    });

  }

  const projectList = document.querySelector(".projects-section .project-list");
  const cards = Array.from(projectList?.querySelectorAll(":scope > .project-row") ?? []);
  if (cards.length < 2) return;
  projectList.classList.add("is-stacked");

  let frame = 0;
  const clamp = (value) => Math.min(1, Math.max(0, value));
  const smoothstep = (value) => value * value * (3 - 2 * value);

  function updateStack() {
    frame = 0;
    const canStack = window.innerWidth >= 811 && window.innerHeight >= 740 && !reducedMotion.matches;
    cards.forEach((card, index) => {
      let scale = 1;
      const nextCard = cards[index + 1];
      if (canStack && nextCard) {
        const nextTop = nextCard.getBoundingClientRect().top;
        const topOffset = Number.parseFloat(window.getComputedStyle(card).top) || 0;
        const travel = Math.max(1, window.innerHeight - topOffset);
        const progress = smoothstep(clamp((window.innerHeight - nextTop) / travel));
        scale = 1 - progress * 0.06;
      }
      card.style.setProperty("--stack-scale", scale.toFixed(4));
    });
  }

  function scheduleStackUpdate() {
    if (!frame) frame = window.requestAnimationFrame(updateStack);
  }

  window.addEventListener("scroll", scheduleStackUpdate, { passive: true });
  window.addEventListener("resize", scheduleStackUpdate, { passive: true });
  reducedMotion.addEventListener?.("change", scheduleStackUpdate);
  scheduleStackUpdate();
})();
