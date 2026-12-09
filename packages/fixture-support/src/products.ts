import type { AdapterConfig } from "@cookiebench/schema";

type Adapter = typeof AdapterConfig.Type;

/** The page global every fixture writes its consent state to. */
export const BRIDGE_GLOBAL = "__cookiebench";

/** An adapter without the parts a run fills in: the event URL and the bridge global. */
export type ProductAdapter = Omit<Adapter, "serverEventsUrl" | "stateGlobal">;

/** Selectors for the SDK each fixture app installs. */
export const productAdapters = {
  c15t: {
    accept: '[data-testid="consent-banner-accept-button"]',
    banner: '[data-testid="consent-banner-root"]',
    categoryToggle: '[data-testid="consent-widget-switch-measurement"]',
    controlledRequestPath: "/controlled/script",
    overlay:
      '[data-testid="consent-dialog-overlay"], [data-testid="consent-banner-overlay"]',
    pageAction: "#page-action",
    preferences: '[data-testid="consent-banner-customize-button"]',
    preferencesPanel: '[data-testid="consent-dialog-root"]',
    primaryContent: "#primary-content",
    ready: 'html[data-consent-ready="true"]',
    reject: '[data-testid="consent-banner-reject-button"]',
    reopen: "#reopen-preferences",
    save: '[data-testid="consent-widget-footer-save-button"]',
    withdraw: '[data-testid="consent-widget-reject-button"]',
  },
  "c15t-headless": {
    accept: "#accept",
    banner: "#banner",
    categoryToggle: "#measurement",
    controlledRequestPath: "/controlled/script",
    pageAction: "#page-action",
    preferences: "#preferences",
    preferencesPanel: "#choices",
    primaryContent: "#primary-content",
    ready: 'html[data-consent-ready="true"]',
    reject: "#reject",
    reopen: "#reopen-preferences",
    save: "#save",
    withdraw: "#reject",
  },
  inth: {
    accept: '[data-testid="consent-banner-accept-button"]',
    banner: '[data-testid="consent-banner-root"]',
    categoryToggle: '[data-testid="consent-banner-category-switch-analytics"]',
    controlledRequestPath: "/controlled/script",
    overlay: '[data-testid="consent-banner-overlay"]',
    pageAction: "#page-action",
    preferences: '[data-testid="consent-banner-customize-button"]',
    preferencesPanel: '[data-testid="consent-banner-category-group"]',
    primaryContent: "#primary-content",
    ready: 'html[data-consent-ready="true"]',
    reject: '[data-testid="consent-banner-reject-button"]',
    reopen: "#reopen-preferences",
    save: '[data-testid="consent-banner-save-button"]',
    withdraw: '[data-testid="consent-banner-save-button"]',
    withdrawPreparation: [
      '[data-testid="consent-banner-category-switch-analytics"]',
      '[data-testid="consent-banner-category-switch-marketing"]',
    ],
  },
} as const satisfies Record<string, ProductAdapter>;

export type Product = keyof typeof productAdapters;

/**
 * Vendors the matrix injects into a framework's baseline page. `placement`
 * says where the bootstrap goes in the HTML. `artifactIntegrity` and
 * `version` identify the vendor script captured from `sourceUrl`.
 */
