{
  description = "X-Stream — a private YouTube client whose subscriptions, playlists and watch history sync through your own server";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
    x-app.url = "github:x-tech-laboratories/X-App";
    # Not following nixpkgs: WPE-Node's binary cache has WPE WebKit built against its own, which takes hours to build.
    wpe-node = {
      url = "github:WPE-Node/wpe-node";
      inputs.flake-utils.follows = "flake-utils";
    };
  };

  outputs = { self, nixpkgs, flake-utils, x-app, wpe-node }:
    let
      app = import ./app.nix // { revision = self.rev or self.dirtyRev or null; };
    in
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = import nixpkgs { inherit system; };
      in
      {
        packages.default = x-app.lib.package pkgs app;
        packages.desktop = x-app.lib.desktop_package pkgs app;

        # The desktop app on WPE-Node, WPE WebKit in place of Electron: far less memory, it draws on Linux phones such
        # as the PinePhone that Chromium cannot draw on, and plays video (shaka, MSE) through GStreamer.
        packages.wpe-node = x-app.lib.wpe_node_package wpe-node pkgs app;
        devShells.default = x-app.lib.shell pkgs app;
        devShells.android = x-app.lib.android_shell nixpkgs system;
        # The Android shell plus an emulator: `x-stream-emulator` starts it, `x-stream-emulator-install` builds and runs the app on it.
        devShells.android-emulator = x-app.lib.android_emulator_shell nixpkgs system app;
      }
    ) // {
      nixosModules.default = x-app.lib.module self app;
    };
}
