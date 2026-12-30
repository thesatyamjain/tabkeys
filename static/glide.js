/* Lightweight geometric glide-typing matcher (zero dependencies). */
(function (root) {
  "use strict";

  const SAMPLES = 24;
  const START_END_MAX_DIST = 0.20;
  const DTW_BAND = 4;
  const dtwPrev = new Float64Array(SAMPLES + 1);
  const dtwCurr = new Float64Array(SAMPLES + 1);

  // Banded Dynamic Time Warping (Sakoe-Chiba window) handles uneven finger speed.
  function dtwMeanDistance(a, b) {
    const n = a.length;
    const INF = 1e9;
    dtwPrev.fill(INF);
    dtwPrev[0] = 0;
    for (let i = 1; i <= n; i += 1) {
      dtwCurr.fill(INF);
      const jStart = Math.max(1, i - DTW_BAND);
      const jEnd = Math.min(n, i + DTW_BAND);
      const ax = a[i - 1].x;
      const ay = a[i - 1].y;
      for (let j = jStart; j <= jEnd; j += 1) {
        const d = Math.hypot(ax - b[j - 1].x, ay - b[j - 1].y);
        const best = Math.min(dtwPrev[j], dtwCurr[j - 1], dtwPrev[j - 1]);
        dtwCurr[j] = d + best;
      }
      dtwPrev.set(dtwCurr);
    }
    return dtwPrev[n] / n;
  }

  function polylineLength(pts) {
    let total = 0;
    for (let i = 1; i < pts.length; i += 1) {
      total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }
    return total;
  }

  function resample(pts, n) {
    if (pts.length === 0) return [];
    if (pts.length === 1) return Array.from({ length: n }, () => ({ x: pts[0].x, y: pts[0].y }));
    const total = polylineLength(pts);
    if (total === 0) return Array.from({ length: n }, () => ({ x: pts[0].x, y: pts[0].y }));
    const step = total / (n - 1);
    const out = [{ x: pts[0].x, y: pts[0].y }];
    let acc = 0;
    let i = 1;
    let prev = pts[0];
    while (i < pts.length && out.length < n) {
      const curr = pts[i];
      const d = Math.hypot(curr.x - prev.x, curr.y - prev.y);
      if (acc + d >= step) {
        const t = d > 0 ? (step - acc) / d : 0;
        const p = { x: prev.x + t * (curr.x - prev.x), y: prev.y + t * (curr.y - prev.y) };
        out.push(p);
        prev = p;
        acc = 0;
      } else {
        acc += d;
        prev = curr;
        i += 1;
      }
    }
    while (out.length < n) {
      const last = pts[pts.length - 1];
      out.push({ x: last.x, y: last.y });
    }
    return out;
  }

  function wordPoints(word, centers) {
    const pts = [];
    let prevChar = "";
    for (let i = 0; i < word.length; i += 1) {
      const ch = word[i];
      if (ch === prevChar) continue;
      const c = centers[ch];
      if (!c) return null;
      pts.push(c);
      prevChar = ch;
    }
    return pts;
  }

  function matchGlide(rawPath, centers, words, limit = 3, freqMap = null) {
    if (!rawPath || rawPath.length < 2 || !centers || !words) return [];
    const userLen = polylineLength(rawPath);
    if (userLen < 0.04) return [];

    const userSample = resample(rawPath, SAMPLES);
    const startPt = userSample[0];
    const endPt = userSample[SAMPLES - 1];
    const scored = [];

    for (let rank = 0; rank < words.length; rank += 1) {
      const word = words[rank];
      if (!word || word.length < 2) continue;
      const cFirst = centers[word[0]];
      const cLast = centers[word[word.length - 1]];
      if (!cFirst || !cLast) continue;

      const startDist = Math.hypot(startPt.x - cFirst.x, startPt.y - cFirst.y);
      const endDist = Math.hypot(endPt.x - cLast.x, endPt.y - cLast.y);
      if (startDist > START_END_MAX_DIST || endDist > START_END_MAX_DIST) continue;

      const wPts = wordPoints(word, centers);
      if (!wPts) continue;
      const wLen = polylineLength(wPts);
      const wSample = resample(wPts, SAMPLES);

      let sumDist = 0;
      for (let i = 0; i < SAMPLES; i += 1) {
        sumDist += Math.hypot(userSample[i].x - wSample[i].x, userSample[i].y - wSample[i].y);
      }
      const meanDist = sumDist / SAMPLES;
      const dtwDist = dtwMeanDistance(userSample, wSample);
      const shapeDist = 0.65 * dtwDist + 0.35 * meanDist;
      const lenPenalty = Math.abs(userLen - wLen) * 0.18;
      // Preserve head frequency order in words.js without heavily penalizing tail words.
      const freqPenalty = Math.min(rank, 800) * 0.000018;
      const userCount = freqMap && freqMap[word] ? freqMap[word] : 0;
      const userBoost = Math.min(userCount, 10) * 0.004;
      const score = shapeDist + 0.65 * (startDist + endDist) + lenPenalty + freqPenalty - userBoost;
      scored.push({ word, score });
    }

    scored.sort((a, b) => a.score - b.score);
    return scored.slice(0, limit).map((x) => x.word);
  }

  const api = { matchGlide, dtwMeanDistance, polylineLength, resample };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.TabKeysGlide = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
