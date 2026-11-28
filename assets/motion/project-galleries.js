(() => {
  const galleries = Array.from(document.querySelectorAll("[data-project-gallery]"));
  if (!galleries.length) return;

  galleries.forEach((gallery) => {
    const slides = Array.from(gallery.querySelectorAll(".project-slide"));
    if (slides.length < 2) return;

    const controls = Array.from(gallery.querySelectorAll("[data-slide-to]"));
    const counter = gallery.querySelector(".project-gallery-count");
    const controlGroup = gallery.querySelector(".project-gallery-controls");
    let index = Math.max(0, slides.findIndex((slide) => slide.classList.contains("is-active")));

    const show = (nextIndex) => {
      index = (nextIndex + slides.length) % slides.length;
      slides.forEach((slide, slideIndex) => {
        const isActive = slideIndex === index;
        slide.classList.toggle("is-active", isActive);
        slide.setAttribute("aria-hidden", String(!isActive));
      });
      controls.forEach((control, controlIndex) => {
        control.setAttribute("aria-pressed", String(controlIndex === index));
      });
      if (counter) {
        const current = String(index + 1).padStart(2, "0");
        const total = String(slides.length).padStart(2, "0");
        counter.textContent = `${current} / ${total}`;
      }
    };

    controls.forEach((control) => {
      control.addEventListener("click", () => show(Number(control.dataset.slideTo)));
    });

    controlGroup?.addEventListener("keydown", (event) => {
      const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (!direction) return;
      event.preventDefault();
      const nextIndex = (index + direction + controls.length) % controls.length;
      controls[nextIndex]?.focus();
      show(nextIndex);
    });

    show(index);
  });
})();
