(function () {
  "use strict";

  var galleryEl = document.getElementById("gallery");
  var statusEl = document.getElementById("status");
  var slideshowEl = document.getElementById("slideshow");
  var slideImage = document.getElementById("slide-image");
  var slideWrap = slideImage.parentNode;
  var figureEl = slideWrap.parentNode;
  var slideTitle = document.getElementById("slide-title");
  var counterEl = document.getElementById("counter");
  var btnPrev = document.getElementById("btn-prev");
  var btnNext = document.getElementById("btn-next");
  var btnClose = document.getElementById("btn-close");

  var online = []; // { image, description, jsonIndex } — entries whose image loads
  var thumbEls = []; // thumbnail elements, parallel to online
  var checking = false;
  var currentIndex = 0;

  const imageTimeout = 7000; // ms to wait for an image to load before giving up

  // Cache-busting token, regenerated on every page load so webcam hosts
  // (which often send long-lived cache headers) always serve a fresh image.
  var cacheBuster = Date.now() + "-" + Math.floor(Math.random() * 1e9);

  function freshUrl(src) {
    return src + (src.indexOf("?") === -1 ? "?" : "&") + "_cb=" + cacheBuster;
  }

  // Preload an image and resolve true/false depending on whether it loads.
  function imageLoads(cam) {
    return new Promise(function (resolve) {
      var img = new Image();
      // Bypass the browser cache so the check reflects the live image.
      img.cacheBust = true;
      // Some webcam hosts reject requests that carry a referrer.
      if (cam.referrerPolicy) {
        img.referrerPolicy = cam.referrerPolicy;
      }
      var done = false;
      var timer = null;
      function finish(ok) {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        // Abort the underlying request so the browser stops showing the
        // page as "loading" even if the host never responds.
        img.onload = null;
        img.onerror = null;
        img.src = "";
        resolve(ok);
      }
      img.onload = function () {
        // A 1x1 transparent placeholder can "load" from error pages;
        // require a real image size.
        finish(img.naturalWidth > 1 && img.naturalHeight > 1);
      };
      img.onerror = function () {
        finish(false);
      };
      img.src = freshUrl(cam.image);
      // Give up after 5s so a dead host does not block the gallery.
      timer = setTimeout(function () {
        finish(false);
      }, imageTimeout);
    });
  }

  // Check every image in parallel; call onOnline(entry, index) as soon as
  // each one is confirmed online, and onDone() when all checks finish.
  function checkAll(entries, onOnline, onDone) {
    var pending = entries.length;
    entries.forEach(function (entry, index) {
      imageLoads(entry).then(function (ok) {
        if (ok) onOnline(entry, index);
        pending -= 1;
        if (pending === 0) onDone();
      });
    });
  }

  function makeThumb(cam) {
    var figure = document.createElement("figure");
    figure.className = "thumb";
    figure.tabIndex = 0;
    figure.setAttribute("role", "button");
    figure.setAttribute("aria-label", "Open slideshow: " + cam.description);

    var img = document.createElement("img");
    img.src = freshUrl(cam.image);
    img.alt = cam.description;
    img.loading = "lazy";
    if (cam.referrerPolicy) {
      img.referrerPolicy = cam.referrerPolicy;
    }
    // Native tooltip showing the webcam title on hover.
    figure.title = cam.description;

    figure.appendChild(img);
    // Look up the current slideshow position at click time, since the
    // online list keeps growing after this thumbnail was inserted.
    figure.addEventListener("click", function () {
      openSlideshow(cam);
    });
    figure.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        openSlideshow(cam);
      }
    });
    return figure;
  }

  // Insert the entry at its JSON position so the gallery order always
  // matches webcams.json, regardless of reply order.
  function addOnlineInOrder(cam, jsonIndex) {
    // Store this exact object in `online` so the thumbnail's click
    // handler (which closes over `cam`) can find it via indexOf().
    var entry = {
      image: cam.image,
      description: cam.description,
      referrerPolicy: cam.referrerPolicy,
      jsonIndex: jsonIndex
    };
    var figure = makeThumb(entry);

    // Find the first already-online entry that comes after this one in
    // the JSON and place the new thumbnail right before it.
    var pos = online.length;
    for (var i = 0; i < online.length; i++) {
      if (online[i].jsonIndex > jsonIndex) {
        pos = i;
        break;
      }
    }
    online.splice(pos, 0, entry);
    thumbEls.splice(pos, 0, figure);

    var refEl = thumbEls[pos + 1] || null;
    galleryEl.insertBefore(figure, refEl);
  }

  function updateStatus() {
    if (online.length === 0) {
      statusEl.textContent = checking
        ? "Checking webcams…"
        : "No webcams are currently available.";
      return;
    }
    statusEl.textContent =
      online.length + " webcams online" +
      (checking ? " (checking…)" : "");
  }

  // Compute the wrapper's exact pixel size from the image's natural
  // aspect ratio: scale = min(maxW / w, maxH / h), so the image fills
  // whichever dimension binds first and the wrapper hugs it exactly.
  function sizeSlideWrap() {
    var w = slideImage.naturalWidth;
    var h = slideImage.naturalHeight;
    if (!w || !h) return;
    var maxW = slideshowEl.clientWidth - 32;
    var maxH = window.innerHeight - 96;
    if (maxW <= 0 || maxH <= 0) return;
    var scale = Math.min(maxW / w, maxH / h);
    slideWrap.style.width = Math.floor(w * scale) + "px";
    slideWrap.style.height = Math.floor(h * scale) + "px";
  }

  function showSlide(index) {
    currentIndex = (index + online.length) % online.length;
    var cam = online[currentIndex];
    slideImage.src = freshUrl(cam.image);
    slideImage.alt = cam.description;
    slideImage.referrerPolicy = cam.referrerPolicy || "";
    // Size the wrapper to the image's aspect ratio so the rounded border
    // hugs the image and it fills whichever dimension is hit first.
    slideImage.onload = function () {
      sizeSlideWrap();
    };
    if (slideImage.complete && slideImage.naturalWidth > 0) {
      sizeSlideWrap();
    }
    slideTitle.textContent = cam.description;
    counterEl.textContent = currentIndex + 1 + " / " + online.length;
  }

  function openSlideshow(cam) {
    showSlide(online.indexOf(cam));
    slideshowEl.hidden = false;
    document.body.style.overflow = "hidden";
    btnClose.focus();
  }

  function closeSlideshow() {
    slideshowEl.hidden = true;
    slideImage.onload = null;
    slideImage.src = "";
    slideWrap.style.width = "";
    slideWrap.style.height = "";
    document.body.style.overflow = "";
  }

  btnPrev.addEventListener("click", function () {
    showSlide(currentIndex - 1);
  });
  btnNext.addEventListener("click", function () {
    showSlide(currentIndex + 1);
  });
  btnClose.addEventListener("click", closeSlideshow);

  window.addEventListener("resize", function () {
    if (!slideshowEl.hidden) sizeSlideWrap();
  });

  document.addEventListener("keydown", function (ev) {
    if (slideshowEl.hidden) return;
    if (ev.key === "ArrowLeft") {
      showSlide(currentIndex - 1);
    } else if (ev.key === "ArrowRight") {
      showSlide(currentIndex + 1);
    } else if (ev.key === "Escape") {
      closeSlideshow();
    }
  });

  // Close when clicking/tapping outside the image (on the overlay or the
  // figure's empty area), but not on the image, controls or title.
  function isBackdropTarget(target) {
    return target === slideshowEl || target === figureEl;
  }

  slideshowEl.addEventListener("click", function (ev) {
    if (slideshowEl.hidden) return;
    if (isBackdropTarget(ev.target)) closeSlideshow();
  });

  // Swipe gestures for mobile: swipe left/right to change webcam; tap
  // outside the image closes the slideshow.
  var touchStartX = 0;
  var touchStartY = 0;
  var SWIPE_THRESHOLD = 50; // px of horizontal travel required
  var backdropTouch = false;

  slideshowEl.addEventListener("touchstart", function (ev) {
    if (ev.touches.length !== 1) return;
    touchStartX = ev.touches[0].clientX;
    touchStartY = ev.touches[0].clientY;
    backdropTouch = isBackdropTarget(ev.target);
  }, { passive: true });

  slideshowEl.addEventListener("touchend", function (ev) {
    if (slideshowEl.hidden || ev.changedTouches.length !== 1) return;
    var dx = ev.changedTouches[0].clientX - touchStartX;
    var dy = ev.changedTouches[0].clientY - touchStartY;
    // Tap (not a swipe) outside the image closes the slideshow.
    // preventDefault() stops the synthetic click from reaching the
    // gallery thumbnails underneath once the overlay is hidden.
    if (backdropTouch && Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) {
      ev.preventDefault();
      closeSlideshow();
      return;
    }
    // Ignore mostly-vertical swipes (e.g. scroll attempts).
    if (Math.abs(dx) < SWIPE_THRESHOLD || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) {
      showSlide(currentIndex + 1);
    } else {
      showSlide(currentIndex - 1);
    }
  }, { passive: false });

  function start() {
    fetch("webcams.json")
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (entries) {
        checking = true;
        statusEl.textContent = "Checking " + entries.length + " webcams…";
        return new Promise(function (resolve) {
          checkAll(
            entries,
            function onOnline(entry, jsonIndex) {
              addOnlineInOrder(entry, jsonIndex);
              updateStatus();
            },
            function onDone() {
              checking = false;
              updateStatus();
              resolve();
            }
          );
        });
      })
      .catch(function (err) {
        statusEl.textContent = "Could not load webcams.json: " + err.message;
      });
  }

  start();
})();