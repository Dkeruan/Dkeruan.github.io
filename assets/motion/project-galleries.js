(() => {
  const galleries = Array.from(document.querySelectorAll("[data-project-gallery]"));
  if (!galleries.length) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const interval = 6800;
  const states = [];

  galleries.forEach((gallery) => {
    const slides = Array.from(gallery.querySelectorAll(".project-slide"));
    if (slides.length < 2) return;

    const controls = Array.from(gallery.querySelectorAll("[data-slide-to]"));
    const counter = gallery.querySelector(".project-gallery-count");
    const controlGroup = gallery.querySelector(".project-gallery-controls");
    const state = {
      gallery,
      slides,
      controls,
      counter,
      index: Math.max(0, slides.findIndex((slide) => slide.classList.contains("is-active"))),
      visible: false,
      hovered: false,
      focused: false,
      timer: 0,
    };

    const stop = () => {
      window.clearTimeout(state.timer);
      state.timer = 0;
    };

    const show = (nextIndex) => {
      state.index = (nextIndex + slides.length) % slides.length;
      slides.forEach((slide, slideIndex) => {
        const isActive = slideIndex === state.index;
        slide.classList.toggle("is-active", isActive);
        slide.setAttribute("aria-hidden", String(!isActive));
      });
      controls.forEach((control, controlIndex) => {
        control.setAttribute("aria-pressed", String(controlIndex === state.index));
      });
      if (counter) {
        const current = String(state.index + 1).padStart(2, "0");
        const total = String(slides.length).padStart(2, "0");
        counter.textContent = `${current} / ${total}`;
      }
    };

    const schedule = () => {
      stop();
      if (
        reducedMotion.matches ||
        document.hidden ||
        !state.visible ||
        state.hovered ||
        state.focused
      ) {
        return;
      }
      state.timer = window.setTimeout(() => {
        show(state.index + 1);
        schedule();
      }, interval);
    };
    state.schedule = schedule;

    controls.forEach((control) => {
      control.addEventListener("click", () => {
        show(Number(control.dataset.slideTo));
        schedule();
      });
    });

    controlGroup?.addEventListener("keydown", (event) => {
      const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (!direction) return;
      event.preventDefault();
      const nextIndex = (state.index + direction + controls.length) % controls.length;
      controls[nextIndex]?.focus();
      show(nextIndex);
    });

    gallery.addEventListener("pointerenter", () => {
      state.hovered = true;
      stop();
    });
    gallery.addEventListener("pointerleave", () => {
      state.hovered = false;
      schedule();
    });
    gallery.addEventListener("focusin", () => {
      state.focused = true;
      stop();
    });
    gallery.addEventListener("focusout", (event) => {
      if (!gallery.contains(event.relatedTarget)) {
        state.focused = false;
        schedule();
      }
    });

    show(state.index);
    states.push(state);
  });

  if (!states.length) return;

  const scheduleAll = () => states.forEach((state) => state.schedule());
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const state = states.find((candidate) => candidate.gallery === entry.target);
        if (!state) return;
        state.visible = entry.isIntersecting && entry.intersectionRatio >= 0.25;
        state.schedule();
      });
    }, { threshold: [0, 0.25] });
    states.forEach((state) => observer.observe(state.gallery));
  } else {
    states.forEach((state) => {
      state.visible = true;
      state.schedule();
    });
  }

  document.addEventListener("visibilitychange", scheduleAll);
  if (typeof reducedMotion.addEventListener === "function") {
    reducedMotion.addEventListener("change", scheduleAll);
  } else {
    reducedMotion.addListener(scheduleAll);
  }
})();
