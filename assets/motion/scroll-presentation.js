(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!reducedMotion.matches && "IntersectionObserver" in window) {
    const revealTargets = Array.from(document.querySelectorAll([
      ".section-heading",
      ".project-copy",
      ".project-gallery",
      ".skill-row",
      ".about-copy",
      ".about-artwork",
      ".contact-section h2",
      ".contact-section > div",
    ].join(",")));
    let revealFrame = 0;
    const revealTarget = (target) => {
      target.classList.add("is-revealed");
      observer.unobserve(target);
    };
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        revealTarget(entry.target);
      });
    }, { threshold: 0.01, rootMargin: "0px 0px 18% 0px" });
    revealTargets.forEach((target) => {
      // Keep the app showcase readable during a fast scroll. A reveal that
      // starts only after a card crosses the viewport can finish after the
      // visitor has already reached the next section.
      if (target.closest(".projects-section, .apps-section, .about-section")) return;
      target.classList.add("scroll-reveal");
      observer.observe(target);
    });

    // A fast wheel or touch fling can move a tall app card through the viewport
    // between intersection callbacks. Reveal anything already passed so it is
    // present if the visitor scrolls back to that section.
    const revealPassedTargets = () => {
      revealFrame = 0;
      const revealBoundary = window.innerHeight * 1.08;
      revealTargets.forEach((target) => {
        if (target.classList.contains("scroll-reveal")
          && !target.classList.contains("is-revealed")
          && target.getBoundingClientRect().top <= revealBoundary) {
          revealTarget(target);
        }
      });
    };
    window.addEventListener("scroll", () => {
      if (revealFrame) return;
      revealFrame = window.requestAnimationFrame(revealPassedTargets);
    }, { passive: true });
    revealPassedTargets();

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
