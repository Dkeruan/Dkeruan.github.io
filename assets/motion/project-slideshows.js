(() => {
  const galleries = Array.from(document.querySelectorAll("[data-project-slideshow]"));
  if (!galleries.length) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const interval = 5600;
  const states = galleries.map((gallery) => {
    const slides = Array.from(gallery.querySelectorAll(".project-slide"));
    if (slides.length < 2) return null;
    const controls = Array.from(gallery.querySelectorAll("[data-slide-to]"));
    const counter = gallery.querySelector(".project-gallery-count");
    const state = {
      gallery,
      slides,
      controls,
      counter,
      index: Math.max(0, slides.findIndex((slide) => slide.classList.contains("is-active"))),
      visible: false,
      hovered: false,
      focused: false,
      hasEnteredViewport: false,
      hasPresentedSlide: false,
      timer: 0,
    };

    const stop = () => {
      window.clearTimeout(state.timer);
      state.timer = 0;
    };

    const show = (nextIndex) => {
      const previousIndex = state.index;
      state.index = (nextIndex + slides.length) % slides.length;
      const activeImage = slides[state.index].querySelector("img");
      if (activeImage) {
        slides[state.index].style.setProperty(
          "--slide-image",
          `url(\"${activeImage.currentSrc || activeImage.src}\")`
        );
      }
      slides.forEach((slide, index) => {
        const isActive = index === state.index;
        slide.classList.toggle("is-active", isActive);
        slide.setAttribute("aria-hidden", String(!isActive));
      });
      controls.forEach((control, index) => {
        control.setAttribute("aria-pressed", String(index === state.index));
      });
      if (counter) {
        const current = String(state.index + 1).padStart(2, "0");
        const total = String(slides.length).padStart(2, "0");
        counter.textContent = `${current} / ${total}`;
      }
      if (state.hasPresentedSlide && previousIndex !== state.index && activeImage) {
        window.PORTFOLIO_ASCII_EFFECTS?.revealImage(activeImage);
      }
      state.hasPresentedSlide = true;
    };

    show(state.index);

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

    controls.forEach((control) => {
      control.addEventListener("click", () => {
        show(Number(control.dataset.slideTo));
        schedule();
      });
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

    state.show = show;
    state.stop = stop;
    state.schedule = schedule;
    return state;
  }).filter(Boolean);

  const scheduleAll = () => states.forEach((state) => state.schedule());
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const state = states.find((candidate) => candidate.gallery === entry.target);
        if (!state) return;
        state.visible = entry.isIntersecting && entry.intersectionRatio >= 0.25;
        if (state.visible && !state.hasEnteredViewport) {
          state.hasEnteredViewport = true;
          const image = slides[state.index].querySelector("img");
          if (image) window.PORTFOLIO_ASCII_EFFECTS?.revealImage(image);
        }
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
