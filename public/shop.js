const filterButtons = document.querySelectorAll(".filter-btn");
const products = document.querySelectorAll(".product-card");

filterButtons.forEach(button => {
  button.addEventListener("click", () => {
    const category = button.getAttribute("data-category");

    filterButtons.forEach(btn => btn.classList.remove("active"));
    button.classList.add("active");

    products.forEach(product => {
      const productCategory = product.getAttribute("data-category");

      if (category === "all" || productCategory === category) {
        product.style.display = "block";
      } else {
        product.style.display = "none";
      }
    });
  });
});

const productButtons = document.querySelectorAll(".product-card button");

productButtons.forEach(button => {
  button.addEventListener("click", () => {
    const productName = button.parentElement.querySelector("h3").innerText;

    alert(
      "Zapytanie o produkt: " + productName + 
      "\n\nNa prawdziwej stronie można tutaj podłączyć formularz, koszyk albo WhatsApp."
    );
  });
});