
document.addEventListener("DOMContentLoaded", () => {
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  // Mobile navigation
  const menuToggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");

  if (menuToggle && nav) {
    menuToggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(open));
    });

    nav.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        nav.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Collection filters
  const filterButtons = document.querySelectorAll(".filter-button");
  const productCards = document.querySelectorAll(".product-card");

  filterButtons.forEach(button => {
    button.addEventListener("click", () => {
      filterButtons.forEach(item => item.classList.remove("active"));
      button.classList.add("active");

      const filter = button.dataset.filter;

      productCards.forEach(card => {
        card.hidden = filter !== "all" && card.dataset.category !== filter;
      });
    });
  });

  // Contact form submission
  const contactForm = document.getElementById("contact-form");

  if (contactForm) {
    contactForm.addEventListener("submit", async event => {
      event.preventDefault();

      const status = document.getElementById("contact-status");
      const button = contactForm.querySelector('button[type="submit"]');

      status.textContent = "Sending…";
      button.disabled = true;

      try {
        const response = await fetch(contactForm.action, {
          method: "POST",
          body: new FormData(contactForm),
          headers: { "Accept": "application/json" }
        });

        if (!response.ok) throw new Error("Submission failed.");

        contactForm.reset();
        status.textContent = "Thank you. Your message has been submitted.";
      } catch (error) {
        status.textContent = "Message could not be sent. Please email vellero.co@gmail.com.";
      } finally {
        button.disabled = false;
      }
    });
  }

  // Display selected 3D model and validate its file type and size
  const modelInput = document.getElementById("model-file");
  const fileName = document.getElementById("file-name");

  if (modelInput && fileName) {
    modelInput.addEventListener("change", () => {
      const file = modelInput.files && modelInput.files[0];

      if (!file) {
        fileName.textContent = "No file selected";
        return;
      }

      const allowed = [".stl", ".3mf", ".obj"];
      const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();

      if (!allowed.includes(extension)) {
        modelInput.value = "";
        fileName.textContent = "Unsupported file type. Choose STL, 3MF, or OBJ.";
        return;
      }

      if (file.size > 25 * 1024 * 1024) {
        modelInput.value = "";
        fileName.textContent = "File is over 25 MB. Please choose a smaller file.";
        return;
      }

      fileName.textContent =
        `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MB`;
    });
  }

  // 3D printing quote request
  const printForm = document.getElementById("print-form");

  if (printForm) {
    printForm.addEventListener("submit", async event => {
      event.preventDefault();

      const status = document.getElementById("print-status");
      const button = document.getElementById("print-submit");
      const file = modelInput && modelInput.files && modelInput.files[0];

      if (!file) {
        status.textContent = "Please select your 3D model file.";
        return;
      }

      if (file.size > 25 * 1024 * 1024) {
        status.textContent = "The selected file exceeds the 25 MB limit.";
        return;
      }

      status.textContent = "Submitting your request…";
      button.disabled = true;

      try {
        const response = await fetch(printForm.action, {
          method: "POST",
          body: new FormData(printForm),
          headers: { "Accept": "application/json" }
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
          const detail = result.errors
            ? result.errors.map(item => item.message).join(" ")
            : "The request could not be submitted.";

          throw new Error(detail);
        }

        printForm.reset();

        if (fileName) {
          fileName.textContent = "No file selected";
        }

        status.textContent =
          "Request received. Vellero will review the model and follow up with a quote.";

      } catch (error) {
        status.textContent =
          `${error.message} Check that file uploads are enabled for your Formspree form, or email vellero.co@gmail.com.`;
      } finally {
        button.disabled = false;
      }
    });
  }
});
