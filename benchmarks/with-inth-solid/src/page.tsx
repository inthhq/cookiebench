import { installPageInteraction } from "@cookiebench/fixture-support";
import { pageHTML } from "@cookiebench/fixture-support/page";
import { render } from "@solidjs/web";
import type { JSX } from "@solidjs/web";

export function Page() {
  return <div innerHTML={pageHTML} />;
}

export function mount(app: () => JSX.Element) {
  const root = document.querySelector("#app");
  if (!root) {
    throw new Error("Fixture root was not rendered.");
  }
  render(app, root);
  installPageInteraction();
}
