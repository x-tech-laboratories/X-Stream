// The YouTube sites the page reaches, sent by whichever host it runs on: InnerTube answers only its own origin, and the
// page also runs YouTube's BotGuard script, so nothing else is reached.

import type { OutsideSites } from "@x-tech-laboratories/x-app/app/outside_fetch";

const youtube_origin = "https://www.youtube.com";

export const youtube_sites: OutsideSites = {
  hosts: ["www.youtube.com", "music.youtube.com", "i.ytimg.com", "yt3.ggpht.com", "yt3.googleusercontent.com", "jnn-pa.googleapis.com", "*.googlevideo.com"],
  headers: { Origin: youtube_origin, Referer: `${youtube_origin}/` },
};
