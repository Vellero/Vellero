
/* ========================================
   VELLERO — WEBSITE INTERACTIONS
======================================== */

document.addEventListener("DOMContentLoaded", () => {

    // Mobile Navigation

    const menuToggle = document.getElementById("menuToggle");
    const mainNav = document.getElementById("mainNav");

    menuToggle.addEventListener("click", () => {
        const isOpen = mainNav.classList.toggle("open");

        menuToggle.setAttribute("aria-expanded", String(isOpen));
        menuToggle.setAttribute(
            "aria-label",
            isOpen ? "Close navigation" : "Open navigation"
        );
    });

    mainNav.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", () => {
            mainNav.classList.remove("open");
            menuToggle.setAttribute("aria-expanded", "false");
            menuToggle.setAttribute("aria-label", "Open navigation");
        });
    });


    // Product Filters

    const filterButtons = document.querySelectorAll(".filter-button");
    const productCards = document.querySelectorAll(".product-card");

    filterButtons.forEach(button => {

        button.addEventListener("click", () => {

            const selectedFilter = button.dataset.filter;

            filterButtons.forEach(item => {
                item.classList.remove("active");
            });

            button.classList.add("active");

            productCards.forEach(card => {

                const category = card.dataset.category;

                card.hidden =
                    selectedFilter !== "all" &&
                    category !== selectedFilter;

            });

        });

    });


    // Shopping Bag

    const openBagButton = document.getElementById("openBag");
    const closeBagButton = document.getElementById("closeBag");
    const bagPanel = document.getElementById("bagPanel");
    const bagOverlay = document.getElementById("bagOverlay");

    const bagItemsContainer = document.getElementById("bagItems");
    const bagCount = document.getElementById("bagCount");
    const bagHeadingCount = document.getElementById("bagHeadingCount");

    const bag = [];

    let previousFocus = null;

    function openBag() {

        previousFocus = document.activeElement;

        bagPanel.classList.add("open");
        bagPanel.removeAttribute("inert");
        bagPanel.setAttribute("aria-hidden", "false");

        bagOverlay.hidden = false;

        document.body.classList.add("bag-open");

        closeBagButton.focus();

    }

    function closeBag() {

        bagPanel.classList.remove("open");
        bagPanel.setAttribute("inert", "");
        bagPanel.setAttribute("aria-hidden", "true");

        bagOverlay.hidden = true;

        document.body.classList.remove("bag-open");

        if (previousFocus) {
            previousFocus.focus();
        }

    }

    openBagButton.addEventListener("click", openBag);
    closeBagButton.addEventListener("click", closeBag);
    bagOverlay.addEventListener("click", closeBag);


    // Add Products

    document.querySelectorAll(".product-action").forEach(button => {

        button.addEventListener("click", () => {

            const productName = button.dataset.product;

            const existingProduct = bag.find(
                item => item.name === productName
            );

            if (existingProduct) {
                existingProduct.quantity++;
            } else {
                bag.push({
                    name: productName,
                    quantity: 1
                });
            }

            updateBag();

            openBag();

        });

    });


    // Remove Products

    function removeProduct(productName) {

        const index = bag.findIndex(
            item => item.name === productName
        );

        if (index !== -1) {
            bag.splice(index, 1);
        }

        updateBag();

    }


    // Update Shopping Bag

    function updateBag() {

        const totalItems = bag.reduce(
            (total, item) => total + item.quantity,
            0
        );

        bagCount.textContent = totalItems;
        bagHeadingCount.textContent = `(${totalItems})`;

        bagItemsContainer.innerHTML = "";

        if (bag.length === 0) {

            bagItemsContainer.innerHTML =
                '<p class="empty-bag">Your bag is currently empty.</p>';

            return;

        }

        bag.forEach(item => {

            const itemElement = document.createElement("div");
            itemElement.className = "bag-item";

            const details = document.createElement("div");

            const name = document.createElement("h3");
            name.textContent = item.name;

            const quantity = document.createElement("p");
            quantity.textContent = `Quantity: ${item.quantity}`;

            details.appendChild(name);
            details.appendChild(quantity);

            const removeButton = document.createElement("button");
            removeButton.className = "remove-item";
            removeButton.textContent = "Remove";
            removeButton.type = "button";

            removeButton.addEventListener("click", () => {
                removeProduct(item.name);
            });

            itemElement.appendChild(details);
            itemElement.appendChild(removeButton);

            bagItemsContainer.appendChild(itemElement);

        });

    }


    // Keyboard Support

    document.addEventListener("keydown", event => {

        if (event.key === "Escape") {

            if (bagPanel.classList.contains("open")) {
                closeBag();
            }

            mainNav.classList.remove("open");
            menuToggle.setAttribute("aria-expanded", "false");

        }

    });


    // Initial Bag State

    updateBag();

});
