// The landing page demo: mirrors the sample score and note into the sample feed.
// The rating meter itself is the app's own (initMeter in site.js). Nothing here touches the network.

(function () {
    'use strict';

    var rating = document.getElementById('demoRating');
    var note = document.getElementById('demoNote');
    var score = document.getElementById('demoReviewScore');
    var body = document.getElementById('demoReviewBody');
    var like = document.getElementById('demoLike');
    if (!rating || !note || !score || !body || !like) return;

    function syncScore() {
        score.textContent = rating.value;
    }

    function syncNote() {
        body.textContent = note.value.trim();
        body.hidden = !body.textContent;
    }

    rating.addEventListener('change', syncScore);
    note.addEventListener('input', syncNote);

    like.addEventListener('click', function () {
        var liked = like.classList.toggle('is-liked');
        var count = like.querySelector('.like__count');
        count.textContent = String(Number(count.textContent) + (liked ? 1 : -1));
        like.setAttribute('aria-pressed', String(liked));
        like.querySelector('svg').setAttribute('fill', liked ? 'currentColor' : 'none');
    });

    // The browser may restore an edited note on reload.
    syncScore();
    syncNote();
})();
