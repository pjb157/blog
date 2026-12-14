// Slide decks: navigation, numbers filled from the deck's data, and SVG charts.
(function() {
  const slides = Array.from(document.querySelectorAll('.slide'));
  const counter = document.querySelector('.deck-count');
  const dataEl = document.getElementById('deck-data');
  const data = dataEl ? JSON.parse(dataEl.textContent) : null;
  const SVG = 'http://www.w3.org/2000/svg';
  const DAY = 86400000;

  // ---------- Formatting ----------

  function tokens(n, opts) {
    if (opts && opts.billions) return Math.round(n / 1e9).toLocaleString('en-GB') + 'B';
    if (n >= 1e12) return (n / 1e12).toFixed(1) + 'T';
    if (n >= 1e9) return Math.round(n / 1e9) + 'B';
    return (n / 1e9).toFixed(1) + 'B';
  }

  // Axis ticks can land on quarter-trillions, which one decimal place would round.
  function tickTokens(v) {
    if (v >= 1e12 && v % 1e11 !== 0) return (v / 1e12).toFixed(2) + 'T';
    return tokens(v);
  }

  function money(n) {
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
    return '$' + Math.round(n / 1e3) + 'k';
  }

  function times(a, b) {
    return (a / b).toFixed(1) + '×';
  }

  function utc(s) {
    return new Date(s.replace(' ', 'T').replace(/(\.\d{3})\d*$/, '$1') + 'Z');
  }

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function shortDate(s) {
    const d = utc(s);
    return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()];
  }

  // The smallest 1-2-2.5-5 tick step that keeps the axis to at most five gridlines.
  function niceStep(max) {
    const mag = Math.pow(10, Math.floor(Math.log10(max)) - 1);
    for (const m of [1, 2, 2.5, 5, 10, 20, 25, 50, 100]) {
      if (max / (m * mag) <= 5) return m * mag;
    }
    return 100 * mag;
  }

  // ---------- Derived numbers ----------

  function derive(d) {
    const weekEnd = new Date(utc(d.week).getTime() + 7 * DAY);
    const asOf = utc(d.as_of);
    const partial = asOf < weekEnd;
    const cycle = d.weekly.filter(w => w.week >= d.cycle_start);
    const before = d.weekly.filter(w => w.week < d.cycle_start).slice(-cycle.length);
    const sum = (rows, key) => rows.reduce((t, r) => t + r[key], 0);
    const thisWeek = d.weekly.find(w => w.week === d.week);
    const lastWeek = d.weekly[d.weekly.indexOf(thisWeek) - 1];
    const fresh = d.customers.find(c => c.new);
    const prevWeekEnd = utc(d.week);
    const freshPrev = (d.customers_prev || []).find(c => c.new);
    const beforeLast = d.weekly[d.weekly.indexOf(thisWeek) - 2];
    const done = cycle.filter(w => w !== thisWeek || !partial);
    const avg = (rows, key) => sum(rows, key) / rows.length;
    const same = d.same_point_last_week;
    const change = (a, b) => {
      const pct = Math.round((a / b - 1) * 100);
      return (pct >= 0 ? 'up ' : 'down ') + Math.abs(pct) + '%';
    };
    const when = s => utc(s).toLocaleString('en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
    return {
      partial,
      as_of: asOf.toLocaleString('en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC',
      cycle_tokens: tokens(sum(cycle, 'tokens')),
      cycle_tokens_x: times(sum(cycle, 'tokens'), sum(before, 'tokens')),
      cycle_revenue: money(sum(cycle, 'revenue')),
      cycle_revenue_x: times(sum(cycle, 'revenue'), sum(before, 'revenue')),
      week_tokens: tokens(thisWeek.tokens, { billions: true }),
      prev_week_tokens: tokens(lastWeek.tokens, { billions: true }),
      week_growth: Math.round((thisWeek.tokens / lastWeek.tokens - 1) * 100) + '%',
      week_revenue: money(thisWeek.revenue),
      week_change: change(thisWeek.tokens, lastWeek.tokens),
      week_revenue_change: change(thisWeek.revenue, lastWeek.revenue),
      prev_week_revenue_exact: money(lastWeek.revenue),
      // A cycle with a week still running is compared on its weekly average over finished weeks.
      cycle_weeks: done.length,
      cycle_avg_tokens_x: times(avg(done, 'tokens'), avg(before, 'tokens')),
      cycle_avg_revenue_x: times(avg(done, 'revenue'), avg(before, 'revenue')),
      prev_week_revenue: money(lastWeek.revenue),
      prev_week_growth: beforeLast ? Math.round((lastWeek.tokens / beforeLast.tokens - 1) * 100) + '%' : '',
      prev_week_revenue_growth: beforeLast ? Math.round((lastWeek.revenue / beforeLast.revenue - 1) * 100) + '%' : '',
      before_last_week_tokens: beforeLast ? tokens(beforeLast.tokens, { billions: true }) : '',
      same_point_tokens: same ? tokens(same.tokens, { billions: true }) : '',
      same_point_revenue: same ? money(same.revenue) : '',
      same_point_tokens_change: same ? change(thisWeek.tokens, same.tokens) : '',
      same_point_revenue_change: same ? change(thisWeek.revenue, same.revenue) : '',
      prev_new_name: freshPrev ? freshPrev.name : '',
      prev_new_tokens: freshPrev ? tokens(freshPrev.this_week, { billions: true }) : '',
      prev_new_hours: freshPrev ? Math.round((prevWeekEnd - utc(freshPrev.first_seen)) / 3600000) : '',
      prev_new_since: freshPrev ? when(freshPrev.first_seen) : '',
      new_name: fresh ? fresh.name : '',
      new_tokens: fresh ? tokens(fresh.this_week, { billions: true }) : '',
      // Tokens are counted to the end of the reported week, so the hours stop there too.
      new_hours: fresh ? Math.round((Math.min(asOf, weekEnd) - utc(fresh.first_seen)) / 3600000) : '',
      new_since: fresh ? utc(fresh.first_seen).toLocaleString('en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC' : ''
    };
  }

  // ---------- SVG helpers ----------

  function el(parent, name, attrs, text) {
    const node = document.createElementNS(SVG, name);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  let charts = 0;

  // Each chart gets its own hatch pattern: a url(#id) that resolves into a hidden slide doesn't paint.
  function svg(fig, w, h, label) {
    const root = el(fig, 'svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': label });
    root.hatch = 'chart-hatch-' + (++charts);
    const pattern = el(el(root, 'defs', {}), 'pattern', {
      id: root.hatch, width: 12, height: 12, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)'
    });
    el(pattern, 'line', { class: 'chart-hatch-line', x1: 0, y1: 0, x2: 0, y2: 12 });
    return root;
  }

  function roundedTop(x, y, w, h, r) {
    r = Math.min(r, h);
    return `M ${x} ${y + h} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} L ${x + w - r} ${y} Q ${x + w} ${y} ${x + w} ${y + r} L ${x + w} ${y + h} Z`;
  }

  // ---------- Charts ----------

  // Weekly bars, with the current cycle bracketed and earlier weeks faded.
  function weeklyChart(fig, d, metric) {
    const fmt = metric === 'revenue' ? money : tokens;
    const W = 1150, H = 330, left = 70, right = 1134, top = 40, base = 296;
    const max = Math.max(...d.weekly.map(w => w[metric]));
    const step = niceStep(max);
    const yMax = Math.ceil(max / step) * step;
    const y = v => base - (v / yMax) * (base - top);
    const root = svg(fig, W, H, `Weekly ${metric}: ` + d.weekly.map(w => `${shortDate(w.week)} ${fmt(w[metric])}`).join(', '));

    for (let v = 0; v <= yMax; v += step) {
      el(root, 'line', { class: 'chart-grid', x1: left, x2: right, y1: y(v), y2: y(v) });
      el(root, 'text', { class: 'chart-axis', x: left - 12, y: y(v) + 5, 'text-anchor': 'end' }, v === 0 ? '0' : (metric === 'revenue' ? money(v) : tickTokens(v)));
    }

    const slot = (right - left) / d.weekly.length;
    const width = slot - 12;
    const weekEnd = new Date(utc(d.week).getTime() + 7 * DAY);
    const partial = utc(d.as_of) < weekEnd;
    let cycleX = null;

    d.weekly.forEach((w, i) => {
      const x = left + i * slot + 6;
      const before = w.week < d.cycle_start;
      const isPartial = partial && w.week === d.week;
      if (!before && cycleX === null) cycleX = x;
      const cls = 'chart-bar' + (before ? ' before' : '') + (isPartial ? ' partial' : '');
      const bar = el(root, 'path', { class: cls, d: roundedTop(x, y(w[metric]), width, base - y(w[metric]), 4) });
      if (isPartial) bar.style.fill = `url(#${root.hatch})`;
      el(bar, 'title', {}, `Week of ${shortDate(w.week)}: ${fmt(w[metric])}`);
      el(root, 'text', { class: 'chart-value' + (before ? ' before' : ''), x: x + width / 2, y: y(w[metric]) - 10, 'text-anchor': 'middle' }, fmt(w[metric]));
      el(root, 'text', { class: 'chart-axis', x: x + width / 2, y: 320, 'text-anchor': 'middle' }, shortDate(w.week) + (isPartial ? ', to date' : ''));
    });

    if (cycleX !== null) {
      el(root, 'path', { class: 'chart-bracket', d: `M ${cycleX} 30 L ${cycleX} 20 L ${right - 6} 20 L ${right - 6} 30` });
      el(root, 'text', { class: 'chart-bracket-label', x: (cycleX + right - 6) / 2, y: 12, 'text-anchor': 'middle' }, fig.dataset.cycle || 'This cycle');
    }
  }

  // Cumulative tokens since Monday, this week against the week before.
  function cumulativeChart(fig, d) {
    const W = 1150, H = 320, left = 70, right = 1010, top = 30, base = 286;
    const thisWeek = d.cumulative.this_week, lastWeek = d.cumulative.last_week;
    const max = Math.max(thisWeek.at(-1)[1], lastWeek.at(-1)[1]);
    const step = niceStep(max);
    const yMax = Math.ceil(max / step) * step;
    const x = h => left + (h / 168) * (right - left);
    const y = v => base - (v / yMax) * (base - top);
    const now = thisWeek.at(-1)[0];
    // Prefer the exact same-moment figure over the hourly bucket, so the label matches the headline.
    const lastAtNow = d.same_point_last_week ? d.same_point_last_week.tokens : (lastWeek.filter(p => p[0] <= now).at(-1) || [0, 0])[1];
    const [thisName, lastName] = (fig.dataset.labels || 'Last week|Week before').split('|');
    const root = svg(fig, W, H, `Cumulative tokens since Monday: this week ${tokens(thisWeek.at(-1)[1])}, the week before ${tokens(lastAtNow)} at the same point.`);

    for (let v = 0; v <= yMax; v += step) {
      el(root, 'line', { class: 'chart-grid', x1: left, x2: right, y1: y(v), y2: y(v) });
      el(root, 'text', { class: 'chart-axis', x: left - 12, y: y(v) + 5, 'text-anchor': 'end' }, v === 0 ? '0' : tickTokens(v));
    }
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((day, i) => {
      if (i > 0) el(root, 'line', { class: 'chart-grid', x1: x(i * 24), x2: x(i * 24), y1: top, y2: base });
      el(root, 'text', { class: 'chart-axis', x: x(i * 24 + 12), y: 310, 'text-anchor': 'middle' }, day);
    });

    const path = pts => 'M ' + x(0) + ' ' + y(0) + ' ' + pts.map(p => `L ${x(p[0] + 1).toFixed(1)} ${y(p[1]).toFixed(1)}`).join(' ');
    el(root, 'path', { class: 'chart-line faint', d: path(lastWeek) });
    el(root, 'text', { class: 'chart-name', x: right + 14, y: y(lastWeek.at(-1)[1]) - 4 }, lastName);
    el(root, 'text', { class: 'chart-value before', x: right + 14, y: y(lastWeek.at(-1)[1]) + 18 }, tokens(lastWeek.at(-1)[1], { billions: true }));

    el(root, 'path', { class: 'chart-line', d: path(thisWeek) });
    const endX = x(now + 1), endY = y(thisWeek.at(-1)[1]);
    el(root, 'circle', { class: 'chart-dot', cx: endX, cy: endY, r: 6 });
    if (now >= 160) {
      // A finished week ends beside the week before, so stack its label at the right edge, clear of the other one.
      const lastY = y(lastWeek.at(-1)[1]);
      let labelY = endY - 4;
      if (Math.abs(labelY - (lastY - 4)) < 48) labelY = endY >= lastY ? lastY + 44 : lastY - 52;
      el(root, 'text', { class: 'chart-name', x: right + 14, y: labelY }, thisName);
      el(root, 'text', { class: 'chart-value', x: right + 14, y: labelY + 22 }, tokens(thisWeek.at(-1)[1], { billions: true }));
    } else {
      // Label above and to the left of the end of the line, where the rising line isn't.
      el(root, 'text', { class: 'chart-name', x: endX - 12, y: endY - 38, 'text-anchor': 'end' }, thisName);
      el(root, 'text', { class: 'chart-value', x: endX - 12, y: endY - 16, 'text-anchor': 'end' }, tokens(thisWeek.at(-1)[1], { billions: true }));
    }
    if (now < 160) {
      el(root, 'circle', { class: 'chart-dot faint', cx: endX, cy: y(lastAtNow), r: 5 });
      el(root, 'text', { class: 'chart-value before', x: endX + 12, y: y(lastAtNow) + 22 }, tokens(lastAtNow, { billions: true }));
    }
  }

  // Tokens by customer: this week as a bar, the week before as a thin bar beneath.
  function customersChart(fig, d) {
    const rows = d[fig.dataset.source || 'customers'];
    const [thisName, lastName] = (fig.dataset.labels || 'Last week|Week before').split('|');
    const W = 1150, rowH = 52, left = 190, right = 1000, top = 8;
    const H = top + rows.length * rowH + 30;
    const max = Math.max(...rows.map(r => Math.max(r.this_week, r.last_week)));
    const step = niceStep(max);
    const xMax = Math.ceil(max / step) * step;
    const x = v => left + (v / xMax) * (right - left);
    const root = svg(fig, W, H, 'Tokens by customer: ' + rows.map(r => `${r.name} ${tokens(r.this_week)}`).join(', '));
    const legend = document.createElement('div');
    legend.className = 'chart-legend';
    legend.innerHTML = `<span><i></i>${thisName}</span><span><i class="last"></i>${lastName}</span>`;
    fig.insertBefore(legend, root);

    for (let v = 0; v <= xMax; v += step) {
      el(root, 'line', { class: 'chart-grid', x1: x(v), x2: x(v), y1: top, y2: H - 30 });
      el(root, 'text', { class: 'chart-axis', x: x(v), y: H - 8, 'text-anchor': 'middle' }, v === 0 ? '0' : tickTokens(v));
    }
    rows.forEach((r, i) => {
      const y0 = top + i * rowH + 6;
      el(root, 'text', { class: 'chart-name', x: left - 16, y: y0 + 21, 'text-anchor': 'end' }, r.name);
      const bar = el(root, 'rect', { class: 'chart-bar', x: left, y: y0, width: Math.max(x(r.this_week) - left, 2), height: 28, rx: 3 });
      el(bar, 'title', {}, `${r.name}, ${thisName.toLowerCase()}: ${tokens(r.this_week)}`);
      if (r.last_week > 0) {
        const last = el(root, 'rect', { class: 'chart-last', x: left, y: y0 + 32, width: Math.max(x(r.last_week) - left, 2), height: 8, rx: 2 });
        el(last, 'title', {}, `${r.name}, ${lastName.toLowerCase()}: ${tokens(r.last_week)}`);
      }
      const end = Math.max(x(r.this_week), x(r.last_week)) + 12;
      if (r.new) {
        el(root, 'text', { class: 'chart-value', x: end, y: y0 + 21 }, tokens(r.this_week));
        el(root, 'text', { class: 'chart-tag', x: end + 64, y: y0 + 20 }, 'New');
      } else {
        const delta = r.this_week - r.last_week;
        el(root, 'text', { class: 'chart-value', x: end, y: y0 + 21 }, (delta >= 0 ? '+' : '−') + tokens(Math.abs(delta)));
      }
    });
  }

  if (data) {
    const facts = derive(data);
    document.querySelectorAll('[data-fill]').forEach(node => {
      node.textContent = facts[node.dataset.fill];
    });
    document.querySelectorAll('[data-if-partial]').forEach(node => {
      node.hidden = !facts.partial;
    });
    document.querySelectorAll('[data-chart]').forEach(fig => {
      const kind = fig.dataset.chart;
      if (kind === 'weekly-tokens') weeklyChart(fig, data, 'tokens');
      if (kind === 'weekly-revenue') weeklyChart(fig, data, 'revenue');
      if (kind === 'cumulative') cumulativeChart(fig, data);
      if (kind === 'customers') customersChart(fig, data);
    });
  }

  const deckEl = document.querySelector('.deck');
  const footerLogo = deckEl && deckEl.dataset.footerLogo;
  const footerRight = deckEl && deckEl.dataset.footerRight;
  if (footerLogo || footerRight) {
    slides.forEach(slide => {
      const footer = document.createElement('footer');
      footer.className = 'slide-footer';
      if (footerLogo) {
        const img = document.createElement('img');
        img.className = 'slide-footer-logo';
        img.src = footerLogo;
        img.alt = 'Doubleword';
        footer.appendChild(img);
      } else {
        footer.appendChild(document.createElement('span'));
      }
      if (footerRight) {
        const right = document.createElement('span');
        right.className = 'slide-footer-right';
        right.textContent = footerRight;
        footer.appendChild(right);
      }
      slide.appendChild(footer);
    });
  }

  // ---------- Navigation & Speaker Notes ----------

  const notesPanel = document.querySelector('.deck-notes-panel');
  const notesBody = document.querySelector('.deck-notes-body');
  const notesTiming = document.querySelector('.deck-notes-timing');
  const notesNext = document.querySelector('.deck-notes-next');
  const notesToggle = document.querySelector('.deck-notes-toggle');
  const hasAnyNotes = slides.some(s => s.querySelector('.slide-speaker-notes'));

  function slideHeadline(slide, i) {
    const h = slide.querySelector('.slide-headline');
    return h ? h.textContent.trim() : `Slide ${i + 1}`;
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function parseSeconds(str) {
    if (!str) return 0;
    const parts = str.trim().split(':').map(Number);
    if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
      return parts[0] * 60 + parts[1];
    }
    return 0;
  }

  function fmtTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  const totalSeconds = slides.reduce((acc, s) => {
    const n = s.querySelector('.slide-speaker-notes');
    return acc + parseSeconds(n && n.dataset.time);
  }, 0);

  let notesOpen = false;

  function setNotesOpen(open) {
    notesOpen = Boolean(open);
    document.body.classList.toggle('deck-notes-open', notesOpen);
    if (notesPanel) notesPanel.hidden = !notesOpen;
    if (notesToggle) notesToggle.setAttribute('aria-pressed', String(notesOpen));
    const url = new URL(location.href);
    if (notesOpen) url.searchParams.set('notes', '1');
    else url.searchParams.delete('notes');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }

  function renderNotes(i) {
    if (!notesBody) return;
    const slide = slides[i];
    const src = slide.querySelector('.slide-speaker-notes');
    notesBody.innerHTML = src
      ? src.innerHTML
      : '<p class="notes-empty">No speaker notes for this slide.</p>';
    notesBody.scrollTop = 0;

    if (notesTiming) {
      const slideSec = parseSeconds(src && src.dataset.time);
      if (totalSeconds > 0) {
        let elapsed = 0;
        for (let k = 0; k < i; k++) {
          const nk = slides[k].querySelector('.slide-speaker-notes');
          elapsed += parseSeconds(nk && nk.dataset.time);
        }
        const end = elapsed + slideSec;
        notesTiming.textContent = slideSec
          ? `~${fmtTime(slideSec)} · ${fmtTime(end)} / ${fmtTime(totalSeconds)}`
          : `${fmtTime(elapsed)} / ${fmtTime(totalSeconds)}`;
      } else {
        notesTiming.textContent = src && src.dataset.time ? `~${src.dataset.time}` : '';
      }
    }

    if (notesNext) {
      const next = slides[i + 1];
      notesNext.innerHTML = next
        ? `<strong>Next</strong> ${escapeHtml(slideHeadline(next, i + 1))}`
        : '<strong>End</strong> Final slide';
    }
  }

  if (notesToggle) {
    notesToggle.hidden = !hasAnyNotes;
    notesToggle.addEventListener('click', e => {
      e.stopPropagation();
      setNotesOpen(!notesOpen);
    });
  }

  let current = 0;

  function show(i) {
    current = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, j) => s.classList.toggle('active', j === current));
    if (counter) counter.textContent = `${current + 1} / ${slides.length}`;
    renderNotes(current);
    const url = new URL(location.href);
    url.hash = '#' + (current + 1);
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }

  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { show(current + 1); e.preventDefault(); }
    if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { show(current - 1); e.preventDefault(); }
    if (e.key === 'Home') show(0);
    if (e.key === 'End') show(slides.length - 1);
    if ((e.key === 'n' || e.key === 'N') && hasAnyNotes) { setNotesOpen(!notesOpen); e.preventDefault(); }
    if (e.key === 'f') {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    }
  });

  document.querySelector('.deck').addEventListener('click', e => {
    if (e.target.closest('a, button')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    show(current + (relX < rect.width / 3 ? -1 : 1));
  });

  const params = new URLSearchParams(location.search);
  const startNotes = hasAnyNotes && (params.has('notes') || params.has('presenter'));
  show((parseInt(location.hash.slice(1), 10) || 1) - 1);
  if (startNotes) setNotesOpen(true);
})();
