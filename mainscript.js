const menuBtn = document.getElementById("menuBtn");
const menu = document.getElementById("menu");

menuBtn.addEventListener("click", () => {
  menu.classList.toggle("active");
});

const links = document.querySelectorAll(".menu a");

links.forEach(link => {
  link.addEventListener("click", () => {
    menu.classList.remove("active");
  });
});

const form = document.querySelector(".form");

form.addEventListener("submit", function(event) {
  event.preventDefault();
  alert("Dziękujemy! Wiadomość została przygotowana. W prawdziwej stronie trzeba podłączyć formularz do poczty lub backendu.");
});
