import React from "react";
import type { Meta, StoryObj } from "@storybook/react";

import { MarcusOpsStoryboard, PriyaVoiceStoryboard, SaraHuddleStoryboard } from "./StoryboardScreens";

const meta = {
  title: "Denta v2/Storyboards",
  parameters: {
    docs: {
      description: {
        component:
          "Goal 2 wireframes for the canonical Sara, Marcus, and Priya storyboards. All business values are bracketed markers until real integration sources are connected."
      }
    }
  }
} satisfies Meta;

export default meta;

export const SaraHuddle: StoryObj = {
  render: () => <SaraHuddleStoryboard />
};

export const MarcusOpsCockpit: StoryObj = {
  render: () => <MarcusOpsStoryboard />
};

export const PriyaOutboundVoice: StoryObj = {
  render: () => <PriyaVoiceStoryboard />
};
