/* =====================================================================
   PAID WRITER – script.js

   SETUP (one time) – so ratings show live on the website:
   1. Open your Google Form → "Responses" tab → click the green Sheets icon
      ("Link to Sheets"). This creates a Google Sheet with all reviews.
   2. In that Sheet: Share → General access → "Anyone with the link" → Viewer.
   3. Copy the Sheet ID from its URL:
      https://docs.google.com/spreadsheets/d/<SHEET_ID>/edit
      and paste it into SHEET_ID below.
   4. Sheet columns must be: Timestamp | Name | Rating | Feedback
      (if different, change the numbers in COL; first column = 0).
   ===================================================================== */

(function () {
    'use strict';

    document.documentElement.classList.add('js');

    /* ---------------- Settings (edit here) ---------------- */
    const CONFIG = {
        SHEET_ID: 'PASTE_YOUR_SHEET_ID_HERE',
        SHEET_TAB: 'Form Responses 1',
        COL: { time: 0, name: 1, rating: 2, text: 3 },

        FORM_URL: 'https://docs.google.com/forms/d/e/1FAIpQLSeIUvxLLBpbsJ1p_NMkNE3uy6YMA_i2e5fLKmjxv9yH2UVEXg/formResponse',
        ENTRY: { name: 'entry.408432023', rating: 'entry.837216460', text: 'entry.285849916' },

        WHATSAPP_NUMBER: '917058724033',   // country code + number, no + or spaces
        PAGE_SIZE: 5,                      // reviews shown at a time

        RATE_LOW: 7,                       // ₹ per page up to TIER_LIMIT pages
        RATE_HIGH: 6,                      // ₹ per page above TIER_LIMIT pages
        TIER_LIMIT: 50
    };

    const $ = (id) => document.getElementById(id);
    const waLink = (msg) =>
        'https://wa.me/' + CONFIG.WHATSAPP_NUMBER + '?text=' + encodeURIComponent(msg);

    /* ---------------- Basic page setup ---------------- */
    $('year').textContent = new Date().getFullYear();

    // Show logo.png in the navbar only if the file really exists
    (function () {
        const img = $('brandLogo');
        const brand = img.closest('.brand');
        const ok = () => brand.classList.add('has-logo');
        img.addEventListener('load', ok);
        if (img.complete && img.naturalWidth > 0) ok();
    })();

    // All WhatsApp buttons/icons
    document.querySelectorAll('[data-wa]').forEach((a) => {
        a.href = waLink('Hello Rajvardhan, I am interested in your writing services.');
    });

    /* ---------------- Navbar: scroll style, mobile menu, active link ---------------- */
    const nav = $('nav');
    const toggle = $('navToggle');

    function onScroll() { nav.classList.toggle('scrolled', window.scrollY > 20); }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    function setMenu(open) {
        nav.classList.toggle('open', open);
        toggle.setAttribute('aria-expanded', String(open));
        toggle.querySelector('use').setAttribute('href', open ? '#i-close' : '#i-menu');
    }

    toggle.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
    document.querySelectorAll('#navLinks a').forEach((a) =>
        a.addEventListener('click', () => setMenu(false))
    );

    const navAnchors = Array.from(document.querySelectorAll('#navLinks a'));
    if ('IntersectionObserver' in window) {
        const spy = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    navAnchors.forEach((a) =>
                        a.classList.toggle('active', a.getAttribute('href') === '#' + entry.target.id)
                    );
                }
            });
        }, { rootMargin: '-45% 0px -50% 0px' });

        document.querySelectorAll('main section[id]').forEach((s) => spy.observe(s));
    }

    /* ---------------- Reveal on scroll ---------------- */
    const revealEls = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries, obs) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                    obs.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12 });

        revealEls.forEach((el, i) => {
            el.style.transitionDelay = (i % 3) * 90 + 'ms';   // small stagger
            io.observe(el);
        });
    } else {
        revealEls.forEach((el) => el.classList.add('visible'));
    }

    /* ---------------- Price calculator ---------------- */
    const pagesInput = $('pages');

    function calculatePrice() {
        const pages = parseInt(pagesInput.value, 10) || 0;
        const rate = pages <= 0 ? 0 : pages <= CONFIG.TIER_LIMIT ? CONFIG.RATE_LOW : CONFIG.RATE_HIGH;
        const total = pages * rate;

        $('rateNote').textContent = rate
            ? pages + ' pages × ₹' + rate + ' per page'
            : 'Up to ' + CONFIG.TIER_LIMIT + ' pages: ₹' + CONFIG.RATE_LOW +
              '/page · Above: ₹' + CONFIG.RATE_HIGH + '/page';

        $('totalPrice').textContent = '₹' + total.toLocaleString('en-IN');

        $('orderBtn').href = waLink(
            pages > 0
                ? 'Hello Rajvardhan, I want ' + pages + ' pages written. Estimated price: ₹' + total + '.'
                : 'Hello Rajvardhan, I am interested in your writing services.'
        );
    }

    pagesInput.addEventListener('input', calculatePrice);
    document.querySelectorAll('#chips button').forEach((b) =>
        b.addEventListener('click', () => {
            pagesInput.value = b.dataset.pages;
            calculatePrice();
        })
    );
    calculatePrice();

    /* ---------------- Reviews: shared helpers ---------------- */
    let allReviews = [];      // { name, rating, text, date }
    let activeFilter = 0;     // 0 = all, otherwise 1–5
    let visibleCount = CONFIG.PAGE_SIZE;

    const LABELS = ['', 'Poor', 'Average', 'Good', 'Very Good', 'Excellent'];

    function setStars(el, value) {
        const pct = Math.max(0, Math.min(5, value)) / 5 * 100;
        el.style.setProperty('--pct', pct + '%');
        el.setAttribute('role', 'img');
        el.setAttribute('aria-label', value.toFixed(1) + ' out of 5 stars');
    }

    function formatDate(d) {
        return d ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    }

    // Google Sheets sends dates like "Date(2026,11,10,14,30,0)"
    function parseGvizDate(v) {
        if (!v) return null;
        const m = /Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)/.exec(v);
        return m ? new Date(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : null;
    }

    // Smooth count-up for the headline numbers
    function animateNumber(el, to, decimals) {
        const start = performance.now();
        const duration = 900;
        const from = parseFloat(el.dataset.value || '0') || 0;
        el.dataset.value = to;

        function frame(now) {
            const t = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            el.textContent = (from + (to - from) * eased).toFixed(decimals);
            if (t < 1) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
    }

    /* ---------------- Reviews: load from Google Sheet ---------------- */
    async function loadReviews() {
        if (!CONFIG.SHEET_ID || CONFIG.SHEET_ID.indexOf('PASTE_') === 0) {
            $('stateMsg').textContent = 'Reviews will appear here once the Google Sheet is connected.';
            return;
        }

        // Show cached data instantly while fresh data loads
        try {
            const cached = JSON.parse(localStorage.getItem('pw_reviews') || 'null');
            if (cached && cached.length) {
                allReviews = cached.map((r) => Object.assign({}, r, { date: r.date ? new Date(r.date) : null }));
                render();
            }
        } catch (e) { /* ignore */ }

        try {
            const url = 'https://docs.google.com/spreadsheets/d/' + CONFIG.SHEET_ID +
                        '/gviz/tq?tqx=out:json&sheet=' + encodeURIComponent(CONFIG.SHEET_TAB) +
                        '&_=' + Date.now();

            const res = await fetch(url);
            if (!res.ok) throw new Error('HTTP ' + res.status);

            const text = await res.text();
            const json = JSON.parse(text.substring(text.indexOf('{'), text.lastIndexOf('}') + 1));
            const rows = (json.table && json.table.rows) || [];
            const C = CONFIG.COL;

            allReviews = rows.map((r) => {
                const c = r.c || [];
                const val = (i) => (c[i] && c[i].v != null ? c[i].v : '');
                return {
                    name: String(val(C.name)).trim() || 'Anonymous',
                    rating: parseInt(val(C.rating), 10),
                    text: String(val(C.text)).trim(),
                    date: parseGvizDate(val(C.time))
                };
            })
            .filter((r) => r.rating >= 1 && r.rating <= 5)
            .sort((a, b) => (b.date || 0) - (a.date || 0));   // newest first

            try { localStorage.setItem('pw_reviews', JSON.stringify(allReviews)); } catch (e) { /* ignore */ }
            render();
        } catch (err) {
            console.error('Could not load reviews:', err);
            if (!allReviews.length) {
                $('stateMsg').textContent = "Couldn't load reviews right now. Please try again later.";
            }
        }
    }

    /* ---------------- Reviews: render ---------------- */
    function render() {
        const total = allReviews.length;
        const state = $('stateMsg');

        if (!total) {
            $('summary').hidden = true;
            $('filterInfo').hidden = true;
            $('moreBtn').hidden = true;
            $('reviewList').innerHTML = '';
            state.style.display = 'block';
            state.textContent = 'No reviews yet. Be the first to rate!';

            $('cardAvg').textContent = '–';
            setStars($('cardStars'), 0);
            $('cardCount').textContent = 'No ratings yet';
            return;
        }

        // Numbers
        const counts = [0, 0, 0, 0, 0, 0];
        let sum = 0;
        allReviews.forEach((r) => { counts[r.rating]++; sum += r.rating; });
        const avg = sum / total;
        const word = total === 1 ? 'rating' : 'ratings';

        // Summary in reviews section
        $('summary').hidden = false;
        animateNumber($('avgScore'), avg, 1);
        setStars($('avgStars'), avg);
        $('totalCount').textContent = total + ' ' + word;

        // Hero card
        animateNumber($('cardAvg'), avg, 1);
        setStars($('cardStars'), avg);
        $('cardCount').textContent = 'Based on ' + total + ' ' + word;

        // Distribution bars (click a row to filter)
        const bars = $('bars');
        bars.innerHTML = '';
        for (let s = 5; s >= 1; s--) {
            const pct = Math.round(counts[s] / total * 100);

            const row = document.createElement('div');
            row.className = 'bar-row' + (activeFilter === s ? ' active' : '');
            row.title = 'Show ' + s + '-star reviews';

            const label = document.createElement('span');
            label.className = 'bar-label';
            label.textContent = s + ' ★';

            const track = document.createElement('div');
            track.className = 'bar-track';
            const fill = document.createElement('div');
            fill.className = 'bar-fill';
            track.appendChild(fill);

            const count = document.createElement('span');
            count.className = 'bar-count';
            count.textContent = counts[s];

            row.append(label, track, count);
            row.addEventListener('click', () => {
                activeFilter = activeFilter === s ? 0 : s;
                visibleCount = CONFIG.PAGE_SIZE;
                render();
            });
            bars.appendChild(row);

            requestAnimationFrame(() => { fill.style.width = pct + '%'; });
        }

        // Filter note
        const filtered = activeFilter ? allReviews.filter((r) => r.rating === activeFilter) : allReviews;
        const fi = $('filterInfo');
        if (activeFilter) {
            fi.hidden = false;
            fi.innerHTML = '';
            fi.append('Showing ' + filtered.length + ' review(s) with ' + activeFilter + ' star(s) · ');
            const clear = document.createElement('button');
            clear.type = 'button';
            clear.textContent = 'Clear filter';
            clear.addEventListener('click', () => { activeFilter = 0; visibleCount = CONFIG.PAGE_SIZE; render(); });
            fi.appendChild(clear);
        } else {
            fi.hidden = true;
        }

        // Review cards (textContent only → reviews can never inject HTML)
        state.style.display = 'none';
        const list = $('reviewList');
        list.innerHTML = '';

        filtered.slice(0, visibleCount).forEach((r) => {
            const item = document.createElement('div');
            item.className = 'review';

            const top = document.createElement('div');
            top.className = 'review-top';

            const left = document.createElement('div');
            const name = document.createElement('span');
            name.className = 'review-name';
            name.textContent = r.name;
            const stars = document.createElement('span');
            stars.className = 'stars small';
            setStars(stars, r.rating);
            left.append(name, stars);

            const date = document.createElement('span');
            date.className = 'review-date';
            date.textContent = formatDate(r.date);

            top.append(left, date);
            item.appendChild(top);

            if (r.text) {
                const p = document.createElement('p');
                p.className = 'review-text';
                p.textContent = r.text;
                item.appendChild(p);
            }
            list.appendChild(item);
        });

        const more = $('moreBtn');
        if (filtered.length > visibleCount) {
            more.hidden = false;
            more.textContent = 'Show more reviews (' + (filtered.length - visibleCount) + ' more)';
        } else {
            more.hidden = true;
        }
    }

    $('moreBtn').addEventListener('click', () => {
        visibleCount += CONFIG.PAGE_SIZE;
        render();
    });

    /* ---------------- Star picker ---------------- */
    const pickerButtons = document.querySelectorAll('#starPicker button');
    const ratingInput = $('ratingInput');

    function paintPicker(value) {
        pickerButtons.forEach((b) => b.classList.toggle('on', +b.dataset.v <= value));
    }

    pickerButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            ratingInput.value = btn.dataset.v;
            $('ratingLabel').textContent = LABELS[btn.dataset.v];
            paintPicker(+btn.dataset.v);
        });
        btn.addEventListener('mouseenter', () => paintPicker(+btn.dataset.v));
    });
    $('starPicker').addEventListener('mouseleave', () => paintPicker(+ratingInput.value || 0));

    /* ---------------- Submit a review (stays on the page) ---------------- */
    $('reviewForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.target;
        const msg = $('formMsg');
        const btn = $('submitBtn');

        msg.className = 'form-msg';
        if (!ratingInput.value) {
            msg.classList.add('err');
            msg.textContent = 'Please tap a star to select your rating.';
            return;
        }

        btn.disabled = true;
        const oldLabel = btn.innerHTML;
        btn.textContent = 'Submitting…';

        const data = new FormData(form);
        const review = {
            name: String(data.get(CONFIG.ENTRY.name) || 'Anonymous').trim(),
            rating: parseInt(data.get(CONFIG.ENTRY.rating), 10),
            text: String(data.get(CONFIG.ENTRY.text) || '').trim(),
            date: new Date()
        };

        try {
            // no-cors: the response can't be read, but Google still receives the submission
            await fetch(CONFIG.FORM_URL, { method: 'POST', mode: 'no-cors', body: data });

            allReviews.unshift(review);   // show it immediately
            activeFilter = 0;
            render();

            form.reset();
            ratingInput.value = '';
            $('ratingLabel').textContent = 'Tap a star to rate';
            paintPicker(0);

            msg.classList.add('ok');
            msg.textContent = 'Thank you! Your review has been submitted. 🎉';

            setTimeout(loadReviews, 5000);   // re-sync with the sheet
        } catch (err) {
            msg.classList.add('err');
            msg.textContent = 'Something went wrong. Please check your internet and try again.';
        } finally {
            btn.disabled = false;
            btn.innerHTML = oldLabel;
        }
    });

    loadReviews();
})();