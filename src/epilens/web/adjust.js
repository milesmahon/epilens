// Moving electrode ends by dragging the handles in 3D or with the nudge buttons
import { axis, dist, spacingOf } from "./plan.js";

const MIN_LENGTH = 1; // mm

// frozen: a patient plan whose brain isn't loaded
export function makeAdjust({ plans, atlas, layer, view, frozen = false }) {
  const { THREE, camera, controls, renderer } = view;

  const endText = (r, xyz) => (r ? `${r.hemi} ${r.base}` : atlas.labelAt(xyz));

  function surfaceEntry(e, target, p) {
    const d = p.map((v, i) => v - target[i]),
      n = Math.hypot(...d);
    const s =
      n > 0
        ? atlas.exitPoint(
            target,
            d.map((v) => v / n),
          )
        : p;
    const xyz = dist(s, target) >= MIN_LENGTH ? s : p; // if the target is outside the brain, leave the entry where it is
    const r = atlas.surfaceRegion(xyz);
    return {
      ...e.entry,
      xyz,
      text: endText(r, xyz),
      abbrev: r ? r.hemi + r.abbrev : "",
      region: r ? r.name : null,
      mode: "moved",
    };
  }
  function targetAt(e, xyz) {
    const r = atlas.regionAt(xyz);
    return {
      ...e.target,
      xyz,
      text: endText(r, xyz),
      abbrev: r ? r.hemi + r.abbrev : "",
      region: r ? r.name : null,
      mode: "moved",
    };
  }

  function moveEnd(eid, which, xyz) {
    const e = plans.current.electrodes.find((x) => x.id === eid);
    if (!e) return;
    const other = which === "target" ? e.entry.xyz : e.target.xyz;
    let p = xyz.map(Number);
    if (!(dist(p, other) >= MIN_LENGTH)) {
      // too short, so keep the direction and put the ends MIN_LENGTH apart
      const u = axis(e),
        sign = which === "target" ? -1 : 1;
      p = other.map((v, i) => v + sign * MIN_LENGTH * u[i]);
    }
    const nextEntry = which === "entry" ? surfaceEntry(e, e.target.xyz, p) : e.entry;
    const nextTarget = which === "target" ? targetAt(e, p) : e.target;
    const n_contacts = atlas.fitContacts(
      nextTarget.xyz,
      nextEntry.xyz,
      spacingOf(e, plans.current.settings),
    );
    plans.update(
      eid,
      which === "entry"
        ? { entry: nextEntry, n_contacts }
        : { target: nextTarget, n_contacts },
    );
  }

  // k is "x+", "y-" and so on to move `end` by 1 mm, or "deeper" or "shallower" to slide the whole electrode along its track
  function nudge(e, k, end) {
    if (frozen) return;
    if (k === "deeper" || k === "shallower") {
      const u = axis(e),
        s = k === "deeper" ? -1 : 1;
      const t = e.target.xyz.map((v, i) => v + s * u[i]);
      if (dist(t, e.entry.xyz) >= MIN_LENGTH) moveEnd(e.id, "target", t);
      return;
    }
    const p = e[end].xyz.slice();
    p["xyz".indexOf(k[0])] += k[1] === "+" ? 1 : -1;
    moveEnd(e.id, end, p);
  }

  // Drag a handle. The electrode is only updated when the mouse is released
  const canvas = renderer.domElement,
    plane = new THREE.Plane(),
    hitPt = new THREE.Vector3();
  let drag = null;
  canvas.addEventListener(
    "pointerdown",
    (ev) => {
      const hit = !frozen && layer.pick(ev);
      if (!hit || !hit.handle) return;
      drag = { eid: hit.eid, which: hit.handle };
      const e = plans.current.electrodes.find((x) => x.id === hit.eid);
      plane.setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new THREE.Vector3()),
        new THREE.Vector3(...e[hit.handle].xyz),
      );
      controls.enabled = false; // stop the camera rotating while dragging
      canvas.setPointerCapture(ev.pointerId);
    },
    { capture: true },
  );
  canvas.addEventListener("pointermove", (ev) => {
    if (!drag || !view.rayAt(ev).ray.intersectPlane(plane, hitPt)) return;
    drag.to = hitPt.toArray();
    layer.previewEnd(
      plans.current.electrodes.find((x) => x.id === drag.eid),
      drag.which,
      drag.to,
    );
  });
  const finishDrag = (commit) => {
    if (!drag) return;
    const { eid, which, to } = drag;
    drag = null;
    controls.enabled = true;
    if (commit && to) moveEnd(eid, which, to);
    else if (to) plans._emit(); // revert preview line & entry spot on cancel
  };
  canvas.addEventListener("pointerup", () => finishDrag(true));
  canvas.addEventListener("pointercancel", () => finishDrag(false));

  return { moveEnd, nudge, frozen };
}
