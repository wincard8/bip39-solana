// Mobile-only compatibility shim injected into the APK's bundled page.
//
// 1) The page shows the QR panel with position:fixed right:0 of the layout
//    viewport, which is wider than the visible screen when the wide address
//    table makes the browser zoom out. Pin the panel to the visual viewport.
// 2) On touch screens there is no real hover. A tap is turned into
//    mouseenter + click by the browser, and the original toggle logic then
//    mixes up "show QR for this field" with the hover state. On coarse
//    pointers we drive visibility ourselves: tap a field to show its QR,
//    tap the same field again to hide it, tap another field to switch.
//    Desktop (fine pointer) keeps the original hover/click behaviour.
(function () {
    'use strict';
    var qr = null;
    var qrImage = null;
    var qrHider = null;
    var hints = null;
    var scheduled = false;
    var activeEl = null;
    var shown = false;
    var touchMode = false;
    try {
        touchMode = !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
    } catch (e) { touchMode = false; }

    function place() {
        scheduled = false;
        if (!qr || qr.classList.contains('hidden')) return;
        var vv = window.visualViewport;
        var vw = vv ? vv.width : window.innerWidth;
        var vh = vv ? vv.height : window.innerHeight;
        var ox = vv ? vv.offsetLeft : 0;
        var oy = vv ? vv.offsetTop : 0;
        var w = qr.offsetWidth || 320;
        var scale = Math.min(1, (vw - 12) / w);
        qr.style.transformOrigin = 'top left';
        qr.style.transform = 'scale(' + scale + ')';
        qr.style.left = Math.max(0, ox + vw - w * scale - 6) + 'px';
        qr.style.top = Math.max(0, oy + 6) + 'px';
        qr.style.right = 'auto';
        qr.style.zIndex = '2147483647';
        qr.style.maxHeight = Math.max(80, vh - 12) + 'px';
        qr.style.overflowY = 'auto';
    }

    function schedule() {
        if (scheduled) return;
        scheduled = true;
        (window.requestAnimationFrame || function (f) { setTimeout(f, 16); })(place);
    }

    function findQrTarget(node) {
        var t = node;
        while (t && t !== document) {
            if (t.getAttribute && t.getAttribute('data-show-qr') !== null) return t;
            t = t.parentNode;
        }
        return null;
    }

    function hideQr() {
        if (activeEl && window.jQuery) {
            try { window.jQuery(activeEl).trigger('mouseleave'); } catch (e) {}
        } else if (qr) {
            qr.classList.add('hidden');
            if (qrImage) qrImage.innerHTML = '';
        }
        shown = false;
        activeEl = null;
    }

    function showQrFor(el) {
        if (!window.jQuery || !qrImage) return;
        qrImage.innerHTML = '';
        // run the page's own createQr() through its mouseenter handler
        window.jQuery(el).trigger('mouseenter');
        qr.classList.remove('hidden');
        if (qrHider) qrHider.classList.remove('hidden');
        if (hints && hints.length >= 2) {
            hints[0].classList.remove('hidden');
            hints[1].classList.add('hidden');
        }
        activeEl = el;
        shown = true;
        schedule();
    }

    function onTouchClick(e) {
        var el = findQrTarget(e.target);
        if (!el) {
            // tapping elsewhere: the browser's mouseleave already destroys the
            // panel; keep our state in sync as well
            if (shown) { shown = false; activeEl = null; }
            return;
        }
        // do not let the page's hover-oriented toggleQr() flip the state
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        var visible = shown && activeEl === el && !qr.classList.contains('hidden') &&
            qrImage.querySelector('canvas') &&
            qrHider && !qrHider.classList.contains('hidden');
        if (visible) {
            hideQr();
        } else {
            showQrFor(el);
        }
    }

    function init() {
        qr = document.querySelector('.qr-container');
        if (!qr) return;
        qrImage = qr.querySelector('.qr-image');
        qrHider = qr.querySelector('.qr-hider');
        hints = qr.querySelectorAll('.qr-hint');

        new MutationObserver(function () {
            if (qr.classList.contains('hidden')) {
                shown = false;
                activeEl = null;
            }
            schedule();
        }).observe(qr, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });

        if (touchMode) {
            document.addEventListener('click', onTouchClick, true);
        }

        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', schedule);
            window.visualViewport.addEventListener('scroll', schedule);
        }
        window.addEventListener('resize', schedule);
        window.addEventListener('scroll', schedule, true);
        schedule();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
