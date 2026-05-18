import "../../../packages/tokens/src/tokens.css";
import "../stories/storyboard.css";

import type { Preview } from "@storybook/react";

const preview: Preview = {
  parameters: {
    backgrounds: {
      default: "huddle",
      values: [
        { name: "huddle", value: "#07090a" },
        { name: "ops", value: "#0a0e0d" }
      ]
    },
    controls: {
      matchers: {
        color: /(background|color)$/i
      }
    },
    layout: "fullscreen"
  }
};

export default preview;
