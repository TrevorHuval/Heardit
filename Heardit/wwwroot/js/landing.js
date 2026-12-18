// Static interactive demo for the public landing page.
// Zero network, API, database, or Spotify calls. Loaded as a same-origin file (CSP: script-src 'self').

(function () {
    'use strict';

    var REVIEW_COPY = {
        1: 'Not quite clicking yet—easy skip for now.',
        2: 'A couple moments stood out, but it lost me halfway.',
        3: 'Solid background listen. Might revisit on the next drive.',
        4: 'Late-night synth pulse with a chorus that sneaks up on the second listen.',
        5: 'Instant favorite. Straight to the top of the rotation.'
    };

    function initDemoCard(card) {
        var stars = Array.prototype.slice.call(card.querySelectorAll('.star-btn'));
        var group = card.querySelector('.star-rating');
        var readout = card.querySelector('[data-demo-readout]');
        var note = card.querySelector('[data-demo-note]');
        var status = document.querySelector('[data-demo-status]');
        var trackTitle = card.getAttribute('data-track-title') || 'track';
        var trackId = card.getAttribute('data-track-id') || '';
        var value = parseInt(card.getAttribute('data-initial-rating') || '0', 10);
        if (isNaN(value) || value < 0 || value > 5) value = 0;

        if (!stars.length || !group) return;

        var previewReview = trackId
            ? document.querySelector('[data-demo-review="' + trackId + '"]')
            : null;
        var previewScore = previewReview && previewReview.querySelector('[data-demo-review-score]');
        var previewBody = previewReview && previewReview.querySelector('[data-demo-review-body]');

        function paint(activeValue, hoverValue) {
            stars.forEach(function (btn, idx) {
                var n = idx + 1;
                btn.classList.toggle('is-active', n <= activeValue);
                btn.classList.toggle('is-preview', hoverValue > 0 && n <= hoverValue && n > activeValue);
                btn.setAttribute('aria-pressed', activeValue > 0 && n <= activeValue ? 'true' : 'false');
            });
        }

        function commit(nextValue, announce) {
            value = nextValue;
            paint(value, 0);

            if (readout) {
                readout.textContent = value > 0 ? (value + ' / 5') : 'Not rated';
                readout.classList.toggle('is-rated', value > 0);
            }

            if (note && value > 0 && REVIEW_COPY[value] && announce) {
                note.textContent = REVIEW_COPY[value];
            }

            if (previewScore && value > 0) {
                previewScore.textContent = String(value);
            }

            if (previewBody && value > 0 && REVIEW_COPY[value] && announce) {
                previewBody.textContent = REVIEW_COPY[value];
            }

            if (status && announce) {
                status.textContent = 'Rated ' + trackTitle + ' ' + value + '/5';
            }
        }

        stars.forEach(function (btn, idx) {
            var rating = idx + 1;

            btn.addEventListener('click', function () {
                commit(rating, true);
            });

            btn.addEventListener('mouseenter', function () {
                paint(value, rating);
            });

            btn.addEventListener('keydown', function (e) {
                var target = -1;
                if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                    target = Math.min(stars.length, (value || rating) + 1);
                } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                    target = Math.max(1, (value || rating) - 1);
                } else if (e.key === 'Home') {
                    target = 1;
                } else if (e.key === 'End') {
                    target = stars.length;
                }

                if (target !== -1) {
                    e.preventDefault();
                    commit(target, true);
                    stars[target - 1].focus();
                }
            });
        });

        group.addEventListener('mouseleave', function () {
            paint(value, 0);
        });

        commit(value, false);
    }

    function initDemoLike(button) {
        var countEl = button.querySelector('[data-demo-like-count]');
        var icon = button.querySelector('svg');
        if (!countEl) return;

        button.addEventListener('click', function () {
            var liked = button.classList.toggle('is-liked');
            var count = parseInt(countEl.textContent || '0', 10);
            if (isNaN(count)) count = 0;
            countEl.textContent = String(liked ? count + 1 : Math.max(0, count - 1));
            button.setAttribute('aria-pressed', liked ? 'true' : 'false');
            if (icon) {
                icon.setAttribute('fill', liked ? 'currentColor' : 'none');
            }
        });
    }

    document.querySelectorAll('[data-demo-card]').forEach(initDemoCard);
    document.querySelectorAll('[data-demo-like]').forEach(initDemoLike);
})();
