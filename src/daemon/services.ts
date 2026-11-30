// The daemon's services: reading FreeTube's data on this computer, which only its own window reaches.

import type { HostContext, HostServices } from "@x-tech-laboratories/x-app/app/services";

import type { FreetubeMethods } from "../shared/this_computer.ts";
import { freetube_read_data, freetube_scan } from "./freetube.ts";

export function daemon_services(): (context: HostContext) => HostServices {
  return () => {
    const freetube: FreetubeMethods = {
      find_freetube_folders: () => freetube_scan(),
      read_freetube_folder: (folder) => {
        // Only the folders the scan names are read, so the call reads nothing else on this computer.
        if (!freetube_scan().includes(folder)) throw new Error(`${folder} holds no FreeTube data.`);
        return freetube_read_data(folder);
      },
    };
    return { stop: () => undefined, tables: { freetube: { methods: freetube } } };
  };
}
