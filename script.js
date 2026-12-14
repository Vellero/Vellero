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
      menuToggle.setAttribute(
        "aria-label",
        open ? "Close navigation" : "Open navigation"
      );
    });

    nav.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        nav.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-label", "Open navigation");
      });
    });
  }

  // Collection filters
  const filterButtons = document.querySelectorAll(".filter-button");
  const productCards = document.querySelectorAll(".product-card");

  filterButtons.forEach(button => {
    button.addEventListener("click", () => {
      const filter = button.dataset.filter;

      filterButtons.forEach(item => item.classList.remove("active"));
      button.classList.add("active");

      productCards.forEach(card => {
        const category = card.dataset.category;
        card.hidden = filter !== "all" && category !== filter;
      });
    });
  });

  // General contact form
  const contactForm = document.getElementById("contact-form");

  if (contactForm) {
    contactForm.addEventListener("submit", async event => {
      event.preventDefault();

      const button = contactForm.querySelector('[type="submit"]');
      const status = contactForm.querySelector(".form-status");

      if (button) button.disabled = true;
      if (status) status.textContent = "Sending your message...";

      try {
        const response = await fetch(contactForm.action, {
          method: "POST",
          body: new FormData(contactForm),
          headers: { Accept: "application/json" }
        });

        if (!response.ok) throw new Error("Message could not be sent.");

        if (status) status.textContent = "Thank you. Your message has been sent.";
        contactForm.reset();
      } catch (error) {
        if (status) {
          status.textContent =
            "Something went wrong. Please try again or email vellero.co@gmail.com.";
        }
      } finally {
        if (button) button.disabled = false;
      }
    });
  }

  // 3D printing quote form
  const printForm = document.getElementById("print-form");
  const modelFile = document.getElementById("model-file");
  const fileName = document.getElementById("file-name");
  const printStatus = document.getElementById("print-status");
  const printSubmit = document.getElementById("print-submit");
  const analysisField = document.getElementById("model-analysis-data");

  const allowedExtensions = ["stl", "3mf", "obj"];
  const maxFileSize = 25 * 1024 * 1024;

  if (modelFile) {
    modelFile.addEventListener("change", () => {
      const file = modelFile.files && modelFile.files[0];

      if (!file) {
        if (fileName) fileName.textContent = "No file selected";
        if (analysisField) analysisField.value = "";
        return;
      }

      const extension = file.name.split(".").pop().toLowerCase();

      if (!allowedExtensions.includes(extension)) {
        alert("Please upload an STL, 3MF, or OBJ file.");
        modelFile.value = "";
        if (fileName) fileName.textContent = "No file selected";
        if (analysisField) analysisField.value = "";
        return;
      }

      if (file.size > maxFileSize) {
        alert("Your file is larger than 25 MB. Please choose a smaller file.");
        modelFile.value = "";
        if (fileName) fileName.textContent = "No file selected";
        if (analysisField) analysisField.value = "";
        return;
      }

      if (fileName) {
        fileName.textContent =
          `${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`;
      }

      if (analysisField) analysisField.value = "";
    });
  }

  if (printForm) {
    printForm.addEventListener("submit", async event => {
      event.preventDefault();

      if (!printForm.reportValidity()) return;

      const file = modelFile?.files?.[0];

      if (!file) {
        if (printStatus) printStatus.textContent = "Please select a 3D model.";
        return;
      }

      if (!analysisField || !analysisField.value) {
        if (printStatus) {
          printStatus.textContent =
            "Please wait for your 3D model to finish analyzing before submitting.";
        }
        return;
      }

      if (printSubmit) {
        printSubmit.disabled = true;
        printSubmit.textContent = "Submitting request...";
      }

      if (printStatus) printStatus.textContent = "Sending your quote request...";

      try {
        const response = await fetch(printForm.action, {
          method: "POST",
          body: new FormData(printForm),
          headers: { Accept: "application/json" }
        });

        if (!response.ok) {
          let message = "Your request could not be submitted.";
          try {
            const result = await response.json();
            if (result.errors) {
              message = result.errors.map(item => item.message).join(" ");
            }
          } catch (_) {}
          throw new Error(message);
        }

        if (printStatus) {
          printStatus.textContent =
            "Your quote request has been submitted. Vellero will review your model and follow up.";
        }

        printForm.reset();

        if (fileName) fileName.textContent = "No file selected";
        if (analysisField) analysisField.value = "";

        // Reset the 3D viewer after successful submission.
        window.dispatchEvent(new Event("vcm-reset-model"));
      } catch (error) {
        if (printStatus) {
          printStatus.textContent =
            `${error.message} You can also contact vellero.co@gmail.com.`;
        }
      } finally {
        if (printSubmit) {
          printSubmit.disabled = false;
          printSubmit.innerHTML = 'Submit quote request <span>↗</span>';
        }
      }
    });
  }
});
