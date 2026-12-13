// p176: JSC GC oracle - FinalizationRegistry + WeakRef counters under
// allocation pressure. Built for the V8472 'gc-fr' line: does a GC run in
// this page at all, and when?
// Two traps this probe avoids on purpose:
//  1. The control object's binding must be cleared - a held binding keeps it
//     alive and guarantees gone=0 (that bug invalidated earlier gc=0 results).
//  2. WeakRef.deref() polling can itself extend liveness, so the FR counter
//     (fin=) is reported next to gone= as an independent signal.
// Allocation pressure is a proven GC trigger on this JSC (a ~10 MB burst was
// observed crashing inside a GC); idle-only waits are NOT reliable.
// Scope: userland GC behavior only - this says nothing about kernel R/W.
// Run as a standalone script in the PS5 guide browser or via fuzz.html.
(function () {
  var PREFIX = 'P176-GC-FR-';
  var retained = window.__p176Images || [];
  window.__p176Images = retained;

  function emit(message) {
    var record = PREFIX + message;
    if (typeof window.log === 'function') {
      window.log(record);
      return;
    }
    try {
      var image = new Image();
      image.src = '/beacon?m=' + encodeURIComponent(record);
      retained.push(image);
    } catch (e) {
      // The on-screen record remains available if the beacon endpoint is absent.
    }
    var line = document.createElement('div');
    line.textContent = record;
    document.body.appendChild(line);
  }

  async function run() {
    emit('START ref=' + (typeof WeakRef === 'function') + ' fr=' + (typeof FinalizationRegistry === 'function'));
    // Fill Eden first so the control sits young and the next GC must take it.
    var churn = null;
    for (var k = 0; k < 30000; k++) churn = { g: [k, k + 1, k + 2, k + 3] };
    churn = null;
    var fin = { ctrl: 0 };
    var registry = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(function () { fin.ctrl++; }) : null;
    var ctrlObj = { k: 1 };
    var weakCtrl = typeof WeakRef === 'function' ? new WeakRef(ctrlObj) : null;
    if (registry) registry.register(ctrlObj, 'ctrl');
    ctrlObj = null; // the binding itself must not keep the control alive
    var waited = 0;
    var gone = 0;
    while (waited < 60) {
      var garbage = [];
      for (var g = 0; g < 2000; g++) {
        var row = [];
        for (var j = 0; j < 16; j++) row.push({ x: g, y: j, z: new ArrayBuffer(64) });
        garbage.push(row);
      }
      garbage = null;
      waited += 6;
      await new Promise(function (r) { setTimeout(r, 250); });
      gone = weakCtrl && !weakCtrl.deref() ? 1 : 0;
      emit('GC mb=' + waited + '|gone=' + gone + '|fin=' + fin.ctrl);
      if (gone || fin.ctrl) break;
    }
    emit('RESULT mb=' + waited + '|gone=' + gone + '|fin=' + fin.ctrl + '|verdict=' + (gone || fin.ctrl ? 'GC-RAN' : 'NO-GC-OBSERVED'));
  }

  window.addEventListener('load', function () {
    run();
  });
})();
