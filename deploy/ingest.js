// /ingest for the Docker image: nginx's own JavaScript (njs) checks one
// printer stats event and forwards it to PostHog, the same as the hosted
// site's Worker (src/worker/ingest.ts). Loaded only when the operator sets
// POSTHOG_KEY (deploy/docker-entrypoint.d/45-ingest.sh writes the location);
// with no key, /ingest answers 204 without running this.
//
// ALLOWLIST is a copy of src/site/telemetryEvents.ts as JSON (allowlistJson()).
// src/deployIngest.test.ts fails if they differ, and prints the new value.
//
// Plain ES5-style JavaScript: njs supports less than a browser does.

// prettier-ignore
var ALLOWLIST = {"maxBodyBytes":2048,"session":"^[0-9a-f]{16}$","common":{"app_version":{"kind":"id","pattern":"^(?:[0-9a-f]{7}|local)-[0-9a-z]{6,10}$"},"browser":{"kind":"enum","values":["chrome","edge","firefox","safari","opera","samsung","other"]},"os":{"kind":"enum","values":["windows","macos","linux","chromeos","android","ios","other"]}},"events":{"printer_connected":{"transport":{"kind":"enum","values":["usb","serial"]},"vendor_id":{"kind":"int","min":0,"max":65535},"product_id":{"kind":"int","min":0,"max":65535},"language":{"kind":"enum","values":["tspl","zpl","escpos"]},"language_source":{"kind":"enum","values":["suggested","chosen"]}},"test_print":{"transport":{"kind":"enum","values":["usb","serial","textqueue"]},"vendor_id":{"kind":"int","min":0,"max":65535},"product_id":{"kind":"int","min":0,"max":65535},"language":{"kind":"enum","values":["tspl","zpl","escpos"]},"language_source":{"kind":"enum","values":["suggested","chosen"]},"dpi":{"kind":"int","min":100,"max":600},"width_mm":{"kind":"int","min":1,"max":400},"height_mm":{"kind":"int","min":1,"max":400},"stock":{"kind":"enum","values":["4x6","4x4","4x3","3x2","2.25x1.25","2x1","1.5x1","1x1","round108","round144","receipt80","receipt58","dymo-30252","dymo-99010","dymo-99012","dymo-30256","dymo-30323","dymo-30330","dymo-30334","dymo-30336","dymo-1744907","brother-dk1201","brother-dk1208","brother-dk1209","brother-dk1202","brother-dk2205","brother-dk2210","1.25x1","avery-5160","avery-5161","avery-5162","avery-5163","avery-5164","avery-5167","avery-5195","avery-22806","avery-l7160","avery-l7161","avery-l7163","avery-l7165","avery-l7173","custom"]},"result":{"kind":"enum","values":["ok","error"]},"error_code":{"kind":"enum","values":["access_denied","no_printer","no_endpoint","transfer_failed","device_error","port_in_use","port_open_failed","port_not_writable","write_failed","nothing_to_print","dialog_failed","render_failed","no_transport","unknown"]}},"print_result":{"transport":{"kind":"enum","values":["usb","serial","dialog","textqueue"]},"vendor_id":{"kind":"int","min":0,"max":65535},"product_id":{"kind":"int","min":0,"max":65535},"language":{"kind":"enum","values":["tspl","zpl","escpos"]},"language_source":{"kind":"enum","values":["suggested","chosen"]},"dpi":{"kind":"int","min":100,"max":600},"width_mm":{"kind":"int","min":1,"max":400},"height_mm":{"kind":"int","min":1,"max":400},"stock":{"kind":"enum","values":["4x6","4x4","4x3","3x2","2.25x1.25","2x1","1.5x1","1x1","round108","round144","receipt80","receipt58","dymo-30252","dymo-99010","dymo-99012","dymo-30256","dymo-30323","dymo-30330","dymo-30334","dymo-30336","dymo-1744907","brother-dk1201","brother-dk1208","brother-dk1209","brother-dk1202","brother-dk2205","brother-dk2210","1.25x1","avery-5160","avery-5161","avery-5162","avery-5163","avery-5164","avery-5167","avery-5195","avery-22806","avery-l7160","avery-l7161","avery-l7163","avery-l7165","avery-l7173","custom"]},"copies":{"kind":"enum","values":["1","2-5","6-20","21+"]},"records":{"kind":"enum","values":["1","2-10","11-100","101+"]},"result":{"kind":"enum","values":["ok","error"]},"error_code":{"kind":"enum","values":["access_denied","no_printer","no_endpoint","transfer_failed","device_error","port_in_use","port_open_failed","port_not_writable","write_failed","nothing_to_print","dialog_failed","render_failed","no_transport","unknown"]}}}};

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fits(spec, value) {
  if (spec.kind === "enum") return typeof value === "string" && spec.values.indexOf(value) !== -1;
  if (spec.kind === "int") {
    return (
      typeof value === "number" &&
      Math.floor(value) === value &&
      value >= spec.min &&
      value <= spec.max
    );
  }
  if (spec.kind === "id") return typeof value === "string" && new RegExp(spec.pattern).test(value);
  return false;
}