export const vendors = {
  "cookie-control": {
    adapter: {
      accept: "#ccc-recommended-settings",
      banner: ".ccc-module--slideout",
      controlledRequestPath: "/controlled/script",
      pageAction: "#page-action",
      preferencesPanel: ".ccc-module--slideout",
      primaryContent: "#primary-content",
      ready: 'html[data-consent-ready="true"]',
      reject: "#ccc-reject-settings",
      reopen: "#reopen-preferences",
      withdraw: "#ccc-reject-settings",
    },
    artifactIntegrity:
      "sha256-b1b5932fd0694de0bd9444b66c520d3647fdb493d9c51fcc2e7dc581e95319c0",
    placement: {
      exported: "installCookieControl",
      marker: "</body>",
      side: "before",
    },
    sourceUrl:
      "https://cc.cdn.civiccomputing.com/9/cookieControl-9.10.1.min.js",
    version: "remote-capture-b1b5932fd069",
  },
  "cookie-yes": {
    adapter: {
      accept: ".cky-btn-accept",
      banner: ".cky-consent-container",
      controlledRequestPath: "/controlled/script",
      pageAction: "#page-action",
      preferences: ".cky-btn-customize",
      preferencesPanel: ".cky-preference-center",
      primaryContent: "#primary-content",
      ready: 'html[data-consent-ready="true"]',
      reject: ".cky-btn-reject",
      reopen: "#reopen-preferences",
      withdraw: ".cky-preference-center .cky-btn-reject",
    },
    artifactIntegrity:
      "sha256-05cf90780dacf59471ada113ee918e4618892702311c289a10f09d77f3d3407e",
    placement: {
      exported: "installCookieYes",
      marker: "<head>",
      side: "after",
    },
    /**
     * CookieYes renders only on the host its site key is registered for, so
     * its arm and its own baseline serve over HTTPS on that host.
     */
    registeredHost: "benchmarks-with-cookie-yes.vercel.app",
    sourceUrl:
      "https://cdn-cookieyes.com/client_data/830009093fab466a1ff5d9a1/script.js",
    version: "remote-capture-05cf90780dac",
  },
  didomi: {
    adapter: {
      accept: "#didomi-notice-agree-button",
      banner: ".didomi-popup-notice",
      controlledRequestPath: "/controlled/script",
      pageAction: "#page-action",
      preferences: "#didomi-notice-learn-more-button",
      preferencesPanel: ".didomi-consent-popup-preferences",
      primaryContent: "#primary-content",
      readinessSource: "public-state",
      reject: "#didomi-notice-disagree-button",
      reopen: "#reopen-preferences",
      save: "#btn-toggle-save",
      savePreparation: [
        'button[aria-describedby="didomi-popup-purposes-all"]:has(span:text-is("Disagree"))',
        'button[aria-describedby="didomi-purpose-analytics"]:has(span:text-is("Agree"))',
      ],
      withdraw: "#btn-toggle-save",
      withdrawPreparation: [
        'button[aria-describedby="didomi-popup-purposes-all"]:has(span:text-is("Disagree"))',
      ],
    },
    artifactIntegrity:
      "sha256-cc92b467085d5f8ba06c3ef54c5a38c4f0c7fc30421a003dde26d1bb692972f4",
    placement: { exported: "installDidomi", marker: "<head>", side: "after" },
    sourceUrl:
      "https://sdk.privacy-center.org/7dd8ec4e-746c-455e-a610-99121b4148df/loader.js?target=127.0.0.1",
    version: "remote-capture-cc92b467085d",
  },
  enzuzo: {
    adapter: {
      accept: "#ez-cookie-notification__accept",
      banner: "#ez-cookie-notification",
      controlledRequestPath: "/controlled/script",
      pageAction: "#page-action",
      preferences: "#notificationManagerLink",
      preferencesPanel: ".enzuzo-cookie-modal",
      primaryContent: "#primary-content",
      readinessSource: "public-state",
      reject: "#ez-cookie-notification__decline",
      reopen: "#reopen-preferences",
      save: "#ez-confirm-modal",
      savePreparation: ['label[for="ez-cookie-preferences--analytics"]'],
      withdraw: "#ez-reject-modal",
    },
    artifactIntegrity:
      "sha256-7b87a37178266792cc9793eac8d6c3a35854c39ac825f9ad77ada7d449bfb0ff",
    placement: { exported: "installEnzuzo", marker: "<head>", side: "after" },
    sourceUrl:
      "https://app.enzuzo.com/scripts/cookiebar/ede431e2-968b-11eb-9cc0-2358d2c9e564",
    version: "remote-capture-7b87a3717826",
  },
  iubenda: {
    adapter: {
      accept: ".iubenda-cs-accept-btn",
      banner: "#iubenda-cs-banner",
      categoryToggle: "#purpose-4",
      controlledRequestPath: "/controlled/script",
      pageAction: "#page-action",
      preferences: ".iubenda-cs-customize-btn",
      preferencesPanel: "#iubenda-iframe-popup",
      primaryContent: "#primary-content",
      ready: 'html[data-consent-ready="true"]',
      reject: ".iubenda-cs-reject-btn",
      reopen: "#reopen-preferences",
      save: "#iubFooterBtn",
      withdraw: "#iubFooterBtn",
      withdrawPreparation: [".iub-btn-reject"],
    },
    artifactIntegrity:
      "sha256-cc2e4ae530879bf564ba3cc7002ab8f20736ef518371c1a3073585473fa055ee",
    placement: {
      exported: "installIubenda",
      marker: "</head>",
      side: "before",
    },
    sourceUrl: "https://cdn.iubenda.com/cs/iubenda_cs.js",
    version: "remote-capture-cc2e4ae53087",
  },
  ketch: {
    adapter: {
      accept: 'button[aria-label="Save choices"]',
      acceptPreparation: ['button[aria-label="Accept All"]'],
      banner: "#ketch-purposes-modal",
      controlledRequestPath: "/controlled/script",
      pageAction: "#page-action",
      preferencesPanel: "#ketch-preference-panel, #ketch-purposes-modal",
      primaryContent: "#primary-content",
      ready: 'html[data-consent-ready="true"]',
      reject: 'button[aria-label="Save choices"]',
      rejectPreparation: ['button[aria-label="Reject All"]'],
      reopen: "#reopen-preferences",
      save: 'button[aria-label="Save choices"]',
      savePreparation: ['label[for="bizsiteanalytics"]'],
      withdraw: 'button[aria-label="Save"]',
      withdrawPreparation: [
        "#ketch-preferences-navigation-purposes-tab",
        'button[aria-label="Reject All"]',
      ],
    },
    artifactIntegrity:
      "sha256-5cba221e280e14de6e556d340c3a2cb3320484afd6e7b1cb755acb66207e45c5",
    placement: { exported: "installKetch", marker: "<head>", side: "after" },
    sourceUrl:
      "https://global.ketchcdn.com/web/v3/config/switchbitcorp/switchbit/boot.js",
    version: "remote-capture-5cba221e280e",
  },
  onetrust: {
    adapter: {
      accept: "#onetrust-accept-btn-handler",
      banner: "#onetrust-banner-sdk",
      controlledRequestPath: "/controlled/script",
      pageAction: "#page-action",
      preferences: "#onetrust-pc-btn-handler",
      preferencesPanel: "#onetrust-pc-sdk",
      primaryContent: "#primary-content",
      ready: 'html[data-consent-ready="true"]',
      reject: "#onetrust-reject-all-handler",
      reopen: "#reopen-preferences",
      save: ".save-preference-btn-handler",
      savePreparation: ["#ot-header-id-2", 'label[for="ot-group-id-2"]'],
      withdraw: ".ot-pc-refuse-all-handler",
    },
    artifactIntegrity:
      "sha256-3258940d51f736d6d58b6b98af4617a0450545f16e307c3e72d308c7ff6b3d8e",
    placement: { exported: "installOneTrust", marker: "<head>", side: "after" },
    sourceUrl: "https://cdn.cookielaw.org/scripttemplates/otSDKStub.js",
    version: "202602.1.0-test",
  },
  osano: {
    adapter: {
      accept: ".osano-cm-accept-all",
      banner: ".osano-cm-dialog",
      controlledRequestPath: "/controlled/script",
      pageAction: "#page-action",
      preferences: ".osano-cm-link--type_manage",
      preferencesPanel: ".osano-cm-info-dialog",
      primaryContent: "#primary-content",
      ready: 'html[data-consent-ready="true"]',
      reject: ".osano-cm-denyAll",
      reopen: "#reopen-preferences",
      save: ".osano-cm-info-dialog .osano-cm-save",
      savePreparation: [
        'label[for="osano-cm-drawer-toggle--category_ANALYTICS"]',
      ],
      withdraw: ".osano-cm-info-dialog .osano-cm-save",
      withdrawPreparation: [
        'label[for="osano-cm-drawer-toggle--category_MARKETING"]',
        'label[for="osano-cm-drawer-toggle--category_PERSONALIZATION"]',
        'label[for="osano-cm-drawer-toggle--category_ANALYTICS"]',
      ],
    },
    artifactIntegrity:
      "sha256-ee7e8d0309f66bef0de741b405b5023dd54c0d5aa12d11faf4dd3ffa8d4013a8",
    placement: { exported: "installOsano", marker: "<head>", side: "after" },
    sourceUrl:
      "https://cmp.osano.com/2sUBzx7wRdAfu6J2kkS/8e547744-886f-4a9b-a90f-7e96a47aa604/osano.js",
    version: "remote-capture-ee7e8d0309f6",
  },
  usercentrics: {
    adapter: {
      accept: ".uc-accept-button",
      banner: "#uc-main-dialog.cmp",
      controlledRequestPath: "/controlled/script",
      pageAction: "#page-action",
      preferences: "#uc-more-link",
      preferencesPanel: "#uc-categories-list",
      primaryContent: "#primary-content",
      ready: 'html[data-consent-ready="true"]',
      reject: ".uc-deny-button",
      reopen: "#reopen-preferences",
      save: ".uc-save-button",
      savePreparation: [
        "#uc-category-customcategory-a3477a96-6545-4452-b3d7-93e442abd337-toggle",
      ],
      withdraw: ".uc-deny-button",
    },
    artifactIntegrity:
      "sha256-5e623d7e48e52c797830315066b5cfae5f46e334c3833809c2ccb417744646f1",
    placement: {
      exported: "installUsercentrics",
      marker: "<head>",
      side: "after",
    },
    sourceUrl: "https://web.cmp.usercentrics.eu/ui/loader.js",
    version: "remote-capture-5e623d7e48e5",
  },
} as const satisfies Record<
  string,
  {
    adapter: ProductAdapter;
    artifactIntegrity: string;
    placement: { exported: string; marker: string; side: "before" | "after" };
    registeredHost?: string;
    sourceUrl: string;
    version: string;
  }
>;

export type Vendor = keyof typeof vendors;
