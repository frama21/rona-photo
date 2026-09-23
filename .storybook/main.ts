import type { StorybookConfig } from "@storybook/react-vite"

/** Narrowed Storybook (ADR-0015): shared/ui primitives and the domain controls; stories sit next to their component. */
const config: StorybookConfig = {
  stories: ["../src/**/*.stories.tsx"],
  addons: ["@storybook/addon-a11y"],
  framework: "@storybook/react-vite",
  core: { disableTelemetry: true },
  viteFinal: config => ({
    ...config,
    // The app config carries the PWA plugin and COOP/COEP headers; component docs need neither.
    plugins: (config.plugins ?? []).flat(Infinity).filter(p => !(p && "name" in p && /pwa/i.test(String(p.name))))
  })
}
export default config
