(() => {
  const lightbox = document.querySelector("#artwork-lightbox");
  const closeButton = lightbox?.querySelector(".artwork-lightbox-close");

  if (!lightbox || !closeButton) return;

  document.querySelectorAll("[data-artwork-zoom]").forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const image = trigger.querySelector("img");
      if (!image) return;

      const enlargedImage = document.createElement("img");
      enlargedImage.className = "artwork-lightbox-image";
      enlargedImage.src = image.currentSrc || image.src;
      enlargedImage.alt = image.alt;
      lightbox.append(enlargedImage);
      lightbox.showModal();
    });
  });

  closeButton.addEventListener("click", () => lightbox.close());
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) lightbox.close();
  });
  lightbox.addEventListener("close", () => {
    lightbox.querySelector(".artwork-lightbox-image")?.remove();
  });
})();
