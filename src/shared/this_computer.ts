// What the desktop's own computer holds, read by its own daemon whichever daemon the window works on: FreeTube's data.

import type { ApiSpec } from "@x-tech-laboratories/x-app/api_spec";

import type { FreetubeData } from "./library/types.ts";

export interface FreetubeMethods {
  // The folders on this computer holding FreeTube's data, the likeliest first.
  find_freetube_folders: () => string[];
  // FreeTube's subscriptions, watch history, playlists, searches and profiles from one of those folders.
  read_freetube_folder: (folder: string) => FreetubeData;
}

export const freetube_api: ApiSpec<FreetubeMethods> = {
  find_freetube_folders: { description: "Lists the folders on this computer that hold FreeTube's data, the likeliest first.", params: [] },
  read_freetube_folder: {
    description: "Reads FreeTube's subscriptions, watch history, playlists, searches and profiles from one of the folders find_freetube_folders gave.",
    params: [{ name: "folder", schema: { type: "string", description: "The folder, as find_freetube_folders gave it." } }],
  },
};
