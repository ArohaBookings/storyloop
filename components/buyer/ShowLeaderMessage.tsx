"use client";

import CopyMessage from "@/components/buyer/CopyMessage";
import { useCentreOfferWording } from "@/components/centre/CentreTrialWords";
import { heldPageOn } from "@/lib/held-pages";
import { showLeaderMessage, SHOW_YOUR_LEADER_PATH } from "@/lib/show-your-leader";

/**
 * The message an educator copies for her leader on /show-your-leader. The
 * centre offer line is the day's words in this browser (a page built in
 * December must not say "until 31 January" in February).
 */
export default function ShowLeaderMessage() {
  const offer = useCentreOfferWording();
  return (
    <CopyMessage
      message={showLeaderMessage({ offerLine: offer.line, sampleCentre: heldPageOn("sample-centre") })}
      page={SHOW_YOUR_LEADER_PATH}
      action="show_leader"
      copyLabel="Copy the message"
      editable
      rows={12}
      emailSubject="Learning stories: could I show you one of mine?"
      emailLabel="Email it to your leader"
      hint="Change anything you like, and add your leader's name and yours. Nothing you type here is sent to StoryLoop."
    />
  );
}
