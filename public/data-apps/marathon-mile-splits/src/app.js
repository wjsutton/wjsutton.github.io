(function () {
  'use strict';

  var MILES = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,26.2];
  var FULL_MILES = MILES.filter(function (m) { return m !== 26.2; }); // excludes the final 0.2-mile marker
  var NAVY = [12,35,56];
  var CREAM = [244,241,236];
  var RED = [181,37,45];
  var CELL_SELECTOR = 'td.cell:not(.nodata), td.rowhead';

  var root = document.getElementById('app');
  var html = document.documentElement;

  // Desktop scaffolding replaces this with the Extensions API DataSource.id.
  var BOUND_DATASOURCE_ID = '';

  // ---------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------
  var runners = [];          // array of runner objects
  var runnersByName = {};    // name -> runner object
  var totalMen = 0, totalWomen = 0;
  var state = { gender: 'All', heroName: null, pinnedName: null, hoveredName: null, searchQuery: '', zeroAxis: false };

  // ---------------------------------------------------------------------
  // Formatting helpers
  // ---------------------------------------------------------------------
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function formatClock(totalSeconds) {
    if (totalSeconds === null || totalSeconds === undefined || isNaN(totalSeconds)) return '–';
    var t = Math.round(totalSeconds);
    var h = Math.floor(t / 3600);
    var m = Math.floor((t % 3600) / 60);
    var s = t % 60;
    if (h > 0) return h + ':' + pad2(m) + ':' + pad2(s);
    return m + ':' + pad2(s);
  }

  function ordinal(n) {
    var rem100 = n % 100;
    if (rem100 >= 11 && rem100 <= 13) return n + 'th';
    switch (n % 10) {
      case 1: return n + 'st';
      case 2: return n + 'nd';
      case 3: return n + 'rd';
      default: return n + 'th';
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function cssEscapeName(name) {
    if (window.CSS && CSS.escape) return CSS.escape(name);
    return String(name).replace(/["\\]/g, '\\$&');
  }

  // ---------------------------------------------------------------------
  // Tableau plumbing
  // ---------------------------------------------------------------------
  function extractData(result) {
    return result && Array.isArray(result.data) ? result.data : [];
  }

  function getDataSources() {
    var wb = tableau.extensions.workbook;
    if (wb && typeof wb.getAllDataSourcesAsync === 'function') {
      return wb.getAllDataSourcesAsync();
    }
    var wc = tableau.extensions.worksheetContent;
    if (wc && wc.worksheet && typeof wc.worksheet.getDataSourcesAsync === 'function') {
      return wc.worksheet.getDataSourcesAsync();
    }
    return Promise.resolve([]);
  }

  function findDataSource(list) {
    if (!BOUND_DATASOURCE_ID) {
      return (list && list.length) ? list[0] : null;
    }
    var found = null;
    (list || []).forEach(function (ds) {
      if (ds && ds.id === BOUND_DATASOURCE_ID) found = ds;
    });
    if (!found) {
      var ids = (list || []).map(function (ds) { return ds && ds.id; }).filter(Boolean);
      throw new Error('Datasource "' + BOUND_DATASOURCE_ID + '" is not in this workbook. Available: ' + (ids.length ? ids.join(', ') : '(none)'));
    }
    return found;
  }

  function setAppState(s) { html.setAttribute('data-app-state', s); }

  function renderError(msg) {
    setAppState('error');
    var errEl = document.getElementById('error-state');
    errEl.hidden = false;
    errEl.querySelector('p').textContent = 'Couldn’t load the race data: ' + msg;
  }

  // ---------------------------------------------------------------------
  // Colour scale
  // ---------------------------------------------------------------------
  function lerp(a, b, t) { return a + (b - a) * t; }

  function colorForDeviation(dev, maxAbs) {
    var t = maxAbs > 0 ? Math.max(-1, Math.min(1, dev / maxAbs)) : 0;
    var c;
    if (t <= 0) {
      var k = t + 1;
      c = [lerp(NAVY[0], CREAM[0], k), lerp(NAVY[1], CREAM[1], k), lerp(NAVY[2], CREAM[2], k)];
    } else {
      c = [lerp(CREAM[0], RED[0], t), lerp(CREAM[1], RED[1], t), lerp(CREAM[2], RED[2], t)];
    }
    return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])];
  }

  function rgbCss(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }

  function luma(c) { return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]; }

  // ---------------------------------------------------------------------
  // Chart builder (shared by hero chart and the detail popup)
  // ---------------------------------------------------------------------
  function buildBarChartSVG(milesData, avgPace, opts) {
    opts = opts || {};
    var width = 800, height = opts.compact ? 190 : 260;
    var padding = { top: 16, right: 8, bottom: opts.showXLabels ? 22 : 8, left: opts.showAxis ? 42 : 8 };
    var innerW = width - padding.left - padding.right;
    var innerH = height - padding.top - padding.bottom;
    var present = milesData.filter(function (d) { return d.hasData; });
    if (!present.length) {
      return '<svg viewBox="0 0 ' + width + ' ' + height + '" xmlns="http://www.w3.org/2000/svg"><text x="' + (width / 2) + '" y="' + (height / 2) + '" text-anchor="middle" font-size="13" fill="#787878">No mile data recorded</text></svg>';
    }
    var paces = present.map(function (d) { return d.pace; });
    var dataMin = Math.min.apply(null, paces);
    var dataMax = Math.max.apply(null, paces);
    var pad = (dataMax - dataMin) * 0.18 || 5;
    var yMin = opts.zeroAxis ? 0 : Math.max(0, Math.min(dataMin, avgPace) - pad);
    var yMax = Math.max(dataMax, avgPace) + pad;
    function yScale(v) { return padding.top + innerH * (1 - (v - yMin) / (yMax - yMin)); }
    var n = milesData.length;
    var gap = 2;
    var barW = (innerW - gap * (n - 1)) / n;
    var parts = [];

    if (opts.showAxis) {
      [yMin, avgPace, yMax].forEach(function (v) {
        var y = yScale(v);
        parts.push('<line x1="' + padding.left + '" y1="' + y.toFixed(1) + '" x2="' + (width - padding.right) + '" y2="' + y.toFixed(1) + '" stroke="#eee" stroke-width="1"></line>');
        parts.push('<text x="' + (padding.left - 6) + '" y="' + (y + 3).toFixed(1) + '" font-size="10" text-anchor="end" fill="#787878">' + formatClock(v) + '</text>');
      });
    }

    var avgY = yScale(avgPace);
    parts.push('<line x1="' + padding.left + '" y1="' + avgY.toFixed(1) + '" x2="' + (width - padding.right) + '" y2="' + avgY.toFixed(1) + '" stroke="#787878" stroke-dasharray="4,3" stroke-width="1"></line>');

    milesData.forEach(function (d, i) {
      if (!d.hasData) return;
      var x = padding.left + i * (barW + gap);
      var y = yScale(d.pace);
      var barH = Math.max(0, padding.top + innerH - y);
      var faster = d.pace <= avgPace;
      var fill = faster ? '#0c2338' : '#b5252d';
      parts.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + barH.toFixed(1) + '" fill="' + fill + '"></rect>');
      if (!opts.compact || n <= 16) {
        parts.push('<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (y - 3).toFixed(1) + '" font-size="8.5" text-anchor="middle" fill="#333">' + formatClock(d.pace) + '</text>');
      }
      if (opts.showXLabels && (i % 2 === 0 || d.mile === 26.2)) {
        parts.push('<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (height - 6) + '" font-size="9" text-anchor="middle" fill="#787878">' + d.mile + '</text>');
      }
    });

    return '<svg viewBox="0 0 ' + width + ' ' + height + '" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">' + parts.join('') + '</svg>';
  }

  function milesDataForRunner(r) {
    return MILES.map(function (mile) {
      var md = r.milesMap[mile];
      return md ? { mile: mile, pace: md.pace, hasData: true } : { mile: mile, pace: null, hasData: false };
    });
  }

  // ---------------------------------------------------------------------
  // Hero module
  // ---------------------------------------------------------------------
  var heroChartEl, heroTitleEl, statName, statGender, statPlace, statTime, statPace;

  function placeDisplay(r) {
    if (r.isDNF) return 'Did not finish — reached mile ' + r.lastMile;
    var n = parseInt(r.place, 10);
    var total = r.gender === 'Male' ? totalMen : totalWomen;
    var word = r.gender === 'Male' ? 'men' : 'women';
    if (isNaN(n)) return r.place;
    return ordinal(n) + ' of ' + total + ' ' + word;
  }

  function paceDisplay(r) {
    if (r.avgPace === null) return 'No pace data';
    if (r.isDNF) return formatClock(r.avgPace) + '/mile to mile ' + r.lastMile;
    return formatClock(r.avgPace) + '/mile (average)';
  }

  // Total-over-total comparison of actual split seconds for miles 1-13 vs 14-26 for one runner,
  // excluding the final 0.2-mile marker from both halves — the same method the headline stat uses
  // (data-profile.md finding #6 / scratchpad/negative_split.py), so any runner's own chart can be
  // checked against the headline claim honestly, not just the one default runner.
  function halvesForRunner(r) {
    var hasAll = FULL_MILES.every(function (m) { return r.milesMap[m]; });
    if (!hasAll) return null;
    var firstHalf = 0, secondHalf = 0;
    FULL_MILES.forEach(function (m) {
      if (m <= 13) firstHalf += r.milesMap[m].pace; else secondHalf += r.milesMap[m].pace;
    });
    return { firstHalf: firstHalf, secondHalf: secondHalf };
  }

  function fadeNoteFor(name, r) {
    if (r.isDNF) return name + ' did not complete all 26.2 miles, so there is no first-half/second-half to compare.';
    var halves = halvesForRunner(r);
    if (!halves) return '';
    if (halves.secondHalf > halves.firstHalf) {
      return 'Even ' + name + ' slowed in the closing miles: miles 14–26 took longer in total than miles 1–13 — the same pattern behind the headline above.';
    }
    return name + ' is one of the rare runners who ran miles 14–26 faster in total than miles 1–13 — not the pattern most of the field followed (see the headline above).';
  }

  function renderHero(name) {
    var r = runnersByName[name];
    if (!r) return;
    state.heroName = name;
    heroTitleEl.textContent = name + '’s pace per mile';
    var md = milesDataForRunner(r);
    heroChartEl.innerHTML = r.avgPace === null
      ? buildBarChartSVG(md, 0, { showAxis: true, showXLabels: true, zeroAxis: state.zeroAxis })
      : buildBarChartSVG(md, r.avgPace, { showAxis: true, showXLabels: true, zeroAxis: state.zeroAxis });
    heroChartEl.setAttribute('aria-label', name + ', pace per mile chart. ' + paceDisplay(r));
    statName.textContent = name;
    statGender.textContent = r.gender;
    statPlace.textContent = placeDisplay(r);
    statPlace.classList.toggle('dnf', r.isDNF);
    statTime.textContent = r.isDNF ? 'Did not finish' : formatClock(r.finishElapsed);
    statPace.textContent = paceDisplay(r);
    var noteEl = document.getElementById('hero-fade-note');
    if (noteEl) noteEl.textContent = fadeNoteFor(name, r);
  }

  // ---------------------------------------------------------------------
  // Grid module
  // ---------------------------------------------------------------------
  var gridBodyEl, gridHeaderRowEl, gridScrollEl, genderSelectEl, genderDisclosureEl, gridFeedbackEl;

  function buildHeaderCells() {
    var parts = [];
    MILES.forEach(function (mile) {
      parts.push('<th scope="col" role="columnheader" class="mile-col">' + mile + '</th>');
    });
    gridHeaderRowEl.insertAdjacentHTML('beforeend', parts.join(''));
  }

  function dnfSort(a, b) { return (b.lastMile - a.lastMile) || (a.finishElapsed - b.finishElapsed); }
  function finishSort(a, b) { return a.finishElapsed - b.finishElapsed; }

  function buildSections(genderFilter) {
    var finishers = runners.filter(function (r) { return !r.isDNF; });
    var dnfs = runners.filter(function (r) { return r.isDNF; });
    var sections = [];
    if (genderFilter === 'All') {
      var all = finishers.slice().sort(finishSort);
      sections.push({ title: 'All finishers, sorted by finishing time (' + all.length + ')', rows: all });
      ['Male', 'Female'].forEach(function (g) {
        var rows = dnfs.filter(function (r) { return r.gender === g; }).sort(dnfSort);
        if (rows.length) sections.push({ title: 'Did not finish — ' + (g === 'Male' ? 'Men' : 'Women') + ' (' + rows.length + ')', rows: rows });
      });
    } else {
      var label = genderFilter === 'Male' ? 'Men' : 'Women';
      var genFinishers = finishers.filter(function (r) { return r.gender === genderFilter; }).sort(finishSort);
      sections.push({ title: label + ' — finishers (' + genFinishers.length + ')', rows: genFinishers });
      var genDNF = dnfs.filter(function (r) { return r.gender === genderFilter; }).sort(dnfSort);
      if (genDNF.length) sections.push({ title: 'Did not finish — ' + label + ' (' + genDNF.length + ')', rows: genDNF });
    }
    return sections;
  }

  function buildRowHtml(r) {
    var timeStr = r.isDNF ? 'DNF' : formatClock(r.finishElapsed);
    var paceStr = r.avgPace === null ? '' : (r.isDNF ? ('to mi ' + r.lastMile + ': ' + formatClock(r.avgPace) + '/mi') : (formatClock(r.avgPace) + '/mi avg'));
    var head = '<td class="rowhead" role="rowheader" tabindex="-1"><div class="runner-name">' + escapeHtml(r.name) + (r.isDNF ? '<span class="dnf-tag">DNF</span>' : '') +
      '</div><div class="runner-meta">' + escapeHtml(timeStr) + (paceStr ? ' · ' + escapeHtml(paceStr) : '') + '</div></td>';
    var runnerMaxDev = r.maxAbsDeviation || 1;
    var cells = MILES.map(function (mile, idx) {
      var md = r.milesMap[mile];
      if (!md) {
        return '<td class="cell nodata" role="gridcell" data-col="' + idx + '" tabindex="-1" aria-label="' + escapeHtml(r.name + ', mile ' + mile + ': no data recorded') + '"></td>';
      }
      var faster = md.dev <= 0;
      var color = colorForDeviation(md.dev, runnerMaxDev);
      var tickColor = luma(color) < 140 ? '#fff' : '#1b1b1b';
      var label = r.name + ', mile ' + mile + ': ' + formatClock(md.pace) + ' per mile, ' + (faster ? 'faster' : 'slower') + ' than their own average pace';
      return '<td class="cell" role="gridcell" data-col="' + idx + '" tabindex="-1" style="background:' + rgbCss(color) + '" aria-label="' + escapeHtml(label) + '">' +
        '<span class="tick" style="color:' + tickColor + '">' + (faster ? '▲' : '▼') + '</span></td>';
    }).join('');
    return '<tr role="row" data-name="' + escapeHtml(r.name) + '" data-gender="' + r.gender + '">' + head + cells + '</tr>';
  }

  function renderGrid() {
    var sections = buildSections(state.gender);
    var parts = [];
    sections.forEach(function (sec) {
      parts.push('<tr role="row" class="section-row"><td role="rowheader" colspan="' + (MILES.length + 1) + '">' + escapeHtml(sec.title) + '</td></tr>');
      sec.rows.forEach(function (r) { parts.push(buildRowHtml(r)); });
    });
    gridBodyEl.innerHTML = parts.join('');
    resetTabStops();
    applyRowStates();
    var visibleCount = sections.reduce(function (n, s) { return n + s.rows.length; }, 0);
    gridFeedbackEl.textContent = visibleCount + ' runner' + (visibleCount === 1 ? '' : 's') + ' shown.';
  }

  function updateGenderDisclosure() {
    genderDisclosureEl.hidden = state.gender !== 'All';
  }

  function resetTabStops() {
    var cells = gridBodyEl.querySelectorAll('td.cell');
    cells.forEach(function (c) { c.tabIndex = -1; });
    var first = gridBodyEl.querySelector('td.cell:not(.nodata)');
    if (first) first.tabIndex = 0;
  }

  function applyRowStates() {
    var rows = gridBodyEl.querySelectorAll('tr[data-name]');
    var focusName = state.pinnedName || state.hoveredName;
    rows.forEach(function (tr) {
      var name = tr.getAttribute('data-name');
      tr.classList.remove('row-dim', 'row-pinned');
      if (focusName) {
        if (name !== focusName) tr.classList.add('row-dim');
        if (name === state.pinnedName) tr.classList.add('row-pinned');
      } else if (state.searchQuery) {
        if (name.toLowerCase().indexOf(state.searchQuery.toLowerCase()) === -1) tr.classList.add('row-dim');
      }
    });
  }

  // ---------------------------------------------------------------------
  // Detail popup
  // ---------------------------------------------------------------------
  var popupEl, popupNameEl, popupChartEl;

  function showPopupAt(name, rect, pinned) {
    var r = runnersByName[name];
    if (!r) return;
    popupNameEl.textContent = name + (r.isDNF ? ' (did not finish)' : '');
    var md = milesDataForRunner(r);
    popupChartEl.innerHTML = buildBarChartSVG(md, r.avgPace === null ? 0 : r.avgPace, { showXLabels: true, compact: true, zeroAxis: state.zeroAxis });
    popupEl.hidden = false;
    // The popup is position:fixed, so it is placed in viewport coordinates (no scroll offset):
    // below the cell, or above it when there is no room below.
    var top = rect.bottom + 6;
    if (top + popupEl.offsetHeight > window.innerHeight - 8) top = Math.max(8, rect.top - popupEl.offsetHeight - 6);
    var left = rect.left;
    var maxLeft = document.documentElement.clientWidth - popupEl.offsetWidth - 12;
    if (left > maxLeft) left = Math.max(8, maxLeft);
    popupEl.style.top = top + 'px';
    popupEl.style.left = left + 'px';
    if (pinned) state.pinnedName = name; else state.hoveredName = name;
    applyRowStates();
  }

  function hidePopupIfUnpinned() {
    if (state.pinnedName) return;
    state.hoveredName = null;
    popupEl.hidden = true;
    applyRowStates();
  }

  function clearPinned() {
    state.pinnedName = null;
    state.hoveredName = null;
    popupEl.hidden = true;
    applyRowStates();
  }

  // ---------------------------------------------------------------------
  // Search
  // ---------------------------------------------------------------------
  function selectRunner(name) {
    var exact = runnersByName[name];
    if (!exact) {
      var lower = name.toLowerCase();
      var match = runners.filter(function (r) { return r.name.toLowerCase() === lower; })[0];
      exact = match;
    }
    if (!exact) {
      gridFeedbackEl.textContent = 'No runner matches “' + name + '”. Try a different name.';
      return;
    }
    renderHero(exact.name);
    if (state.gender !== 'All' && state.gender !== exact.gender) {
      state.gender = exact.gender;
      genderSelectEl.value = exact.gender;
      updateGenderDisclosure();
    }
    renderGrid();
    requestAnimationFrame(function () {
      var row = gridBodyEl.querySelector('tr[data-name="' + cssEscapeName(exact.name) + '"]');
      if (row) {
        row.scrollIntoView({ block: 'center' });
        showPopupAt(exact.name, row.querySelector('td.rowhead').getBoundingClientRect(), true);
      }
    });
  }

  function wireSearch(inputId) {
    var el = document.getElementById(inputId);
    el.addEventListener('change', function () { if (el.value) selectRunner(el.value); });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); if (el.value) selectRunner(el.value); }
    });
    el.addEventListener('input', function () {
      state.searchQuery = el.value;
      var count = runners.filter(function (r) { return r.name.toLowerCase().indexOf(el.value.toLowerCase()) !== -1; }).length;
      gridFeedbackEl.textContent = el.value ? (count + ' runner' + (count === 1 ? '' : 's') + ' match “' + el.value + '”.') : '';
      applyRowStates();
    });
  }

  // ---------------------------------------------------------------------
  // Grid interaction wiring (delegated)
  // ---------------------------------------------------------------------
  function wireGridInteractions() {
    gridScrollEl.addEventListener('mouseover', function (e) {
      var cell = e.target.closest(CELL_SELECTOR);
      if (!cell) return;
      var tr = cell.closest('tr[data-name]');
      if (!tr) return;
      showPopupAt(tr.getAttribute('data-name'), cell.getBoundingClientRect(), false);
    });
    gridScrollEl.addEventListener('mouseout', function (e) {
      var cell = e.target.closest('td.cell, td.rowhead');
      if (!cell) return;
      hidePopupIfUnpinned();
    });
    gridScrollEl.addEventListener('focusin', function (e) {
      var cell = e.target.closest('td.cell:not(.nodata)');
      if (!cell) return;
      var tr = cell.closest('tr[data-name]');
      if (!tr) return;
      showPopupAt(tr.getAttribute('data-name'), cell.getBoundingClientRect(), false);
    });
    gridScrollEl.addEventListener('click', function (e) {
      var cell = e.target.closest(CELL_SELECTOR);
      if (!cell) return;
      var tr = cell.closest('tr[data-name]');
      if (!tr) return;
      var name = tr.getAttribute('data-name');
      if (state.pinnedName === name) { clearPinned(); return; }
      showPopupAt(name, cell.getBoundingClientRect(), true);
    });
    gridScrollEl.addEventListener('keydown', function (e) {
      var cell = e.target.closest('td.cell');
      if (!cell) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        var tr = cell.closest('tr[data-name]');
        if (tr && !cell.classList.contains('nodata')) {
          var name = tr.getAttribute('data-name');
          if (state.pinnedName === name) { clearPinned(); } else { showPopupAt(name, cell.getBoundingClientRect(), true); }
        }
        return;
      }
      var dr = 0, dc = 0;
      if (e.key === 'ArrowRight') dc = 1;
      else if (e.key === 'ArrowLeft') dc = -1;
      else if (e.key === 'ArrowDown') dr = 1;
      else if (e.key === 'ArrowUp') dr = -1;
      else if (e.key === 'Home') dc = -999;
      else if (e.key === 'End') dc = 999;
      else return;
      e.preventDefault();
      moveFocus(cell, dr, dc);
    });
  }

  function moveFocus(cell, dr, dc) {
    var tr = cell.closest('tr');
    var rowCells = Array.prototype.slice.call(tr.querySelectorAll('td.cell'));
    var idx = rowCells.indexOf(cell);
    if (dc !== 0) {
      var ni = dc > 100 ? rowCells.length - 1 : (dc < -100 ? 0 : idx + dc);
      ni = Math.max(0, Math.min(rowCells.length - 1, ni));
      focusCell(rowCells[ni]);
      return;
    }
    if (dr !== 0) {
      var targetRow = dr > 0 ? tr.nextElementSibling : tr.previousElementSibling;
      while (targetRow && !targetRow.hasAttribute('data-name')) {
        targetRow = dr > 0 ? targetRow.nextElementSibling : targetRow.previousElementSibling;
      }
      if (targetRow) {
        var cells = Array.prototype.slice.call(targetRow.querySelectorAll('td.cell'));
        var target = cells[idx] || cells[cells.length - 1];
        if (target) focusCell(target);
      }
    }
  }

  function focusCell(cell) {
    var prev = gridBodyEl.querySelector('td.cell[tabindex="0"]');
    if (prev) prev.tabIndex = -1;
    cell.tabIndex = 0;
    cell.focus();
  }

  // ---------------------------------------------------------------------
  // Data processing
  // ---------------------------------------------------------------------
  // Single pass over the one disaggregated row-level query (one row per runner-mile): builds each
  // runner's summary (gender, place, last mile reached, finish time) and raw per-mile paces
  // together, since there is now only one query result to read instead of two. A runner's "average
  // pace" is total elapsed time over total distance covered (never an average of per-mile paces),
  // and for a DNF runner it is explicitly labelled "pace to mile N" elsewhere in the UI, never
  // "average pace" — see paceDisplay().
  function processRows(rows) {
    rows.forEach(function (row) {
      var name = row.name;
      var r = runnersByName[name];
      if (!r) {
        var place = String(row.place);
        r = { name: name, gender: row.gender, place: place, isDNF: place === 'DNF', lastMile: 0, finishElapsed: 0, avgPace: null, milesMap: {}, maxAbsDeviation: 1 };
        runners.push(r);
        runnersByName[name] = r;
        if (r.gender === 'Male') totalMen++; else if (r.gender === 'Female') totalWomen++;
      }
      var mile = row.mile_number;
      var dist = row.split_distance_miles;
      if (dist) r.milesMap[mile] = { pace: row.split_time_seconds / dist, dev: 0 };
      if (mile > r.lastMile) r.lastMile = mile;
      if (row.elapsed_time_seconds > r.finishElapsed) r.finishElapsed = row.elapsed_time_seconds;
    });
    // Second pass: now that every runner's full last-mile/finish-time is known, compute each
    // runner's average pace, every mile's deviation from it, and that runner's OWN max absolute
    // deviation (not one dataset-wide maximum — a handful of struggling/DNF runners' huge splits
    // would otherwise wash out the colour scale for almost every other row).
    runners.forEach(function (r) {
      r.avgPace = r.isDNF ? (r.lastMile > 0 ? r.finishElapsed / r.lastMile : null) : r.finishElapsed / 26.2;
      if (r.avgPace === null) return;
      var maxDev = 0;
      Object.keys(r.milesMap).forEach(function (mileKey) {
        var md = r.milesMap[mileKey];
        md.dev = md.pace - r.avgPace;
        if (Math.abs(md.dev) > maxDev) maxDev = Math.abs(md.dev);
      });
      r.maxAbsDeviation = maxDev || 1;
    });
  }

  function populateDatalist() {
    var dl = document.getElementById('runner-list');
    var sorted = runners.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    dl.innerHTML = sorted.map(function (r) { return '<option value="' + escapeHtml(r.name) + '"></option>'; }).join('');
  }

  function updateHeadline() {
    var finishersAll = runners.filter(function (r) { return !r.isDNF; });
    var dnfMen = runners.filter(function (r) { return r.isDNF && r.gender === 'Male'; }).length;
    var dnfWomen = runners.filter(function (r) { return r.isDNF && r.gender === 'Female'; }).length;
    // Second-half fade: total-over-total comparison of actual split seconds for miles 1-13 vs 14-26
    // (the final 0.2-mile marker is excluded from both halves, matching the exact method verified in
    // data-profile.md finding #6 and scratchpad/negative_split.py — not an average of per-mile paces).
    var faster = 0, slower = 0, consideredCount = 0;
    finishersAll.forEach(function (r) {
      var halves = halvesForRunner(r);
      if (!halves) return;
      consideredCount++;
      if (halves.secondHalf < halves.firstHalf) faster++; else slower++;
    });
    var text = 'Almost every finisher faded in the second half: of the ' + consideredCount +
      ' runners who completed all 26.2 miles, only ' + faster + ' ran miles 14–26 faster than miles 1–13 — ' +
      slower + ' slowed down. (' + totalMen + ' men and ' + totalWomen + ' women started; ' + dnfMen + ' men and ' + dnfWomen + ' women did not finish.)';
    document.getElementById('headline-text').textContent = text;
  }

  // Fastest finisher of a given gender ("All" falls back to the men's winner, matching the
  // original's own default). Used both for the initial hero runner and to keep the hero module in
  // sync when the Gender control changes to a gender the current hero runner doesn't belong to.
  function fastestFinisher(gender) {
    var pool = runners.filter(function (r) { return !r.isDNF && (gender === 'All' ? r.gender === 'Male' : r.gender === gender); }).sort(finishSort);
    if (pool.length) return pool[0].name;
    var any = runners.filter(function (r) { return gender === 'All' || r.gender === gender; });
    return any.length ? any[0].name : (runners.length ? runners[0].name : null);
  }

  function defaultHeroRunner() { return fastestFinisher('All'); }

  // ---------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------
  function cacheElements() {
    heroChartEl = document.getElementById('hero-chart');
    heroTitleEl = document.getElementById('hero-title');
    statName = document.getElementById('stat-name');
    statGender = document.getElementById('stat-gender');
    statPlace = document.getElementById('stat-place');
    statTime = document.getElementById('stat-time');
    statPace = document.getElementById('stat-pace');
    gridBodyEl = document.getElementById('grid-body');
    gridHeaderRowEl = document.getElementById('grid-header-row');
    gridScrollEl = document.getElementById('grid-scroll');
    genderSelectEl = document.getElementById('gender-select');
    genderDisclosureEl = document.getElementById('gender-disclosure');
    gridFeedbackEl = document.getElementById('grid-feedback');
    popupEl = document.getElementById('popup');
    popupNameEl = document.getElementById('popup-name');
    popupChartEl = document.getElementById('popup-chart');
  }

  function boot() {
    setAppState('loading');
    document.getElementById('error-state').hidden = true;
    runners = []; runnersByName = {}; totalMen = 0; totalWomen = 0;
    gridHeaderRowEl.querySelectorAll('th.mile-col').forEach(function (el) { el.remove(); });

    if (!window.tableau || !tableau.extensions) { renderError('Extensions API not loaded'); return; }
    if (!root) return;

    var ds;
    tableau.extensions.initializeAsync().then(function () {
      return getDataSources();
    }).then(function (list) {
      ds = findDataSource(list);
      if (!ds) { renderError('no data source found in the workbook'); return Promise.reject(new Error('no datasource')); }

      // One query instead of two: every row the app needs (one row per runner-mile, ~7,315 rows)
      // in a single round trip, with disaggregate:true so Tableau returns raw per-record values
      // without a GROUP BY aggregation step (every group here is already exactly one row, so the
      // aggregation was pure overhead). The per-runner summary (gender, place, last mile reached,
      // finish time) is derived client-side from these same rows in processRows() instead of a
      // separate ~297-row query. Loop 1 ran two queries in parallel and still measured a 6.8s p75
      // query time against a 1s target; cutting to one query removes a full extra round trip.
      var query = {
        fields: [
          { fieldCaption: 'name' },
          { fieldCaption: 'gender' },
          { fieldCaption: 'place' },
          { fieldCaption: 'mile_number' },
          { fieldCaption: 'split_distance_miles' },
          { fieldCaption: 'split_time_seconds' },
          { fieldCaption: 'elapsed_time_seconds' }
        ]
      };

      return ds.queryAsync(query, { disaggregate: true });
    }).then(function (result) {
      if (!result) return;
      processRows(extractData(result));
      populateDatalist();
      updateHeadline();
      buildHeaderCells();
      updateGenderDisclosure();
      var defaultName = defaultHeroRunner();
      if (defaultName) renderHero(defaultName);
      renderGrid();
      setAppState('ready');
    }).catch(function (err) {
      if (err && err.message === 'no datasource') return;
      renderError((err && (err.message || err.errorCode)) || String(err));
    });
  }

  function wireStaticControls() {
    wireSearch('grid-search');
    wireGridInteractions();
    genderSelectEl.addEventListener('change', function () {
      state.gender = genderSelectEl.value;
      updateGenderDisclosure();
      clearPinned();
      // Keep the hero module in sync with the Gender control (style guide: "used by both hero and
      // grid, kept in sync"). Only switches the hero runner if it no longer matches the new filter,
      // so an explicitly-searched runner isn't bounced away by a later gender change in the other
      // direction back to "All".
      var currentHero = state.heroName ? runnersByName[state.heroName] : null;
      if (state.gender !== 'All' && (!currentHero || currentHero.gender !== state.gender)) {
        var name = fastestFinisher(state.gender);
        if (name) renderHero(name);
      }
      renderGrid();
    });
    var zeroAxisToggle = document.getElementById('zero-axis-toggle');
    if (zeroAxisToggle) {
      zeroAxisToggle.addEventListener('change', function () {
        state.zeroAxis = zeroAxisToggle.checked;
        if (state.heroName) renderHero(state.heroName);
        if (!popupEl.hidden) {
          var openName = state.pinnedName || state.hoveredName;
          if (openName) {
            var md = milesDataForRunner(runnersByName[openName]);
            var r = runnersByName[openName];
            popupChartEl.innerHTML = buildBarChartSVG(md, r.avgPace === null ? 0 : r.avgPace, { showXLabels: true, compact: true, zeroAxis: state.zeroAxis });
          }
        }
      });
    }
    var jumpLink = document.getElementById('jump-to-search');
    if (jumpLink) {
      jumpLink.addEventListener('click', function () {
        var el = document.getElementById('grid-search');
        el.scrollIntoView({ block: 'center' });
        el.focus();
      });
    }
    document.getElementById('popup-close').addEventListener('click', clearPinned);
    document.addEventListener('click', function (e) {
      if (!state.pinnedName) return;
      if (e.target.closest('#popup') || e.target.closest('td.cell') || e.target.closest('td.rowhead')) return;
      clearPinned();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') clearPinned();
    });
    document.getElementById('retry-button').addEventListener('click', boot);
  }

  cacheElements();
  wireStaticControls();
  boot();
})();
