/**
 * DokuWiki Plugin codeenhancement
 *
 * Adds a toolbar to every <code> and <file> block with:
 *  - a copy-to-clipboard button
 *  - a line-numbers toggle (off by default)
 */
(function () {
    'use strict';

    function svg(body) {
        return '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" ' +
            'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            body + '</svg>';
    }

    var ICON_COPY = svg('<rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>' +
        '<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>');
    var ICON_OK = svg('<polyline points="20 6 9 17 4 12"></polyline>');
    var ICON_ERR = svg('<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>');
    var ICON_LINES = svg('<line x1="10" y1="6" x2="21" y2="6"></line><line x1="10" y1="12" x2="21" y2="12"></line>' +
        '<line x1="10" y1="18" x2="21" y2="18"></line><path d="M4 6h1v4"></path><path d="M4 10h2"></path>' +
        '<path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"></path>');

    var TXT_COPY = 'Copy to clipboard';
    var TXT_OK = 'Copied!';
    var TXT_ERR = 'Copy failed';
    var TXT_LINES_ON = 'Show line numbers';
    var TXT_LINES_OFF = 'Hide line numbers';

    /* ---------- text extraction ---------- */

    /**
     * Get the plain code text of a block, excluding any buttons that DokuWiki
     * core (or others) placed inside the <pre>.
     */
    function getCode(pre) {
        // GeSHi with [enable_line_numbers]: one <li><div> per line
        var lines = pre.querySelectorAll('li > div');
        if (lines.length) {
            return Array.prototype.map.call(lines, function (l) { return l.textContent; }).join('\n');
        }
        var clone = pre.cloneNode(true);
        var junk = clone.querySelectorAll('button, .codeenhancement-tools');
        for (var i = 0; i < junk.length; i++) junk[i].parentNode.removeChild(junk[i]);
        return clone.textContent.replace(/\n$/, '');
    }

    /* ---------- clipboard ---------- */

    function fallbackCopy(text) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try {
            ok = document.execCommand('copy');
        } catch (e) {
            ok = false;
        }
        document.body.removeChild(ta);
        return ok;
    }

    function copyText(text) {
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(text).catch(function () {
                if (!fallbackCopy(text)) throw new Error('copy failed');
            });
        }
        return fallbackCopy(text) ? Promise.resolve() : Promise.reject(new Error('copy failed'));
    }

    function setCopyState(btn, state) {
        clearTimeout(btn._ceTimer);
        btn.classList.remove('is-copied', 'is-error');
        if (state === 'ok') {
            btn.classList.add('is-copied');
            btn.innerHTML = ICON_OK;
            btn.title = TXT_OK;
        } else if (state === 'err') {
            btn.classList.add('is-error');
            btn.innerHTML = ICON_ERR;
            btn.title = TXT_ERR;
        }
        if (state) {
            btn._ceTimer = setTimeout(function () { setCopyState(btn, null); }, 1500);
        } else {
            btn.innerHTML = ICON_COPY;
            btn.title = TXT_COPY;
        }
    }

    /* ---------- line numbers ---------- */

    function px(v) {
        return parseFloat(v) || 0;
    }

    /** first non-transparent background color of el or its ancestors */
    function solidBackground(el) {
        for (; el && el.nodeType === 1; el = el.parentNode) {
            var bg = window.getComputedStyle(el).backgroundColor;
            if (bg && bg !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(bg)) return bg;
        }
        return '#fff';
    }

    function setStyle(el, prop, value) {
        if (el.style[prop] !== value) el.style[prop] = value; // avoid needless reflows / observer loops
    }

    /**
     * (Re)compute gutter position, size, font and the pre's left padding.
     * Called on toggle and whenever the pre's size or fonts change.
     */
    function positionGutter(pre) {
        var gutter = pre._ceGutter;
        if (!gutter) return;

        // measure the pre's own left padding without our addition
        setStyle(pre, 'paddingLeft', pre._ceOrigPadding);
        var cs = window.getComputedStyle(pre);
        var basePad = px(cs.paddingLeft);

        setStyle(gutter, 'fontFamily', cs.fontFamily);
        setStyle(gutter, 'fontSize', cs.fontSize);
        setStyle(gutter, 'lineHeight', cs.lineHeight);
        setStyle(gutter, 'backgroundColor', solidBackground(pre));
        setStyle(gutter, 'top', (pre.offsetTop + px(cs.borderTopWidth) + px(cs.paddingTop)) + 'px');
        setStyle(gutter, 'left', (pre.offsetLeft + px(cs.borderLeftWidth)) + 'px');

        setStyle(pre, 'paddingLeft', (gutter.offsetWidth + basePad) + 'px');
        // padding can change height (horizontal scrollbar appearing), so measure height last
        setStyle(gutter, 'height', Math.max(0, pre.clientHeight - px(cs.paddingTop)) + 'px');
    }

    function showLines(wrap, pre) {
        var count = getCode(pre).split('\n').length;
        var nums = [];
        for (var i = 1; i <= count; i++) nums.push(i);

        wrap.classList.add('is-numbered'); // switches the pre to non-wrapping first

        var gutter = document.createElement('div');
        gutter.className = 'codeenhancement-lines';
        gutter.setAttribute('aria-hidden', 'true');
        var inner = document.createElement('div');
        inner.textContent = nums.join('\n');
        gutter.appendChild(inner);
        wrap.appendChild(gutter);

        pre._ceOrigPadding = pre.style.paddingLeft;
        pre._ceGutter = gutter;
        positionGutter(pre);

        pre._ceOnScroll = function () {
            inner.style.transform = 'translateY(' + (-pre.scrollTop) + 'px)';
        };
        pre.addEventListener('scroll', pre._ceOnScroll);

        // keep aligned on resize, responsive font changes, TOC collapse, late web fonts
        pre._ceReposition = function () { positionGutter(pre); };
        if (window.ResizeObserver) {
            pre._ceObserver = new ResizeObserver(pre._ceReposition);
            pre._ceObserver.observe(pre);
        }
        window.addEventListener('resize', pre._ceReposition);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(pre._ceReposition);
    }

    function hideLines(wrap, pre) {
        if (pre._ceObserver) {
            pre._ceObserver.disconnect();
            pre._ceObserver = null;
        }
        if (pre._ceReposition) {
            window.removeEventListener('resize', pre._ceReposition);
            pre._ceReposition = null;
        }
        if (pre._ceGutter) {
            pre._ceGutter.parentNode.removeChild(pre._ceGutter);
            pre._ceGutter = null; // also makes a pending fonts.ready callback a no-op
        }
        if (pre._ceOnScroll) {
            pre.removeEventListener('scroll', pre._ceOnScroll);
            pre._ceOnScroll = null;
        }
        pre.style.paddingLeft = pre._ceOrigPadding || '';
        wrap.classList.remove('is-numbered');
    }

    /* ---------- setup ---------- */

    function makeButton(cls, title, icon) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'codeenhancement-btn ' + cls;
        btn.setAttribute('aria-label', title);
        btn.title = title;
        btn.innerHTML = icon;
        return btn;
    }

    function enhance(pre) {
        if (pre.parentNode && pre.parentNode.classList &&
            pre.parentNode.classList.contains('codeenhancement-wrap')) {
            return;
        }
        var wrap = document.createElement('div');
        wrap.className = 'codeenhancement-wrap';
        pre.parentNode.insertBefore(wrap, pre);
        wrap.appendChild(pre);

        var tools = document.createElement('div');
        tools.className = 'codeenhancement-tools';

        // line numbers toggle - not for blocks already numbered by GeSHi
        if (!pre.querySelector('li > div')) {
            var linesBtn = makeButton('codeenhancement-lines-toggle', TXT_LINES_ON, ICON_LINES);
            linesBtn.setAttribute('aria-pressed', 'false');
            linesBtn.addEventListener('click', function (e) {
                e.preventDefault();
                if (wrap.classList.contains('is-numbered')) {
                    hideLines(wrap, pre);
                    linesBtn.classList.remove('is-active');
                    linesBtn.setAttribute('aria-pressed', 'false');
                    linesBtn.title = TXT_LINES_ON;
                } else {
                    showLines(wrap, pre);
                    linesBtn.classList.add('is-active');
                    linesBtn.setAttribute('aria-pressed', 'true');
                    linesBtn.title = TXT_LINES_OFF;
                }
                linesBtn.setAttribute('aria-label', linesBtn.title);
            });
            tools.appendChild(linesBtn);
        }

        var copyBtn = makeButton('codeenhancement-copy', TXT_COPY, ICON_COPY);
        copyBtn.addEventListener('click', function (e) {
            e.preventDefault();
            copyText(getCode(pre)).then(
                function () { setCopyState(copyBtn, 'ok'); },
                function () { setCopyState(copyBtn, 'err'); }
            );
        });
        tools.appendChild(copyBtn);

        wrap.appendChild(tools);
    }

    function init() {
        var blocks = document.querySelectorAll('pre.code, pre.file');
        for (var i = 0; i < blocks.length; i++) enhance(blocks[i]);
        // Bootstrap3 template adds .btn .btn-default to every button after us - undo it
        setTimeout(function () {
            var btns = document.querySelectorAll('.codeenhancement-btn');
            for (var j = 0; j < btns.length; j++) btns[j].classList.remove('btn', 'btn-default');
        }, 0);
    }

    if (window.jQuery) {
        jQuery(init);
    } else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
