// Replaces the "Our new campus" aerial image in #about with the SGBIT campus map, and its caption.
// Runs after React has hydrated those nodes, and only changes attributes/text, so there is no hydration mismatch.
(function () {
  var SRC = '/images/sgbit-campus.svg';
  var ALT = 'Illustrated map of the SG Balekundri Institute of Technology campus, Belagavi, with the hackathon hall and the route from the main gate marked';

  function hydrated(el) { for (var k in el) if (k.indexOf('__reactFiber$') === 0) return true; return false; }

  function swap() {
    var img = document.querySelector('#about img[data-sgbit="1"]') || null;
    if (img) return true;
    var imgs = document.querySelectorAll('#about img');
    for (var i = 0; i < imgs.length; i++) {
      var im = imgs[i], src = im.currentSrc || im.getAttribute('src') || '';
      if (src.indexOf('about-campus') === -1 && (im.getAttribute('srcset') || '').indexOf('about-campus') === -1) continue;
      if (!hydrated(im)) return false;
      var pic = im.closest('picture');
      if (pic) pic.querySelectorAll('source').forEach(function (s) { s.setAttribute('srcset', SRC); s.setAttribute('type', 'image/svg+xml'); });
      im.removeAttribute('srcset'); im.removeAttribute('sizes');
      im.setAttribute('src', SRC); im.setAttribute('alt', ALT); im.setAttribute('data-sgbit', '1');
      var cap = im.closest('figure') && im.closest('figure').querySelector('figcaption');
      if (cap && cap.children.length >= 2) { cap.children[0].textContent = 'SGBIT campus'; cap.children[1].textContent = 'Belagavi'; }
      return true;
    }
    return false;
  }

  function start() {
    var tries = 0;
    (function wait() {
      if (!swap() && ++tries < 80) return setTimeout(wait, 150);
      new MutationObserver(function () { if (!document.querySelector('#about img[data-sgbit="1"]')) swap(); })
        .observe(document.body, { subtree: true, childList: true });
    })();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
