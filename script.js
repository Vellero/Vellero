document.addEventListener("DOMContentLoaded", () => {
  // Current year
  const year = document.getElementById("year");

  if (year) {
    year.textContent = new Date().getFullYear();
  }

  // Mobile navigation
  const menuToggle = document.getElementById("menuToggle");
  const navigation = document.getElementById("navigation");

  if (menuToggle && navigation) {
    menuToggle.addEventListener("click", () => {
      const isOpen = navigation.classList.toggle("open");

      menuToggle.setAttribute("aria-expanded", String(isOpen));
      menuToggle.setAttribute(
        "aria-label",
        isOpen ? "Close navigation" : "Open navigation"
      );
    });

    navigation.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        navigation.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // VCM file selection
  // This works independently from the 3D viewer.
  const modelFile = document.getElementById("modelFile");
  const fileName = document.getElementById("fileName");
  const fileStatus = document.getElementById("fileStatus");

  if (modelFile && fileName) {
    modelFile.addEventListener("change", () => {
      const file = modelFile.files?.[0];

      if (!file) {
        fileName.textContent = "No file selected";

        if (fileStatus) {
          fileStatus.textContent = "";
        }

        return;
      }

      const allowedExtensions = ["stl", "obj", "3mf"];
      const extension = file.name.split(".").pop().toLowerCase();

      if (!allowedExtensions.includes(extension)) {
        modelFile.value = "";
        fileName.textContent = "Unsupported file type";

        if (fileStatus) {
          fileStatus.textContent =
            "Please select an STL, OBJ, or 3MF file.";
        }

        return;
      }

      if (file.size > 25 * 1024 * 1024) {
        modelFile.value = "";
        fileName.textContent = "File too large";

        if (fileStatus) {
          fileStatus.textContent =
            "Your file must be smaller than 25 MB.";
        }

        return;
      }

      fileName.textContent = file.name;

      if (fileStatus) {
        fileStatus.textContent = "File selected successfully.";
      }
    });
  }

  // General contact form
  const contactForm = document.getElementById("contactForm");
  const contactStatus = document.getElementById("contactStatus");

  if (contactForm && contactStatus) {
    contactForm.addEventListener("submit", async event => {
      event.preventDefault();

      const button = contactForm.querySelector(
        'button[type="submit"]'
      );

      const originalText = button.textContent;

      button.disabled = true;
      button.textContent = "Sending...";

      try {
        const response = await fetch(
          "https://formspree.io/f/xdezgaea",
          {
            method: "POST",
            body: new FormData(contactForm),
            headers: {
              Accept: "application/json"
            }
          }
        );

        if (!response.ok) {
          throw new Error("Submission failed.");
        }

        contactForm.reset();

        contactStatus.textContent =
          "Your message has been submitted successfully.";

      } catch (error) {
        contactStatus.textContent =
          "Unable to send your message. Please try again.";
      } finally {
        button.disabled = false;
        button.textContent = originalText;
      }
    });
  }
});