/** The event, if it is exactly one allowed event; null otherwise. */
function check(body) {
  if (!isObject(body)) return null;
  var keys = Object.keys(body);
  for (var i = 0; i < keys.length; i++) {
    if (keys[i] !== "event" && keys[i] !== "session" && keys[i] !== "properties") return null;
  }
  var event = body.event;
  if (typeof event !== "string" || !hasOwn(ALLOWLIST.events, event)) return null;
  if (typeof body.session !== "string" || !new RegExp(ALLOWLIST.session).test(body.session)) {
    return null;
  }
  if (!isObject(body.properties)) return null;
  var fields = ALLOWLIST.events[event];
  var properties = {};
  var names = Object.keys(body.properties);
  for (var j = 0; j < names.length; j++) {
    var name = names[j];
    var value = body.properties[name];
    var spec = hasOwn(fields, name)
      ? fields[name]
      : hasOwn(ALLOWLIST.common, name)
        ? ALLOWLIST.common[name]
        : null;
    if (spec === null || !fits(spec, value)) return null;
    properties[name] = value;
  }
  return { event: event, session: body.session, properties: properties };
}

/** PostHog's batch request for one checked event (as posthogBatch in the Worker). */
function batch(key, checked) {
  var properties = {};
  var names = Object.keys(checked.properties);
  for (var i = 0; i < names.length; i++) properties[names[i]] = checked.properties[names[i]];
  properties.$process_person_profile = false;
  properties.$geoip_disable = true;
  return JSON.stringify({
    api_key: key,
    batch: [{ event: checked.event, distinct_id: checked.session, properties: properties }],
  });
}

/** The content handler for /ingest (js_content ingest.ingest). */
function ingest(r) {
  if (r.method !== "POST") {
    r.headersOut["Allow"] = "POST";
    r.return(405);
    return;
  }
  // Only the site's own pages: a browser always sends Origin on a POST.
  // Behind a proxy, the address people used may be in X-Forwarded-Host.
  var origin = r.headersIn["Origin"];
  var host = origin === undefined ? "" : origin.replace(/^https?:\/\//, "");
  if (
    origin !== undefined &&
    host !== r.headersIn["Host"] &&
    host !== r.headersIn["X-Forwarded-Host"]
  ) {
    r.return(403);
    return;
  }
  if (!/^application\/json\b/i.test(r.headersIn["Content-Type"] || "")) {
    r.return(415);
    return;
  }
  var text = r.requestText || "";
  if (text.length > ALLOWLIST.maxBodyBytes) {
    r.return(413);
    return;
  }
  var parsed;
  try {
    parsed = JSON.parse(text);
    // oxlint-disable-next-line no-unused-vars
  } catch (_error) {
    // njs has no catch without a binding.
    r.return(400);
    return;
  }
  var checked = check(parsed);
  if (checked === null) {
    r.return(400);
    return;
  }
  var key = r.variables.posthog_key || "";
  if (key !== "") {
    // Detached: answered at once, and PostHog's reply is ignored. The
    // forwarding location sends none of the visitor's headers.
    r.subrequest("/_ingest_forward", {
      method: "POST",
      body: batch(key, checked),
      detached: true,
    });
  }
  r.return(204);
}

export default { ingest: ingest, check: check, batch: batch, ALLOWLIST: ALLOWLIST };
