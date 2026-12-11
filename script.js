/* =================================
   VELLERO WEBSITE JAVASCRIPT
================================= */

document.addEventListener("DOMContentLoaded", () => {

    // =================================
    // PRODUCT CATALOG
    // =================================

    // Demo entries only.
    // Replace these with confirmed products later.

    const products = {
        ves: {
            name: "Product name goes here",
            price: null
        },

        mobility: {
            name: "Product name goes here",
            price: null
        },

        accessory: {
            name: "Product name goes here",
            price: null
        }
    };


    // =================================
    // FOOTER YEAR
    // =================================

    document.getElementById("year").textContent =
        new Date().getFullYear();


    // =================================
    // MOBILE NAVIGATION
    // =================================

    const menuToggle = document.getElementById("menu-toggle");
    const navigation = document.getElementById("navigation");

    menuToggle.addEventListener("click", () => {

        const isOpen = navigation.classList.toggle("open");

        menuToggle.setAttribute(
            "aria-expanded",
            String(isOpen)
        );

    });

    navigation.querySelectorAll("a").forEach(link => {

        link.addEventListener("click", () => {

            navigation.classList.remove("open");

            menuToggle.setAttribute(
                "aria-expanded",
                "false"
            );

        });

    });


    // =================================
    // PRODUCT FILTERS
    // =================================

    const filterButtons = document.querySelectorAll(".filter");
    const productCards = document.querySelectorAll(".product-card");

    filterButtons.forEach(button => {

        button.addEventListener("click", () => {

            const selectedCategory = button.dataset.filter;

            // Update active button

            filterButtons.forEach(filter => {

                const active = filter === button;

                filter.classList.toggle("active", active);

                filter.setAttribute(
                    "aria-pressed",
                    String(active)
                );

            });

            // Filter products

            productCards.forEach(card => {

                const category = card.dataset.category;

                const shouldShow =
                    selectedCategory === "all" ||
                    category === selectedCategory;

                card.hidden = !shouldShow;

            });

        });

    });


    // =================================
    // SHOPPING BAG
    // =================================

    const bag = new Map();

    const openBagButton = document.getElementById("open-bag");
    const closeBagButton = document.getElementById("close-bag");
    const continueButton = document.getElementById("continue-shopping");

    const bagPanel = document.getElementById("bag-panel");
    const bagOverlay = document.getElementById("bag-overlay");

    const bagItems = document.getElementById("bag-items");

    const bagCount = document.getElementById("bag-count");
    const bagHeadingCount = document.getElementById("bag-heading-count");

    const subtotal = document.getElementById("subtotal");

    const announcer = document.getElementById("announcer");

    let previousFocus = null;


    // =================================
    // OPEN BAG
    // =================================

    function openBag() {

        previousFocus = document.activeElement;

        bagPanel.hidden = false;
        bagOverlay.hidden = false;

        openBagButton.setAttribute(
            "aria-expanded",
            "true"
        );

        document.body.classList.add("no-scroll");

        closeBagButton.focus();

    }


    // =================================
    // CLOSE BAG
    // =================================

    function closeBag() {

        bagPanel.hidden = true;
        bagOverlay.hidden = true;

        openBagButton.setAttribute(
            "aria-expanded",
            "false"
        );

        document.body.classList.remove("no-scroll");

        if (previousFocus) {
            previousFocus.focus();
        }

    }


    // =================================
    // ADD PRODUCT
    // =================================

    function addProduct(productID) {

        const product = products[productID];

        if (!product) return;

        if (bag.has(productID)) {

            bag.get(productID).quantity++;

        } else {

            bag.set(productID, {
                ...product,
                quantity: 1
            });

        }

        renderBag();

        announcer.textContent =
            `${product.name} added to your demo bag.`;

        openBag();

    }


    // =================================
    // CHANGE QUANTITY
    // =================================

    function changeQuantity(productID, amount) {

        const product = bag.get(productID);

        if (!product) return;

        product.quantity += amount;

        if (product.quantity <= 0) {

            bag.delete(productID);

        }

        renderBag();

    }


    // =================================
    // REMOVE PRODUCT
    // =================================

    function removeProduct(productID) {

        const product = bag.get(productID);

        if (!product) return;

        bag.delete(productID);

        renderBag();

        announcer.textContent =
            `${product.name} removed from your demo bag.`;

    }


    // =================================
    // UPDATE BAG DISPLAY
    // =================================

    function renderBag() {

        let totalItems = 0;

        bag.forEach(product => {

            totalItems += product.quantity;

        });

        bagCount.textContent = totalItems;

        bagHeadingCount.textContent =
            `(${totalItems})`;


        // Empty bag

        if (bag.size === 0) {

            bagItems.innerHTML = `
                <p class="empty-bag">
                    Your bag is currently empty.
                </p>
            `;

            subtotal.textContent = "—";

            return;

        }


        // Clear previous items

        bagItems.replaceChildren();


        // Render each product

        bag.forEach((product, productID) => {

            const item = document.createElement("div");

            item.className = "bag-item";


            const information = document.createElement("div");


            const name = document.createElement("h3");

            name.textContent = product.name;


            const price = document.createElement("p");

            price.textContent = "Price not configured";


            // Quantity controls

            const controls = document.createElement("div");

            controls.className = "quantity-controls";


            const decrease = document.createElement("button");

            decrease.type = "button";
            decrease.textContent = "−";

            decrease.setAttribute(
                "aria-label",
                `Decrease quantity of ${product.name}`
            );

            decrease.addEventListener("click", () => {

                changeQuantity(productID, -1);

            });


            const quantity = document.createElement("span");

            quantity.textContent = product.quantity;


            const increase = document.createElement("button");

            increase.type = "button";
            increase.textContent = "+";

            increase.setAttribute(
                "aria-label",
                `Increase quantity of ${product.name}`
            );

            increase.addEventListener("click", () => {

                changeQuantity(productID, 1);

            });


            controls.append(
                decrease,
                quantity,
                increase
            );


            // Remove button

            const remove = document.createElement("button");

            remove.type = "button";
            remove.className = "remove-item";

            remove.textContent = "REMOVE";

            remove.setAttribute(
                "aria-label",
                `Remove ${product.name}`
            );

            remove.addEventListener("click", () => {

                removeProduct(productID);

            });


            information.append(
                name,
                price,
                controls
            );

            item.append(
                information,
                remove
            );

            bagItems.append(item);

        });


        // Prices have not been supplied.
        // Never display an invented subtotal.

        subtotal.textContent = "Set product prices";

    }


    // =================================
    // EVENT LISTENERS
    // =================================

    document.querySelectorAll(".add-button").forEach(button => {

        button.addEventListener("click", () => {

            addProduct(button.dataset.product);

        });

    });


    openBagButton.addEventListener("click", openBag);

    closeBagButton.addEventListener("click", closeBag);

    continueButton.addEventListener("click", closeBag);

    bagOverlay.addEventListener("click", closeBag);


    // =================================
    // KEYBOARD ACCESSIBILITY
    // =================================

    document.addEventListener("keydown", event => {

        if (bagPanel.hidden) return;


        // Escape closes bag

        if (event.key === "Escape") {

            closeBag();

            return;

        }


        // Keep keyboard focus inside bag

        if (event.key === "Tab") {

            const focusableElements = [
                ...bagPanel.querySelectorAll(
                    'button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'
                )
            ];

            if (focusableElements.length === 0) return;

            const first = focusableElements[0];

            const last =
                focusableElements[focusableElements.length - 1];


            if (
                event.shiftKey &&
                document.activeElement === first
            ) {

                event.preventDefault();

                last.focus();

            } else if (
                !event.shiftKey &&
                document.activeElement === last
            ) {

                event.preventDefault();

                first.focus();

            }

        }

    });


    // =================================
    // INITIALIZE
    // =================================

    renderBag();

});
