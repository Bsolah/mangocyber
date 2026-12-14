(() => {
      const bar = document.querySelector(".progress");
      const fill = bar.querySelector("span");
      const onScroll = () => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const p = max > 0 ? window.scrollY / max : 0;
        fill.style.width = `${Math.min(100, Math.max(0, p * 100))}%`;
        bar.classList.toggle("is-on", window.scrollY > 40);
      };
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    })();
