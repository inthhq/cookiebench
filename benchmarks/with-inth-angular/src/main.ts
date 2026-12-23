import { afterNextRender, Component, effect, inject } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import {
  initializeBridge,
  installPageInteraction,
  updateBridge,
} from "@cookiebench/fixture-support";
import { backendUrl } from "@cookiebench/fixture-support/backend";
import { pageHTML } from "@cookiebench/fixture-support/page";
import {
  fromInthSnapshot,
  inthCategories,
  inthWorkload,
} from "@cookiebench/fixture-support/workload";
import {
  ConsentBanner,
  ConsentManager,
  hosted,
  provideInth,
} from "@inth/angular";

@Component({
  imports: [ConsentBanner],
  selector: "app-root",
  template: `
    ${pageHTML}
    <button
      id="reopen-preferences"
      type="button"
      (click)="consent.setActiveUI('dialog')"
    >
      Privacy preferences
    </button>
    <button
      id="withdraw-consent"
      type="button"
      (click)="consent.saveConsents('necessary')"
    >
      Withdraw optional consent
    </button>
    <inth-consent-banner />
  `,
})
class App {
  protected readonly consent = inject(ConsentManager);

  constructor() {
    afterNextRender(installPageInteraction);
    effect(() => updateBridge(fromInthSnapshot(this.consent.snapshot())));
  }
}

initializeBridge();
await bootstrapApplication(App, {
  providers: [
    provideInth({
      consentCategories: [...inthCategories],
      mode: hosted(),
      projectUrl: backendUrl,
      scripts: inthWorkload(),
    }),
  ],
});
