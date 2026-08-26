"use strict";
(() => {
  // src/client/auth.ts
  document.querySelectorAll("[data-captcha-refresh]").forEach((button) => {
    button.addEventListener("click", async () => {
      const box = button.closest("[data-captcha-box]");
      const image = box?.querySelector("[data-captcha-image]");
      if (!image) {
        return;
      }
      button.disabled = true;
      try {
        const response = await fetch("/captcha", { headers: { Accept: "application/json" } });
        if (!response.ok) {
          return;
        }
        const data = await response.json();
        if (data.image) {
          image.src = data.image;
        }
      } finally {
        button.disabled = false;
      }
    });
  });
})();
