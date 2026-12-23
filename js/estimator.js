// "What if I shoot…?": the one estimator, used on the Forecast tab and in the pop-up behind the What if? button.
//
// host: { ratingMode(), profiles() -> [{ key, name }], defaultKey(), result(score, key) -> html }

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function createEstimator(root, host) {
  root.innerHTML = `<div class="est-fields">
      <label class="formfield"><span class="est-label">Score</span><input type="number" class="field est-score" inputmode="numeric" /></label>
      <label class="formfield est-course-field"><span>Course and tees</span><select class="field est-course"></select></label>
    </div><div class="est-out" aria-live="polite"></div>`;
  const score = root.querySelector('.est-score');
  const course = root.querySelector('.est-course');
  const out = root.querySelector('.est-out');
  let mode = null; // the mode the box was last filled for

  function render() {
    const rating = host.ratingMode();
    const n = Number(score.value);
    if (!score.value.trim() || !Number.isFinite(n)) out.innerHTML = '<p class="hint">Enter a score.</p>';
    else if (rating && !course.value) out.innerHTML = '<p class="hint">Choose a course with a rating. You can add ratings on the Courses page.</p>';
    else out.innerHTML = host.result(n, rating ? course.value : '');
  }

  /** Call when the player's data or mode changes. */
  function refresh() {
    const rating = host.ratingMode();
    if (mode !== rating) {
      mode = rating;
      score.value = rating ? '90' : '18';
      score.setAttribute('aria-label', rating ? 'Gross score' : 'Score over par');
    }
    root.querySelector('.est-label').textContent = rating ? 'Gross score' : 'Score over par';
    root.querySelector('.est-course-field').hidden = !rating;
    const list = host.profiles();
    const previous = course.value;
    course.innerHTML = list.length
      ? `<option value="">Choose a rated course</option>${list.map((p) => `<option value="${esc(p.key)}">${esc(p.name)}</option>`).join('')}`
      : '<option value="">No rated courses yet</option>';
    course.value = list.some((p) => p.key === previous) ? previous : host.defaultKey();
    render();
  }

  score.addEventListener('input', render);
  course.addEventListener('change', render);
  /** Puts in a score, and the tees when they are on the list. */
  function fill(value, key) {
    score.value = String(value);
    if (key) course.value = key;
    render();
  }

  return { refresh, fill };
}
