// The desktop app's window: Electron's main process, which shows X-Stream, sends the page's YouTube requests, and leaves
// the data to this computer's daemon or to the X-Stream server chosen under Settings → Connections.

import * as electron from "electron";
import { run_desktop } from "@x-tech-laboratories/x-app/app/desktop";

import { app } from "../app.ts";

run_desktop(app, electron, { main_dir: import.meta.dirname, default_size: { width: 1280, height: 800 }, min_size: { width: 640, height: 480 } });
