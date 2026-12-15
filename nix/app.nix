# X-Stream as X-App's Nix lib builds it; the flake and shell.nix both read it.
{
  name = "x-stream";
  display_name = "X-Stream";
  env_prefix = "X_STREAM";
  src = ../.;
  description = "A private YouTube client whose subscriptions, playlists and watch history sync through your own server";
  module_description = "a private YouTube client whose devices sync their subscriptions, playlists and watch history with it";
  desktop_comment = "A private YouTube client";
  desktop_categories = [ "AudioVideo" "Video" "Network" ];
  port = 7790;
  sync_port = 27791;
  database_file = "x-stream.db";
  sync_example = "https://stream.example.org/api/";
}
