document.documentElement.classList.add("js");

document.addEventListener("DOMContentLoaded", function () {
  var toggle = document.querySelector("[data-nav-toggle]");
  var nav = document.querySelector("#site-nav");
  var main = document.querySelector("#main");
  var footer = document.querySelector(".site-footer");

  if (toggle && nav) {
    var label = toggle.querySelector(".sr-only");

    function setOpen(open) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      if (label) label.textContent = open ? "Close menu" : "Menu";
      if (main && "inert" in main) main.inert = open;
      if (footer && "inert" in footer) footer.inert = open;
      document.body.classList.toggle("nav-open", open);
    }

    toggle.addEventListener("click", function () {
      var open = toggle.getAttribute("aria-expanded") !== "true";
      setOpen(open);
      if (open) {
        var first = nav.querySelector("a");
        if (first) first.focus();
      }
    });

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) setOpen(false);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  var mobileCta = document.querySelector(".mobile-cta");
  var heroBook = document.querySelector("[data-hero-book]");

  function setMobileCtaVisible(visible) {
    if (!mobileCta) return;
    mobileCta.classList.toggle("is-visible", visible);
    document.body.classList.toggle("has-mobile-cta-pad", visible);
  }

  if (mobileCta) {
    if (heroBook && "IntersectionObserver" in window) {
      var ctaObserver = new IntersectionObserver(
        function (entries) {
          var entry = entries[0];
          setMobileCtaVisible(!(entry && entry.isIntersecting));
        },
        { threshold: 0, rootMargin: "0px" }
      );
      ctaObserver.observe(heroBook);
    } else if (!heroBook) {
      setMobileCtaVisible(true);
    }
  }

  var form = document.querySelector("#enquiry-form");
  if (!form) return;

  var status = form.querySelector("[data-status]");
  var button = form.querySelector("[type='submit']");
  var buttonLabel = button ? button.textContent : "Send message";

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!status || !button) return;

    status.textContent = "";
    status.className = "form-status";
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.textContent = "Sending…";

    var data = {};
    new FormData(form).forEach(function (value, key) {
      data[key] = value;
    });

    fetch(form.action, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(data),
    })
      .then(function (response) {
        return response.json().catch(function () {
          return null;
        }).then(function (payload) {
          return { ok: response.ok, payload: payload };
        });
      })
      .then(function (result) {
        if (!result.ok || !result.payload) {
          status.textContent =
            (result.payload && result.payload.error) ||
            "We could not send that. Please email hello@mangocyber.co.uk.";
          status.className = "form-status is-error";
          return;
        }
        form.reset();
        status.textContent = result.payload.message;
        status.className = "form-status is-success";
      })
      .catch(function () {
        status.textContent = "We could not send that. Please email hello@mangocyber.co.uk.";
        status.className = "form-status is-error";
      })
      .finally(function () {
        button.disabled = false;
        button.removeAttribute("aria-busy");
        button.textContent = buttonLabel;
      });
  });
});
