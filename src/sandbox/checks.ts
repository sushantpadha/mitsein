// What `npm run check:sandbox` asks each scene's page, besides watching its console and requests.
// A new page-side check is a function here returning its problems.

const CONTROLS = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [tabindex]';

/** Visible text, leaving out what's hidden from assistive technology. */
function textOf(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof Element) || node.getAttribute("aria-hidden") === "true") return "";
  return node.getAttribute("aria-label") ?? node.getAttribute("alt") ?? Array.from(node.childNodes, textOf).join("");
}

function nameOf(el: Element) {
  const labelledBy = (el.getAttribute("aria-labelledby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "");
  const labels = Array.from((el as HTMLInputElement).labels ?? [], textOf);
  const ownText = el.matches('button, a, summary, [role="button"]') ? textOf(el) : "";
  const value = el.matches('input[type="button"], input[type="submit"]') ? (el as HTMLInputElement).value : "";
  return [...labelledBy, el.getAttribute("aria-label"), ...labels, ownText, value, el.getAttribute("title"), el.getAttribute("placeholder")].some((s) => s?.trim());
}

function unlabelled() {
  return [...document.querySelectorAll(CONTROLS)]
    .filter((el) => el.getClientRects().length && el.checkVisibility({ visibilityProperty: true }) && !nameOf(el))
    .map((el) => `unlabelled control: ${el.outerHTML.slice(0, 120)}`);
}

export const pageChecks: (() => string[])[] = [unlabelled];
