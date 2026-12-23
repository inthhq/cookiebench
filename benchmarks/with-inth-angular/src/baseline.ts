import { afterNextRender, Component } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { installPageInteraction } from "@cookiebench/fixture-support";
import { pageHTML } from "@cookiebench/fixture-support/page";

@Component({
  selector: "app-root",
  template: pageHTML,
})
class Baseline {
  protected readonly interaction = afterNextRender(installPageInteraction);
}

await bootstrapApplication(Baseline);
