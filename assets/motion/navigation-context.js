(() => {
  const destinations = {
    "project-section": {
      href: "/index.html#projects",
      label: "Back to selected projects",
    },
    "all-projects": {
      href: "/projects/",
      label: "Back to all projects",
    },
    "app-section": {
      href: "/index.html#apps",
      label: "Back to apps",
    },
    "all-apps": {
      href: "/apps/",
      label: "Back to all apps",
    },
    "blog-section": {
      href: "/index.html#blog",
      label: "Back to Blog",
    },
    "all-blogs": {
      href: "/blog/",
      label: "Back to all blogs",
    },
  };

  const link = document.querySelector("[data-context-return]");
  if (!link) return;

  const params = new URLSearchParams(window.location.search);
  const destination = destinations[params.get("return")]
    ?? destinations[link.dataset.returnDefault];
  if (!destination) return;

  link.href = destination.href;
  link.textContent = destination.label;

  const archiveLink = document.querySelector("[data-archive-link]");
  if (!archiveLink) return;

  const returnUrl = new URL(destination.href, window.location.href);
  const archiveUrl = new URL(archiveLink.href, window.location.href);
  if (returnUrl.href === archiveUrl.href) {
    link.closest(".blog-post-footer")?.remove();
  }
})();
