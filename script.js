
document.addEventListener("DOMContentLoaded", () => {
  const WHOP_URL = "https://whop.com/vellero/vhantom/";
  const FORMSPREE_URL = "https://formspree.io/f/xdezgaea";

  // Footer year
  const year = document.getElementById("year");
  if (year) {
    year.textContent = new Date().getFullYear();
  }

  // Mobile navigation
  const menuToggle = document.getElementById("menu-toggle");
  const navigation = document.getElementById("navigation");

  if (menuToggle && navigation) {
    menuToggle.addEventListener("click", () => {
      const isOpen = navigation.classList.toggle("active");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
    });

    navigation.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        navigation.classList.remove("active");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Product filters
  const filterButtons = document.querySelectorAll(".filter-button");
  const productCards = document.querySelectorAll(".product-card");

  filterButtons.forEach(button => {
    button.addEventListener("click", () => {
      const filter = button.dataset.filter;

      filterButtons.forEach(item => item.classList.remove("active"));
      button.classList.add("active");

      productCards.forEach(card => {
        const category = card.dataset.category;
        const visible = filter === "all" || category === filter;
        card.classList.toggle("is-hidden", !visible);
      });
    });
  });

  // Shopping bag
  const bagPanel = document.getElementById("bag-panel");
  const bagOverlay = document.getElementById("bag-overlay");
  const openBagButton = document.getElementById("open-bag");
  const closeBagButton = document.getElementById("close-bag");
  const continueShoppingButton = document.getElementById("continue-shopping");
  const bagItemsContainer = document.getElementById("bag-items");
  const bagCount = document.getElementById("bag-count");

  let bag = [];

  try {
    bag = JSON.parse(localStorage.getItem("velleroBag")) || [];
    if (!Array.isArray(bag)) bag = [];
  } catch {
    bag = [];
  }

  function saveBag() {
    try {
      localStorage.setItem("velleroBag", JSON.stringify(bag));
    } catch {
      // The bag still works for the current page session.
    }
  }

  function updateBag() {
    if (!bagItemsContainer || !bagCount) return;

    const totalItems = bag.reduce((total, item) => total + item.quantity, 0);
    bagCount.textContent = totalItems;

    if (bag.length === 0) {
      bagItemsContainer.innerHTML =
        '<p class="empty-bag">Your bag is currently empty.</p>';
      saveBag();
      return;
    }

    bagItemsContainer.innerHTML = bag.map(item => `
      <div class="bag-item">
        <div>
          <h3>${item.name}</h3>
          <p>Quantity: ${item.quantity}</p>
          <p>Pricing available on Whop</p>
        </div>
        <button class="remove-item" type="button" data-remove="${item.id}">
          Remove
        </button>
      </div>
    `).join("");

    bagItemsContainer.querySelectorAll("[data-remove]").forEach(button => {
      button.addEventListener("click", () => {
        bag = bag.filter(item => item.id !== button.dataset.remove);
        updateBag();
      });
    });

    saveBag();
  }

  function openBag() {
    if (!bagPanel || !bagOverlay) return;

    bagPanel.classList.add("open");
    bagPanel.setAttribute("aria-hidden", "false");
    bagPanel.removeAttribute("inert");
    bagOverlay.hidden = false;
    document.body.classList.add("bag-open");

    if (closeBagButton) closeBagButton.focus();
  }

  function closeBag() {
    if (!bagPanel || !bagOverlay) return;

    bagPanel.classList.remove("open");
    bagPanel.setAttribute("aria-hidden", "true");
    bagPanel.setAttribute("inert", "");
    bagOverlay.hidden = true;
    document.body.classList.remove("bag-open");

    if (openBagButton) openBagButton.focus();
  }

  if (openBagButton) openBagButton.addEventListener("click", openBag);
  if (closeBagButton) closeBagButton.addEventListener("click", closeBag);
  if (continueShoppingButton) {
    continueShoppingButton.addEventListener("click", closeBag);
  }
  if (bagOverlay) bagOverlay.addEventListener("click", closeBag);

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && bagPanel?.classList.contains("open")) {
      closeBag();
    }
  });

  // Add Vhantom to bag
  document.querySelectorAll(".add-button").forEach(button => {
    button.addEventListener("click", () => {
      const productId = button.dataset.product;

      if (productId !== "vhantom") return;

      const existing = bag.find(item => item.id === productId);

      if (existing) {
        existing.quantity += 1;
      } else {
        bag.push({
          id: "vhantom",
          name: "Vhantom",
          quantity: 1
        });
      }

      updateBag();
      openBag();
    });
  });

  // Contact form
  const contactForm = document.getElementById("contact-form");
  const submitButton = document.getElementById("submit-button");
  const formStatus = document.getElementById("form-status");

  if (contactForm && submitButton && formStatus) {
    contactForm.addEventListener("submit", async event => {
      event.preventDefault();

      if (!contactForm.reportValidity()) return;

      formStatus.className = "form-status";
      formStatus.textContent = "";

      const originalText = submitButton.textContent;
      submitButton.disabled = true;
      submitButton.textContent = "Sending...";

      try {
        const response = await fetch(FORMSPREE_URL, {
          method: "POST",
          body: new FormData(contactForm),
          headers: {
            Accept: "application/json"
          }
        });

        const result = await response.json().catch(() => ({}));

        if (response.ok) {
          formStatus.className = "form-status success";
          formStatus.textContent =
            "Thank you. Your message has been sent to Vellero.";

          contactForm.reset();
        } else {
          const errors = result.errors?.map(error => error.message).join(", ");

          throw new Error(
            errors || "The form could not be submitted. Please try again."
          );
        }
      } catch (error) {
        formStatus.className = "form-status error";
        formStatus.textContent =
          error.message || "A connection error occurred. Please try again.";
      } finally {
        submitButton.disabled = false;
        submitButton.textContent = originalText;
      }
    });
  }

  updateBag();
});
